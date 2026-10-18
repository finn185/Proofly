import { Check, FileText, Mail, MessageSquare, X } from "lucide-react";
import "./ProblemSolutionSection.css";

const painPoints = [
  "Feedback scattered across emails, chats and docs",
  "Unclear feedback and missing context",
  "Endless back and forth with clients and teammates",
  "Hard to track what's been fixed",
  "Slower launches and frustrated teams",
];

const solutions = [
  "Give visual feedback directly on the website",
  "Clear, contextual comments and bug reports",
  "All feedback in one organized place",
  "Track progress and resolve with ease",
  "Ship faster with happier clients",
];

// Replace these generic icons with the final app logos when the assets are ready.
const appPlaceholders = [
  { id: "document-top", Icon: FileText },
  { id: "chat-top", Icon: MessageSquare },
  { id: "document-bottom", Icon: FileText },
  { id: "chat-bottom", Icon: MessageSquare },
  { id: "mail-bottom", Icon: Mail },
];

function OldWayIllustration() {
  return (
    <div className="comparison-art comparison-art-old" aria-hidden="true">
      <span className="comparison-handwriting">Feedback<br />in chaos</span>
      <svg className="comparison-arrow comparison-arrow-old" viewBox="0 0 48 58" fill="none">
        <path d="M35 5C20 14 14 29 22 45M12 36l10 10 8-14" />
      </svg>
      <div className="comparison-app-tiles">
        {appPlaceholders.map(({ id, Icon }) => (
          <span key={id} className={`comparison-app-tile comparison-app-${id}`}>
            <Icon size={25} strokeWidth={1.9} />
          </span>
        ))}
      </div>
    </div>
  );
}

function ProoflyWayIllustration() {
  return (
    <div className="comparison-art comparison-art-proofly" aria-hidden="true">
      <span className="comparison-handwriting">From feedback<br />to launch</span>
      <svg className="comparison-arrow comparison-arrow-proofly" viewBox="0 0 48 58" fill="none">
        <path d="M10 6c19 2 24 14 20 31m-8-9 8 10 9-11" />
      </svg>
      <div className="comparison-confetti">
        {Array.from({ length: 9 }, (_, index) => <i key={index} />)}
      </div>
      <div className="comparison-launch-panel">
        <span className="comparison-launch-orb" />
        <span className="comparison-launch-swoosh" />
      </div>
      <div className="comparison-approval">
        {/* Initials stand in for the final collaborator portraits. */}
        <span className="comparison-avatar comparison-avatar-sarah">S</span>
        <span>Looks great!<br /><span>Let's ship it! <span className="comparison-party">🎉</span></span></span>
      </div>
      <div className="comparison-collaborators">
        <span className="comparison-avatar comparison-avatar-alex">A</span>
        <span className="comparison-avatar comparison-avatar-minh">M</span>
        <span className="comparison-avatar comparison-avatar-sarah">S</span>
      </div>
    </div>
  );
}

export default function ProblemSolutionSection() {
  return (
    <section
      id="problem-solution"
      className="landing-section landing-comparison"
    >
      <div className="landing-container">
        <div className="section-heading section-heading-centered">
          <h2 className="section-title">Say goodbye to messy feedback.</h2>
          <p className="section-description">Stop juggling screenshots, emails, and lost comments. Get clear, actionable feedback in one place.</p>
        </div>

        <div className="feedback-comparison">
          <article className="comparison-card comparison-card-old">
            <h3>The old way</h3>
            <ul className="comparison-points">
              {painPoints.map((point) => (
                <li key={point}>
                  <span className="comparison-point-icon"><X size={13} strokeWidth={3} aria-hidden="true" /></span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <OldWayIllustration />
          </article>

          <article className="comparison-card comparison-card-proofly">
            <h3>The Proofly way</h3>
            <ul className="comparison-points">
              {solutions.map((point) => (
                <li key={point}>
                  <span className="comparison-point-icon"><Check size={13} strokeWidth={3} aria-hidden="true" /></span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
            <ProoflyWayIllustration />
          </article>
        </div>
      </div>
    </section>
  );
}
