import { Check, X } from "lucide-react";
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

function GmailLogo() {
  return (
    <svg className="chaos-logo" viewBox="0 49.4 512 399.42" aria-hidden="true">
      <g fill="none" fillRule="evenodd">
        <g fillRule="nonzero">
          <path fill="#4285f4" d="M34.91 448.818h81.454V251L0 163.727V413.91c0 19.287 15.622 34.91 34.91 34.91z" />
          <path fill="#34a853" d="M395.636 448.818h81.455c19.287 0 34.909-15.622 34.909-34.909V163.727L395.636 251z" />
          <path fill="#fbbc04" d="M395.636 99.727V251L512 163.727v-46.545c0-43.142-49.25-67.782-83.782-41.891z" />
        </g>
        <path fill="#ea4335" d="M116.364 251V99.727L256 204.455 395.636 99.727V251L256 355.727z" />
        <path fill="#c5221f" fillRule="nonzero" d="M0 117.182v46.545L116.364 251V99.727L83.782 75.291C49.25 49.4 0 74.04 0 117.18z" />
      </g>
    </svg>
  );
}

function SlackLogo() {
  return (
    <svg className="chaos-logo" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#E01E5A" d="M5.042 15.165a2.528 2.528 0 0 1-2.52 2.523A2.528 2.528 0 0 1 0 15.165a2.527 2.527 0 0 1 2.522-2.52h2.52v2.52z" />
      <path fill="#E01E5A" d="M6.313 15.165a2.527 2.527 0 0 1 2.521-2.52 2.527 2.527 0 0 1 2.521 2.52v6.313A2.528 2.528 0 0 1 8.834 24a2.528 2.528 0 0 1-2.521-2.522v-6.313z" />
      <path fill="#36C5F0" d="M8.834 5.042a2.528 2.528 0 0 1-2.521-2.52A2.528 2.528 0 0 1 8.834 0a2.528 2.528 0 0 1 2.521 2.522v2.52H8.834z" />
      <path fill="#36C5F0" d="M8.834 6.313a2.528 2.528 0 0 1 2.521 2.521 2.528 2.528 0 0 1-2.521 2.521H2.522A2.528 2.528 0 0 1 0 8.834a2.528 2.528 0 0 1 2.522-2.521h6.312z" />
      <path fill="#2EB67D" d="M18.956 8.834a2.528 2.528 0 0 1 2.522-2.521A2.528 2.528 0 0 1 24 8.834a2.528 2.528 0 0 1-2.522 2.521h-2.522V8.834z" />
      <path fill="#2EB67D" d="M17.688 8.834a2.528 2.528 0 0 1-2.523 2.521 2.527 2.527 0 0 1-2.52-2.521V2.522A2.527 2.527 0 0 1 15.165 0a2.528 2.528 0 0 1 2.523 2.522v6.312z" />
      <path fill="#ECB22E" d="M15.165 18.956a2.528 2.528 0 0 1 2.523 2.522A2.528 2.528 0 0 1 15.165 24a2.527 2.527 0 0 1-2.52-2.522v-2.522h2.52z" />
      <path fill="#ECB22E" d="M15.165 17.688a2.527 2.527 0 0 1-2.52-2.523 2.526 2.526 0 0 1 2.52-2.52h6.313A2.527 2.527 0 0 1 24 15.165a2.528 2.528 0 0 1-2.522 2.523h-6.313z" />
    </svg>
  );
}

function DocsLogo() {
  return (
    <svg className="chaos-logo" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M13 3h26l12 12v43a3 3 0 0 1-3 3H13a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4z" fill="#4285F4" />
      <path d="M39 3v12h12z" fill="#A1C2FA" />
      <path d="M39 3v12h12" fill="none" stroke="#2765C4" strokeWidth="1.4" />
      <path d="M19 26h23M19 34h23M19 42h23M19 50h16" stroke="white" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}

function ChatBubbleLogo() {
  return (
    <svg className="chaos-logo" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="proofly-chat-grad" x2="1" y2="1">
          <stop stopColor="#A967E8" />
          <stop offset="1" stopColor="#7056D8" />
        </linearGradient>
      </defs>
      <path d="M12 12h40a6 6 0 0 1 6 6v24a6 6 0 0 1-6 6H31L16 58V48h-4a6 6 0 0 1-6-6V18a6 6 0 0 1 6-6z" fill="url(#proofly-chat-grad)" />
      <path d="M17 26h30M17 34h20" stroke="white" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

function OldWayIllustration() {
  return (
    <div className="comparison-art comparison-art-old" aria-hidden="true">
      <div className="comparison-blob comparison-blob-old" />

      <svg className="chaos-doodles" viewBox="0 0 220 320" fill="none">
        {/* Dashed connecting trails */}
        <path
          d="M168 62c22 14 25 46 6 66M98 112c16-14 36-10 52 2M76 176c4 22 25 32 45 27M136 168c-8 16-4 32 6 42"
          stroke="#F28DB2"
          strokeWidth="1.6"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
        {/* Accent burst lines top left & right of gmail */}
        <path d="M78 42l8 12M92 36l3 11M188 48l12-10M194 60l13-3" stroke="#E05284" strokeWidth="1.8" strokeLinecap="round" />
        {/* Tangled scribble knot */}
        <path
          d="M132 162c8-12 28-8 24 6-4 13-26 10-22-4 4-12 24-14 28-2 4 11-14 22-24 14-10-8-2-24 12-20 12 4 12 22-2 24-11 2-19-9-13-18 5-7 19-5 21 5 2 9-9 16-17 11"
          stroke="#EC6295"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Question marks */}
        <text x="64" y="110" fill="#E35688" fontSize="22" fontWeight="700" transform="rotate(-14 64 110)">?</text>
        <text x="176" y="182" fill="#E35688" fontSize="21" fontWeight="700" transform="rotate(14 176 182)">?</text>
        {/* Bottom rays near card & text */}
        <path d="M148 228l8 14M160 222l12 9" stroke="#E86F9A" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M180 278l13-4M182 290l14 2M176 301l10 7" stroke="#E05284" strokeWidth="1.8" strokeLinecap="round" />
        {/* Dashed curved arrow pointing to Feedback in chaos */}
        <path
          d="M66 258c2 18 14 28 32 28"
          stroke="#D6336C"
          strokeWidth="2"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />
        <path d="M91 280l8 6-8 6" stroke="#D6336C" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      <div className="chaos-card chaos-card-gmail">
        <span className="chaos-badge">3</span>
        <GmailLogo />
        <div className="chaos-lines">
          <span className="chaos-line chaos-line-long" />
          <span className="chaos-line chaos-line-short" />
        </div>
      </div>

      <div className="chaos-card chaos-card-slack">
        <SlackLogo />
        <div className="chaos-lines">
          <span className="chaos-line chaos-line-long" />
          <span className="chaos-line chaos-line-mid" />
        </div>
      </div>

      <div className="chaos-card chaos-card-docs">
        <DocsLogo />
        <div className="chaos-lines">
          <span className="chaos-line chaos-line-long" />
          <span className="chaos-line chaos-line-mid" />
        </div>
      </div>

      <div className="chaos-card chaos-card-chat">
        <ChatBubbleLogo />
        <div className="chaos-lines">
          <span className="chaos-line chaos-line-long" />
          <span className="chaos-line chaos-line-short" />
        </div>
      </div>

      <span className="comparison-handwriting">
        Feedback<br />in chaos
      </span>
    </div>
  );
}

function ProoflyWayIllustration() {
  return (
    <div className="comparison-art comparison-art-proofly" aria-hidden="true">
      <div className="comparison-blob comparison-blob-proofly" />

      {/* Clean, focused website preview card */}
      <div className="proofly-browser">
        <div className="proofly-browser-bar">
          <span className="dot dot-red" />
          <span className="dot dot-yellow" />
          <span className="dot dot-green" />
          <span className="proofly-url-pill">yourwebsite.com</span>
        </div>

        <div className="proofly-browser-body">
          <div className="proofly-media-preview">
            <span className="proofly-sun" />
            <svg className="proofly-mountains" viewBox="0 0 120 55" fill="none" preserveAspectRatio="none">
              <path d="M-4 55L34 16l38 39H-4Z" fill="#9BB8F6" />
              <path d="M38 55l38-30 48 30H38Z" fill="#B5CCF8" />
            </svg>

            {/* Pin #1: Resolved feedback */}
            <div className="proofly-pin proofly-pin-resolved">
              <Check size={11} strokeWidth={3.2} />
            </div>

            {/* Pin #2: Active visual feedback pin */}
            <div className="proofly-pin proofly-pin-active">
              <span>1</span>
            </div>
          </div>

          <div className="proofly-skeleton-row">
            <div className="proofly-skeleton-lines">
              <span className="proofly-s-line proofly-s-short" />
              <span className="proofly-s-line proofly-s-long" />
            </div>
            <span className="proofly-ready-pill">
              <Check size={10} strokeWidth={3} /> Ready
            </span>
          </div>
        </div>
      </div>

      {/* Crisp cursor clicking directly on the active pin */}
      <svg className="proofly-cursor" viewBox="0 0 28 28" fill="none">
        <path
          d="M6 4l18 7.5-7.8 2.8-2.8 7.8L6 4Z"
          fill="#0059EE"
          stroke="#fff"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
      </svg>

      {/* Clean approval comment card */}
      <div className="comparison-approval">
        <span className="comparison-avatar comparison-avatar-sarah">S</span>
        <div className="comparison-approval-text">
          <strong>Looks great!</strong>
          <span>Let's ship it! 🎉</span>
        </div>
        <span className="comparison-approval-check">
          <Check size={12} strokeWidth={3} />
        </span>
      </div>

      {/* Organized team avatars */}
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
