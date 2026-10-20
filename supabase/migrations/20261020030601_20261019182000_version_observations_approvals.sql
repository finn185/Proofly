/*
  # Version observations & approvals

  Adds the observation jobs/records, required-issue tracking, issue review
  revisions, and the approval invitation/decision RPCs that gate approval on a
  fresh matching website observation. Content revisions invalidate pending
  invitations; replies and reactions do not.

  Source file used BEGIN/COMMIT; omitted here because apply_migration does not
  permit transaction-control statements. Statements are otherwise identical.
*/

ALTER TABLE public.issues ADD COLUMN review_revision integer NOT NULL DEFAULT 1;
ALTER TABLE public.approval_invitations
  ADD COLUMN issue_revision integer,
  ADD COLUMN baseline_digest text,
  ADD COLUMN observation_id uuid;
ALTER TABLE public.approval_invitations DROP CONSTRAINT approval_invitations_issue_id_fkey;
ALTER TABLE public.approval_invitations ADD CONSTRAINT approval_invitations_issue_id_fkey
  FOREIGN KEY(issue_id) REFERENCES public.issues(id) ON DELETE NO ACTION;
UPDATE public.approval_invitations SET status = 'expired' WHERE status = 'pending' AND (issue_revision IS NULL OR baseline_digest IS NULL);
CREATE TABLE public.version_required_issues (
  version_id uuid NOT NULL REFERENCES public.review_versions(id) ON DELETE CASCADE,
  issue_id uuid NOT NULL REFERENCES public.issues(id) ON DELETE NO ACTION,
  expected_revision integer NOT NULL,
  PRIMARY KEY(version_id,issue_id)
);
CREATE TABLE public.version_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.review_versions(id) ON DELETE CASCADE,
  baseline_digest text NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL CHECK (status IN ('MATCH','DRIFT','UNKNOWN')),
  detail jsonb NOT NULL DEFAULT '{}'
);
ALTER TABLE public.approval_invitations ADD CONSTRAINT approval_observation_fk FOREIGN KEY(observation_id) REFERENCES public.version_observations(id);
CREATE INDEX version_observations_latest ON public.version_observations(version_id, checked_at DESC);
CREATE TABLE public.version_observation_jobs (
  version_id uuid PRIMARY KEY REFERENCES public.review_versions(id) ON DELETE CASCADE,
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz,
  lease_token uuid
);
ALTER TABLE public.version_required_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_observations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.version_observation_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY required_read ON public.version_required_issues FOR SELECT TO anon,authenticated USING (public.can_read_review_version(version_id));
CREATE POLICY observation_read ON public.version_observations FOR SELECT TO anon,authenticated USING (public.can_read_review_version(version_id));
REVOKE ALL ON public.version_observation_jobs FROM anon,authenticated;
REVOKE INSERT,UPDATE,DELETE ON public.version_observations,public.version_required_issues FROM anon,authenticated;
GRANT SELECT ON public.version_observations,public.version_required_issues TO anon,authenticated;

CREATE FUNCTION public.schedule_version_observation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.is_current AND NEW.state = 'in-review' AND NEW.baseline_status = 'READY' THEN
    INSERT INTO public.version_observation_jobs(version_id) VALUES (NEW.id) ON CONFLICT DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER schedule_version_observation AFTER INSERT OR UPDATE ON public.review_versions
  FOR EACH ROW EXECUTE FUNCTION public.schedule_version_observation();
INSERT INTO public.version_observation_jobs(version_id)
  SELECT id FROM public.review_versions WHERE is_current AND state = 'in-review' AND baseline_status = 'READY';

CREATE FUNCTION public.claim_version_observation() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE job public.version_observation_jobs; milestone public.review_versions; token uuid := gen_random_uuid();
BEGIN
  SELECT j.* INTO job FROM public.version_observation_jobs j JOIN public.review_versions rv ON rv.id = j.version_id
    JOIN public.projects p ON p.id = rv.project_id
    WHERE j.available_at <= now() AND (j.lease_until IS NULL OR j.lease_until < now())
      AND rv.is_current AND rv.state = 'in-review' AND rv.baseline_status = 'READY' AND NOT p.archived
    ORDER BY j.available_at FOR UPDATE OF j SKIP LOCKED LIMIT 1;
  IF NOT FOUND THEN RETURN NULL; END IF;
  SELECT * INTO milestone FROM public.review_versions WHERE id = job.version_id;
  UPDATE public.version_observation_jobs SET lease_token = token, lease_until = now() + interval '10 minutes' WHERE version_id = job.version_id;
  RETURN jsonb_build_object('versionId',milestone.id,'websiteUrl',milestone.website_url,'pages',milestone.page_scope,'leaseToken',token);
END;
$$;
CREATE FUNCTION public.finish_version_observation(target_version uuid, lease_token uuid, observations jsonb, failure text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE milestone public.review_versions; project public.projects; job public.version_observation_jobs; result text;
BEGIN
  SELECT * INTO milestone FROM public.review_versions WHERE id = target_version;
  SELECT * INTO project FROM public.projects WHERE id = milestone.project_id FOR UPDATE;
  SELECT * INTO milestone FROM public.review_versions WHERE id = target_version;
  SELECT * INTO job FROM public.version_observation_jobs WHERE version_id = target_version FOR UPDATE;
  IF job.lease_token IS DISTINCT FROM lease_token OR NOT milestone.is_current OR milestone.state <> 'in-review' THEN RETURN; END IF;
  result := CASE WHEN failure IS NOT NULL OR jsonb_typeof(observations) IS DISTINCT FROM 'array' THEN 'UNKNOWN'
    WHEN milestone.connection_revision <> project.review_connection_revision OR milestone.website_url IS DISTINCT FROM project.website_url THEN 'DRIFT'
    WHEN jsonb_array_length(observations) <> cardinality(milestone.page_scope) THEN 'UNKNOWN'
    WHEN EXISTS (SELECT 1 FROM public.version_pages saved WHERE saved.version_id = milestone.id AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(observations) o WHERE o ->> 'path' = saved.page_path
        AND o ->> 'fingerprint' = saved.fingerprint AND (o ->> 'status')::integer BETWEEN 200 AND 299
    )) THEN 'DRIFT' ELSE 'MATCH' END;
  INSERT INTO public.version_observations(version_id,baseline_digest,status,detail)
    VALUES (milestone.id,milestone.baseline_digest,result,jsonb_build_object('pages',observations,'error',left(failure,500),'coverage','server-response'));
  UPDATE public.version_observation_jobs SET lease_token = NULL, lease_until = NULL, available_at = now() + interval '5 minutes' WHERE version_id = milestone.id;
END;
$$;
CREATE FUNCTION public.refresh_version_observation(target_version uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.can_read_review_version(target_version) OR NOT EXISTS (
    SELECT 1 FROM public.review_versions WHERE id = target_version AND is_current AND state = 'in-review' AND baseline_status = 'READY'
  ) THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
  UPDATE public.version_observation_jobs SET available_at = now() WHERE version_id = target_version
    AND lease_token IS NULL AND NOT EXISTS (
      SELECT 1 FROM public.version_observations WHERE version_id = target_version AND checked_at > now() - interval '30 seconds'
    );
END;
$$;

CREATE FUNCTION public.revise_version_issue() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF ROW(NEW.title,NEW.description,NEW.page_path,NEW.status,NEW.priority,NEW.category,NEW.type,NEW.anchor_data,NEW.area_data,NEW.dev_notes)
    IS DISTINCT FROM ROW(OLD.title,OLD.description,OLD.page_path,OLD.status,OLD.priority,OLD.category,OLD.type,OLD.anchor_data,OLD.area_data,OLD.dev_notes) THEN
    NEW.review_revision := OLD.review_revision + 1;
    UPDATE public.version_required_issues SET expected_revision = NEW.review_revision WHERE issue_id = NEW.id;
    UPDATE public.approval_invitations SET status = 'expired' WHERE issue_id = NEW.id AND status = 'pending';
    INSERT INTO public.version_events(project_id,version_id,actor_id,action,detail)
      VALUES (NEW.project_id,NEW.version_id,auth.uid(),'feedback-revised',jsonb_build_object('issueId',NEW.id,'revision',NEW.review_revision,'before',to_jsonb(OLD),'after',to_jsonb(NEW)));
  ELSE NEW.review_revision := OLD.review_revision; END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER revise_version_issue BEFORE UPDATE ON public.issues FOR EACH ROW EXECUTE FUNCTION public.revise_version_issue();

CREATE FUNCTION public.set_version_required_issues(target_version uuid, issue_ids uuid[]) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE milestone public.review_versions;
BEGIN
  SELECT * INTO milestone FROM public.review_versions WHERE id = target_version;
  IF NOT FOUND OR NOT public.owns_review_project(milestone.project_id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.projects WHERE id = milestone.project_id FOR UPDATE;
  SELECT * INTO milestone FROM public.review_versions WHERE id = target_version;
  IF NOT milestone.is_current OR milestone.state <> 'in-review' THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
  IF issue_ids IS NULL OR cardinality(issue_ids) > 200 OR EXISTS (
    SELECT 1 FROM unnest(issue_ids) u(id) WHERE NOT EXISTS (SELECT 1 FROM public.issues i WHERE i.id = u.id AND i.version_id = milestone.id)
  ) THEN RAISE EXCEPTION 'Invalid required issues'; END IF;
  DELETE FROM public.version_required_issues WHERE version_id = milestone.id AND NOT (issue_id = ANY(issue_ids));
  INSERT INTO public.version_required_issues(version_id,issue_id,expected_revision)
    SELECT milestone.id,id,review_revision FROM public.issues WHERE id = ANY(issue_ids) ON CONFLICT DO NOTHING;
  INSERT INTO public.version_events(project_id,version_id,actor_id,action,detail)
    VALUES (milestone.project_id,milestone.id,auth.uid(),'required-issues-changed',jsonb_build_object('issueIds',issue_ids));
END;
$$;
CREATE FUNCTION public.invite_version_approval(target_issue uuid, reviewer_email text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE issue public.issues; milestone public.review_versions; result text;
BEGIN
  SELECT * INTO issue FROM public.issues WHERE id = target_issue;
  IF NOT FOUND OR NOT public.owns_review_project(issue.project_id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  PERFORM 1 FROM public.projects WHERE id = issue.project_id FOR UPDATE;
  SELECT * INTO issue FROM public.issues WHERE id = target_issue;
  SELECT * INTO milestone FROM public.review_versions WHERE id = issue.version_id;
  IF NOT milestone.is_current OR milestone.state <> 'in-review' OR milestone.baseline_status <> 'READY' THEN RAISE EXCEPTION 'VERSION_READ_ONLY'; END IF;
  IF reviewer_email IS NULL OR length(reviewer_email) > 254 OR trim(reviewer_email) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' THEN RAISE EXCEPTION 'Enter a valid reviewer email'; END IF;
  INSERT INTO public.approval_invitations(project_id,issue_id,version_id,token,email,issue_revision,baseline_digest)
    VALUES (issue.project_id,issue.id,milestone.id,replace(gen_random_uuid()::text,'-','') || replace(gen_random_uuid()::text,'-',''),
      lower(trim(reviewer_email)),issue.review_revision,milestone.baseline_digest) RETURNING token INTO result;
  INSERT INTO public.version_events(project_id,version_id,actor_id,action,detail)
    VALUES (issue.project_id,milestone.id,auth.uid(),'approval-invited',jsonb_build_object('issueId',issue.id));
  RETURN result;
END;
$$;
CREATE FUNCTION public.resolve_version_approval(invite_token text) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.approval_invitations; issue public.issues; milestone public.review_versions; observation public.version_observations;
BEGIN
  SELECT * INTO invitation FROM public.approval_invitations WHERE token = invite_token;
  IF NOT FOUND OR NOT public.can_read_review_version(invitation.version_id)
    OR (lower(coalesce(auth.jwt() ->> 'email','')) <> lower(invitation.email) AND NOT public.owns_review_project(invitation.project_id))
    THEN RAISE EXCEPTION 'Sign in with the invited email and open an authorized version link' USING ERRCODE = '42501'; END IF;
  SELECT * INTO issue FROM public.issues WHERE id = invitation.issue_id;
  SELECT * INTO milestone FROM public.review_versions WHERE id = invitation.version_id;
  SELECT * INTO observation FROM public.version_observations WHERE version_id = milestone.id ORDER BY checked_at DESC LIMIT 1;
  RETURN jsonb_build_object('id',invitation.id,'versionId',milestone.id,'issueId',issue.id,'issueTitle',issue.title,'issueCode',issue.code,
    'needsAnchor',issue.source_issue_id IS NOT NULL AND issue.anchor_data IS NULL,
    'email',invitation.email,'status',invitation.status,'reason',invitation.decision_reason,'versionOrdinal',milestone.ordinal,
    'stale',NOT milestone.is_current OR milestone.state <> 'in-review' OR issue.review_revision IS DISTINCT FROM invitation.issue_revision
      OR milestone.baseline_digest IS DISTINCT FROM invitation.baseline_digest
      OR milestone.connection_revision <> (SELECT review_connection_revision FROM public.projects WHERE id = milestone.project_id),
    'observation',to_jsonb(observation));
END;
$$;
CREATE FUNCTION public.decide_version_approval(invite_token text, decision text, reason text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE invitation public.approval_invitations; issue public.issues; milestone public.review_versions; observation public.version_observations; website text; connection bigint;
BEGIN
  SELECT * INTO invitation FROM public.approval_invitations WHERE token = invite_token;
  IF NOT FOUND OR auth.uid() IS NULL OR lower(coalesce(auth.jwt() ->> 'email','')) <> lower(invitation.email)
    OR NOT public.can_read_review_version(invitation.version_id) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT website_url, review_connection_revision INTO website, connection FROM public.projects WHERE id = invitation.project_id AND NOT archived FOR UPDATE;
  SELECT * INTO invitation FROM public.approval_invitations WHERE token = invite_token FOR UPDATE;
  SELECT * INTO issue FROM public.issues WHERE id = invitation.issue_id FOR UPDATE;
  SELECT * INTO milestone FROM public.review_versions WHERE id = invitation.version_id;
  IF invitation.status <> 'pending' OR NOT milestone.is_current OR milestone.state <> 'in-review'
    OR issue.review_revision IS DISTINCT FROM invitation.issue_revision OR milestone.baseline_digest IS DISTINCT FROM invitation.baseline_digest
    OR milestone.connection_revision IS DISTINCT FROM connection OR milestone.website_url IS DISTINCT FROM website THEN RAISE EXCEPTION 'VERSION_CONFLICT: this invitation is stale' USING ERRCODE = 'P0002'; END IF;
  SELECT * INTO observation FROM public.version_observations WHERE version_id = milestone.id ORDER BY checked_at DESC LIMIT 1;
  IF issue.source_issue_id IS NOT NULL AND issue.anchor_data IS NULL THEN RAISE EXCEPTION 'Place a new pin for carried feedback before requesting approval'; END IF;
  IF observation.id IS NULL OR observation.status <> 'MATCH' OR observation.checked_at < now() - interval '2 minutes'
    OR observation.baseline_digest IS DISTINCT FROM milestone.baseline_digest OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(observation.detail -> 'pages') page WHERE page ->> 'path' = issue.page_path
        AND (page ->> 'observedAt')::timestamptz > now() - interval '2 minutes'
    ) THEN RAISE EXCEPTION 'A fresh matching website observation is required. Check the website again.'; END IF;
  IF decision NOT IN ('approved','rejected') OR decision IS NULL OR length(coalesce(reason,'')) > 5000 THEN RAISE EXCEPTION 'Invalid decision'; END IF;
  UPDATE public.approval_invitations SET status = decision, decision_reason = reason, decided_at = now(), observation_id = observation.id WHERE id = invitation.id;
  INSERT INTO public.version_events(project_id,version_id,actor_id,action,detail)
    VALUES (issue.project_id,milestone.id,auth.uid(),'approval-decided',jsonb_build_object('issueId',issue.id,'invitationId',invitation.id,'decision',decision,'observationId',observation.id));
END;
$$;
CREATE FUNCTION public.review_version_approval_summary(target_version uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE required integer; approved integer; observation public.version_observations; milestone public.review_versions;
BEGIN
  IF NOT public.can_read_review_version(target_version) THEN RAISE EXCEPTION 'VERSION_FORBIDDEN' USING ERRCODE = '42501'; END IF;
  SELECT * INTO milestone FROM public.review_versions WHERE id = target_version;
  SELECT count(*), count(*) FILTER (WHERE (
    SELECT count(*) > 0 AND bool_and(latest.status = 'approved' AND latest.observation_id IS NOT NULL)
    FROM (
      SELECT DISTINCT ON (lower(a.email)) a.status, a.observation_id
      FROM public.approval_invitations a
      WHERE a.version_id = r.version_id AND a.issue_id = r.issue_id
        AND a.issue_revision = r.expected_revision AND a.baseline_digest = milestone.baseline_digest
        AND a.status IN ('pending','approved','rejected')
      ORDER BY lower(a.email),a.created_at DESC,a.id DESC
    ) latest
  )) INTO required,approved FROM public.version_required_issues r WHERE r.version_id = target_version;
  SELECT * INTO observation FROM public.version_observations WHERE version_id = target_version ORDER BY checked_at DESC LIMIT 1;
  RETURN jsonb_build_object('required',required,'approved',approved,'status',CASE
    WHEN required = 0 THEN 'Not requested'
    WHEN milestone.is_current AND milestone.connection_revision <> (SELECT review_connection_revision FROM public.projects WHERE id = milestone.project_id) THEN 'Needs review'
    WHEN observation.status IS DISTINCT FROM 'MATCH' THEN 'Needs review'
    WHEN approved = required THEN 'Approved' ELSE 'Needs review' END);
END;
$$;
CREATE FUNCTION public.review_version_health(target_project uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce(jsonb_agg(jsonb_build_object('id',v.id,'creator',coalesce(p.name,'Project owner'),
    'connectionChanged',v.connection_revision <> (SELECT review_connection_revision FROM public.projects WHERE id = v.project_id),
    'approval',public.review_version_approval_summary(v.id),
    'observation',(SELECT to_jsonb(o) FROM public.version_observations o WHERE o.version_id = v.id ORDER BY o.checked_at DESC LIMIT 1),
    'requiredIssueIds',(SELECT coalesce(jsonb_agg(r.issue_id),'[]') FROM public.version_required_issues r WHERE r.version_id = v.id)
  )),'[]') FROM public.review_versions v LEFT JOIN public.profiles p ON p.id = v.created_by
  WHERE v.project_id = target_project AND public.can_read_review_version(v.id);
$$;
REVOKE ALL ON FUNCTION public.schedule_version_observation(),public.revise_version_issue(),
  public.claim_version_observation(),public.finish_version_observation(uuid,uuid,jsonb,text),
  public.refresh_version_observation(uuid),public.set_version_required_issues(uuid,uuid[]),
  public.invite_version_approval(uuid,text),public.resolve_version_approval(text),
  public.decide_version_approval(text,text,text),public.review_version_approval_summary(uuid),public.review_version_health(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_version_observation(),public.finish_version_observation(uuid,uuid,jsonb,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.refresh_version_observation(uuid),public.review_version_approval_summary(uuid),public.review_version_health(uuid) TO anon,authenticated;
GRANT EXECUTE ON FUNCTION public.set_version_required_issues(uuid,uuid[]),public.invite_version_approval(uuid,text),
  public.resolve_version_approval(text),public.decide_version_approval(text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
