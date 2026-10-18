import { useState } from "react";
import { Plus, Minus, ArrowUpRight } from "lucide-react";
import type { FaqItem } from "./types";

export const FAQ_ITEMS: FaqItem[] = [
  {
    question: "What is Proofly?",
    answer:
      "Proofly is a collaborative website review platform designed for design studios, agencies, product teams, and clients. It allows you to enter any website URL and immediately gather visual feedback, propose copy and style edits, and report bugs directly on the live site—without requiring browser extensions, script snippets, or DNS changes.",
  },
  {
    question: "How does visual feedback work?",
    answer:
      "Simply click anywhere on a live page to drop a feedback pin. You can annotate exact DOM elements, highlight paragraphs, draw shapes (such as arrows and rectangles), and tag teammates. The pins remain anchored to the correct elements even when the window is resized or viewports switch from desktop to tablet or mobile.",
  },
  {
    question: "Can I invite my clients?",
    answer:
      "Yes! Proofly was built specifically to eliminate client feedback friction. You can generate a shareable link that allows clients to point and click without creating an account or installing anything. If you prefer restricted access, you can also require authenticated invitations.",
  },
  {
    question: "Can Proofly review any website?",
    answer:
      "Yes. Any publicly accessible HTTPS website can be loaded through our secure real-time proxy gateway. Proofly also supports staging sites, password-protected previews, and local development environments via local tunneling.",
  },
  {
    question: "How does bug reporting work?",
    answer:
      "Whenever you or a team member leaves a comment or reports an issue, Proofly automatically captures crucial diagnostic metadata: exact viewport width, browser engine and version, operating system, device pixel ratio, and active console error logs. This enables developers to reproduce and resolve bugs in minutes instead of days.",
  },
  {
    question: "Can I compare website versions?",
    answer:
      "Yes. Proofly features a built-in Version Comparison mode. You can compare iterations side-by-side (such as V1 Initial vs. V2 Revisions) to visually verify that all requested changes and client comments have been accurately completed before final production deployment.",
  },
];

export default function FaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  return (
    <section id="faq" className="landing-section landing-faq">
      <div className="landing-container faq-layout">
        <div className="faq-intro"><p className="section-eyebrow">FAQ</p><h2 className="section-title">Questions, answered.</h2><p className="section-description">Learn more about reviewing websites with Proofly.</p><a href="mailto:support@proofly.app">Contact support <ArrowUpRight size={17} /></a></div>
        <div className="faq-list">
          {FAQ_ITEMS.map((item, index) => {
            const isOpen = openIndex === index;
            return (
              <div key={item.question} className={"faq-item " + (isOpen ? "is-open" : "")}>
                <button type="button" onClick={() => setOpenIndex(isOpen ? null : index)} aria-expanded={isOpen} aria-controls={"faq-answer-" + index} id={"faq-question-" + index}><span>{item.question}</span>{isOpen ? <Minus size={19} /> : <Plus size={19} />}</button>
                {isOpen && <div id={"faq-answer-" + index} role="region" aria-labelledby={"faq-question-" + index} className="faq-answer">{item.answer}</div>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
