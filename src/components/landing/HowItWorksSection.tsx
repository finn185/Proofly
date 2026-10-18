import { useRef, useState, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import {
  ArrowDown, ArrowRight, ArrowUpRight, Check, CheckCheck, CheckCircle2,
  ChevronRight, Circle, Globe2, Link2, LockKeyhole, MessageSquare,
  MousePointer2, RotateCcw, ShoppingBag,
} from "lucide-react";
import { HERO_IMAGE } from "../../review/demoSiteData";
import "./HowItWorksSection.css";

const STEPS = [
  { title: "Share your website", short: "Share", description: "Drop in a URL and send one review link to your team or client. Everyone starts on the same page.", icon: Link2, caption: "A website, a review link, and everyone you need." },
  { title: "Point to what matters", short: "Comment", description: "Click the exact spot that needs attention. Your feedback stays attached to the right place.", icon: MousePointer2, caption: "The exact element. The full context. No guessing." },
  { title: "Keep the conversation together", short: "Discuss", description: "Discuss the change, assign an owner, and keep the next step clear. No digging through separate threads.", icon: MessageSquare, caption: "From a client’s comment to a developer’s next step." },
  { title: "Resolve. Review. Ship.", short: "Resolve", description: "See what’s fixed and what’s left. Close the loop on every comment before the next launch.", icon: CheckCircle2, caption: "Every change accounted for. Everyone on the same page." },
];

function Avatar({ initials, tone = "blue" }: { initials: string; tone?: "blue" | "peach" | "purple" }) {
  return <span aria-hidden="true" className={"walkthrough-avatar walkthrough-avatar-" + tone}>{initials}</span>;
}

function WebsitePreview({ annotated = false }: { annotated?: boolean }) {
  return (
    <div className={"walkthrough-website" + (annotated ? " is-annotated" : "")} aria-hidden="true">
      <div className="walkthrough-site-nav"><strong>soleil<span>®</span></strong><span>New arrivals &nbsp;&nbsp; Our story</span><ShoppingBag size={13} /></div>
      <div className="walkthrough-site-hero">
        <div className="walkthrough-site-copy"><span>THE EVERYDAY COLLECTION</span><div className="walkthrough-site-headline">Good days.<br />Great steps.{annotated && <span className="walkthrough-pin">1</span>}</div><p>A little comfort. A lot of possibility.<br />Meet your new everyday essentials.</p><span className="walkthrough-site-cta">Find your pair <ArrowUpRight size={12} /></span></div>
        <div className="walkthrough-site-photo"><img src={HERO_IMAGE} alt="" loading="lazy" /><span>Made to go places.</span></div>
      </div>
      <div className="walkthrough-site-footer"><span>Thoughtfully made.</span><span>Worn your way.</span><span>Ready for every day.</span></div>
    </div>
  );
}

export default function HowItWorksSection() {
  const [activeStep, setActiveStep] = useState(0);
  const stepButtons = useRef<Array<HTMLButtonElement | null>>([]);

  function advanceToStep(index: number) {
    setActiveStep(index);
    stepButtons.current[index]?.focus({ preventScroll: true });
  }

  function navigateSteps(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let next: number;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % STEPS.length;
    else if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index + STEPS.length - 1) % STEPS.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = STEPS.length - 1;
    else return;
    event.preventDefault();
    setActiveStep(next);
    stepButtons.current[next]?.focus();
  }

  return (
    <section id="how-it-works" className="landing-section landing-workflow" aria-labelledby="workflow-title">
      <div className="landing-container">
        <div className="workflow-heading">
          <div><h2 id="workflow-title" className="section-title">From first comment<br />to final sign-off.</h2></div>
          <div className="workflow-heading-aside"><p>Good feedback moves work forward.<br />Here’s how it happens in Proofly.</p><Link to="/r/demo" className="workflow-demo-link">Explore the live demo <ArrowUpRight size={16} /></Link></div>
        </div>

        <div className="workflow-walkthrough">
          <div className="workflow-step-list" role="tablist" aria-label="How Proofly works">
            {STEPS.map((step, index) => {
              const Icon = step.icon;
              return (
                <button key={step.title} ref={(element) => { stepButtons.current[index] = element; }} type="button" role="tab" id={"workflow-step-" + index} aria-label={"Step " + (index + 1) + ": " + step.title} aria-selected={activeStep === index} aria-controls="workflow-scene" tabIndex={activeStep === index ? 0 : -1} onClick={() => setActiveStep(index)} onKeyDown={(event) => navigateSteps(event, index)} className={"workflow-step-choice" + (activeStep === index ? " is-active" : "")}>
                  <span className="workflow-step-number">0{index + 1}</span>
                  <span className="workflow-step-copy"><span className="workflow-step-title"><Icon size={17} /><span className="workflow-step-full-title">{step.title}</span><span className="workflow-step-short-title">{step.short}</span></span><span className="workflow-step-description">{step.description}</span></span>
                  <ChevronRight size={16} className="workflow-step-chevron" />
                </button>
              );
            })}
          </div>

          <div className="workflow-stage" id="workflow-scene" role="tabpanel" aria-labelledby={"workflow-step-" + activeStep} tabIndex={0}>
            <div className="walkthrough-window">
              <div className="walkthrough-window-bar">
                <div className="walkthrough-window-dots" aria-hidden="true"><i /><i /><i /></div>
                <span className="walkthrough-project"><Globe2 size={12} /> Soleil / Website review</span>
                <span className="walkthrough-example-label">Interactive preview</span>
              </div>
              <div className="walkthrough-workspace-bar"><span><span className="walkthrough-brand">p.</span> Summer launch <ChevronRight size={12} /><span className="walkthrough-page-name">Homepage</span></span><div className="walkthrough-team" aria-label="Example team: Sarah, Alex, and you"><Avatar initials="S" tone="peach" /><Avatar initials="A" tone="purple" /><Avatar initials="Y" /></div></div>

              <div key={activeStep} className={"walkthrough-scene walkthrough-scene-" + activeStep}>
                {activeStep === 0 && <>
                  <WebsitePreview />
                  <div className="walkthrough-share-card">
                    <div className="walkthrough-card-icon"><Link2 size={19} /></div>
                    <h3>Great work starts with a link.</h3><p>Your website. Your people. One shared review.</p>
                    <div className="walkthrough-share-people"><div><Avatar initials="S" tone="peach" /><span><strong>Sarah Chen</strong><small>Client</small></span><span className="walkthrough-person-access">Can comment</span></div><div><Avatar initials="A" tone="purple" /><span><strong>Alex Morgan</strong><small>Developer</small></span><span className="walkthrough-person-access">Can edit</span></div></div>
                    <div className="walkthrough-share-url"><LockKeyhole size={12} /><span>soleil.example / summer-launch</span><Link2 size={13} /></div>
                    <button type="button" className="walkthrough-primary-action" onClick={() => advanceToStep(1)}>Start the review <ArrowRight size={14} /></button>
                  </div>
                  <div className="walkthrough-attached-note"><span><Check size={12} /></span> One link. Everyone in sync.</div>
                </>}

                {activeStep === 1 && <>
                  <WebsitePreview annotated />
                  <span className="walkthrough-cursor" aria-hidden="true"><MousePointer2 size={22} fill="currentColor" /><span>Sarah</span></span>
                  <div className="walkthrough-comment-card">
                    <div className="walkthrough-comment-top"><span className="walkthrough-comment-number">1</span><span>Homepage headline</span><span className="walkthrough-status-open">Open</span></div>
                    <div className="walkthrough-person"><Avatar initials="S" tone="peach" /><span><strong>Sarah Chen</strong><small>Client · Just now</small></span></div>
                    <p>Can we make this headline a little more direct? Let’s lead with the everyday comfort.</p>
                    <div className="walkthrough-comment-context"><Globe2 size={11} /><span>/homepage</span><span>1440 × 900</span></div>
                    <button type="button" className="walkthrough-text-action" onClick={() => advanceToStep(2)}>Follow the conversation <ArrowRight size={13} /></button>
                  </div>
                </>}

                {activeStep === 2 && <div className="walkthrough-discussion">
                  <aside className="walkthrough-inbox"><div>Feedback <span>3</span></div><div className="walkthrough-inbox-item is-selected"><span><Circle size={9} /> #1</span><strong>Homepage headline</strong><small>Sarah Chen · 2 replies</small></div><div className="walkthrough-inbox-item"><span><CheckCircle2 size={10} /> #2</span><strong>Update product photo</strong><small>Resolved</small></div><div className="walkthrough-inbox-item"><span><CheckCircle2 size={10} /> #3</span><strong>Mobile button spacing</strong><small>Resolved</small></div><span className="walkthrough-inbox-bottom"><CheckCheck size={13} /> 2 of 3 resolved</span></aside>
                  <div className="walkthrough-thread"><div className="walkthrough-thread-heading"><span>#1 · Homepage headline</span><span className="walkthrough-status-open">In progress</span></div><div className="walkthrough-assignee"><span>Assigned to</span><Avatar initials="A" tone="purple" /><strong>Alex Morgan</strong></div><div className="walkthrough-thread-messages"><div className="walkthrough-message"><Avatar initials="S" tone="peach" /><div><strong>Sarah Chen <small>Client</small></strong><p>Let’s lead with the everyday comfort.</p></div></div><div className="walkthrough-message"><Avatar initials="A" tone="purple" /><div><strong>Alex Morgan <small>Developer</small></strong><p>Updated to “Your everyday, made comfortable.” Ready for another look.</p></div></div><div className="walkthrough-message"><Avatar initials="S" tone="peach" /><div><strong>Sarah Chen <small>Client</small></strong><p>That’s the one. Looks great!</p></div></div></div><button type="button" className="walkthrough-primary-action" onClick={() => advanceToStep(3)}><Check size={14} /> Resolve this comment</button></div>
                </div>}

                {activeStep === 3 && <div className="walkthrough-complete">
                  <div className="walkthrough-complete-icon"><CheckCheck size={29} /></div><span className="walkthrough-complete-eyebrow">ALL CAUGHT UP</span><h3>Feedback closed.<br />Next chapter, open.</h3><p>A clear finish line for your next launch.</p>
                  <div className="walkthrough-checklist"><div className="walkthrough-checklist-heading"><strong>Summer launch</strong><span>3 / 3 resolved</span></div>{["Homepage headline", "Update product photo", "Mobile button spacing"].map((item) => <div key={item}><CheckCircle2 size={15} /><span>{item}</span><span>Resolved</span></div>)}</div>
                  <button type="button" className="walkthrough-replay" onClick={() => advanceToStep(0)}><RotateCcw size={12} /> Replay walkthrough</button>
                </div>}
              </div>
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
