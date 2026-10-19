import { useState } from "react";
import { ArrowUpRight, Globe } from "lucide-react";
import { Link } from "react-router-dom";
import type { Project } from "./store";

// Illustrations for the bundled demo projects, not captures of live websites.
const demoPreviews: Record<string, { host: string; asset: string }> = {
  proj_demo: { host: "glo-demo.com", asset: "glo" },
  proj_healthi: { host: "healthi-demo.com", asset: "healthi" },
  proj_techstore: { host: "techstore-demo.com", asset: "techstore" },
  proj_furni: { host: "furni-demo.com", asset: "furni" },
  proj_novu: { host: "novu-app-demo.com", asset: "novu" },
  proj_ecofood: { host: "ecofood-organic.com", asset: "ecofood" },
  proj_apex: { host: "apex-platform.io", asset: "apex" },
  proj_zenith: { host: "zenith-design.agency", asset: "zenith" },
};

export default function ProjectThumbnail({
  project,
  linked = true,
}: {
  project: Project;
  linked?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string>();
  let host = project.websiteUrl;
  try {
    host = new URL(project.websiteUrl).hostname;
  } catch {
    /* Keep the saved URL as the fallback label. */
  }
  const demo = demoPreviews[project.id];
  const demoSource =
    demo?.host === host
      ? `/assets/project-previews/${demo.asset}.svg`
      : undefined;
  const source = project.previewImageUrl || demoSource;
  const hasImage = source && failedSource !== source;

  const content = (
    <>
      {hasImage ? (
        <img
          src={source}
          alt={`${project.name} ${project.previewImageUrl ? "preview" : "demo illustration"}`}
          loading="lazy"
          decoding="async"
          style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "center" }}
          onError={() => setFailedSource(source)}
        />
      ) : (
        <div className="ws-project-thumbnail-fallback">
          <Globe size={28} aria-hidden="true" />
          <strong>{host}</strong>
          <span>Website preview not available yet</span>
        </div>
      )}
      {hasImage && !project.previewImageUrl && (
        <span className="ws-project-thumbnail-label">Demo preview</span>
      )}
      {linked && (
        <span className="ws-project-thumbnail-open">
          <ArrowUpRight size={16} />
        </span>
      )}
    </>
  );
  return linked ? (
    <Link
      className="ws-project-thumbnail"
      to={`/projects/${project.id}`}
      aria-label={`View ${project.name}`}
    >
      {content}
    </Link>
  ) : (
    <div className="ws-project-thumbnail">{content}</div>
  );
}
