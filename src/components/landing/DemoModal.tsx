import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { X, CheckCircle2, Sparkles, ExternalLink } from "lucide-react";

interface DemoModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function DemoModal({ isOpen, onClose }: DemoModalProps) {
  const [activeStep, setActiveStep] = useState(0);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (isOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const demoSteps = [
    {
      title: "1. Visual Feedback Pins",
      desc: "Click directly on live website elements to pin precise comments, tag teammates, and attach details.",
      previewImg: "/assets/proofly/proofly-product-feedback-showcase.png?v=2",
      tag: "Dom Element Pinning",
    },
    {
      title: "2. Inspect & Copy Proposals",
      desc: "Edit headlines, adjust styles, and preview visual proposals live in the browser before code is touched.",
      previewImg: "/assets/proofly/proofly-product-inspect-showcase.png",
      tag: "Live In-Browser Proposals",
    },
    {
      title: "3. Fast Team Alignment",
      desc: "Multiplayer presence, automated browser diagnostics, and one-click resolution tracking.",
      previewImg: "/assets/proofly/proofly-product-feedback-showcase.png?v=2",
      tag: "Collaborative Review",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 animate-fade-in">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal Dialog */}
      <div className="relative w-full max-w-4xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200/80 overflow-hidden z-10 flex flex-col max-h-[92vh]">
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Proofly Product Tour
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors"
            aria-label="Close demo"
          >
            <X size={20} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
          <div className="text-center max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF4FF] text-[#0866F5] text-xs font-semibold mb-3">
              <Sparkles size={13} />
              Interactive Review Walkthrough
            </div>
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              See how Proofly streamlines website reviews
            </h3>
            <p className="text-sm text-slate-600 mt-2">
              No browser extensions, no code snippets. Enter any website URL and gather actionable visual feedback with your team.
            </p>
          </div>

          {/* Interactive Step Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 bg-slate-100/80 p-1.5 rounded-xl border border-slate-200/60">
            {demoSteps.map((step, idx) => (
              <button
                key={step.title}
                onClick={() => setActiveStep(idx)}
                className={`px-3.5 py-2.5 rounded-lg text-left transition-all text-xs sm:text-sm font-semibold flex items-center justify-between ${
                  activeStep === idx
                    ? "bg-white text-[#0866F5] shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <span>{step.title}</span>
                {activeStep === idx && <CheckCircle2 size={16} className="text-[#0866F5] shrink-0" />}
              </button>
            ))}
          </div>

          {/* Active Step Preview */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-950 group">
            {/* Browser Header Bar */}
            <div className="bg-slate-900/90 px-4 py-2.5 flex items-center justify-between border-b border-slate-800 text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80" />
                <span className="text-slate-400 font-mono ml-2 hidden sm:inline">
                  https://studio-shoes.com
                </span>
              </div>
              <span className="text-[11px] font-medium text-blue-400 bg-blue-950/80 px-2.5 py-0.5 rounded-full border border-blue-800/40">
                {demoSteps[activeStep].tag}
              </span>
            </div>

            {/* Showcase Image */}
            <div className="relative overflow-hidden aspect-[16/9] bg-slate-900 flex items-center justify-center">
              <img
                src={demoSteps[activeStep].previewImg}
                alt={demoSteps[activeStep].title}
                className="w-full h-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.01]"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent pointer-events-none" />

              <div className="absolute bottom-4 left-4 right-4 sm:left-6 sm:right-6 text-white text-xs sm:text-sm bg-slate-900/80 backdrop-blur-md p-3.5 rounded-xl border border-white/10 flex items-center justify-between">
                <p className="line-clamp-2 max-w-xl text-slate-200">
                  {demoSteps[activeStep].desc}
                </p>
                <span className="hidden sm:inline-flex items-center gap-1 text-xs text-blue-300 font-semibold shrink-0 ml-4">
                  Feature preview
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <p className="text-xs text-slate-500 text-center sm:text-left">
            Want to test it live with your own eyes? No sign-up required.
          </p>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              onClick={onClose}
              className="flex-1 sm:flex-none text-xs font-semibold text-slate-600 hover:text-slate-900 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 transition-colors"
            >
              Close
            </button>
            <Link
              to="/r/demo"
              onClick={onClose}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 text-xs font-semibold bg-[#0866F5] hover:bg-[#0052CC] text-white px-5 py-2.5 rounded-xl transition-all shadow-md shadow-[#0866F5]/25 hover:shadow-lg"
            >
              Launch Live Workspace <ExternalLink size={14} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
