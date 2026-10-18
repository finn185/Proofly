import { Link } from "react-router-dom";
import { ArrowRight, Sparkles, Globe, MessageSquare, Layers } from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-800 flex flex-col font-sans selection:bg-[#EAF4FF] selection:text-[#0055F4]">
      {/* Top ambient glow with Light Blue (#EAF4FF) & Accent Blue (#00B8FF) */}
      <div className="absolute top-0 inset-x-0 h-96 bg-gradient-to-b from-[#EAF4FF]/80 via-[#EAF4FF]/30 to-transparent pointer-events-none -z-10" />

      {/* Header / Nav */}
      <header className="border-b border-slate-100/80 bg-[#FFFFFF]/80 backdrop-blur-md sticky top-0 z-50 px-6 py-4">
        <div className="max-w-7xl mx-auto w-full flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 group">
            <ProoflyLogo size="md" variant="full" />
          </Link>

          <nav className="flex items-center gap-4">
            <Link
              to="/login"
              className="text-sm font-semibold text-slate-600 hover:text-[#0055F4] transition-colors px-3 py-2"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="text-sm font-semibold bg-[#087BFF] hover:bg-[#0055F4] text-white px-5 py-2.5 rounded-xl transition-all shadow-md shadow-[#087BFF]/25 hover:shadow-lg hover:shadow-[#087BFF]/30 active:scale-[0.98]"
            >
              Get started free
            </Link>
          </nav>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-4 py-20 max-w-5xl mx-auto relative">
        {/* Badge */}
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#EAF4FF] border border-[#087BFF]/20 text-xs font-semibold text-[#0055F4] mb-8 shadow-xs">
          <Sparkles size={14} className="text-[#087BFF]" />
          <span>Proofly — Visual Website Review & Live Feedback</span>
        </div>

        {/* Main Title */}
        <h1 className="text-4xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight mb-6 text-slate-900 leading-[1.12]">
          Review visually. <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-[#087BFF] via-[#0055F4] to-[#00B8FF] bg-clip-text text-transparent">
            Fix confidently.
          </span>{" "}
          Approve faster.
        </h1>

        <p className="text-lg sm:text-xl text-slate-600 max-w-2xl mb-10 leading-relaxed">
          No script installation, no DNS verification. Enter any website URL, share the review link, and gather clear visual feedback directly on live pages.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-wrap items-center justify-center gap-4 mb-14">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2.5 bg-[#087BFF] hover:bg-[#0055F4] text-white font-semibold text-base px-7 py-3.5 rounded-xl transition-all shadow-lg shadow-[#087BFF]/30 hover:shadow-xl hover:shadow-[#087BFF]/40 active:scale-[0.98]"
          >
            Go to Dashboard <ArrowRight size={18} />
          </Link>
          <Link
            to="/r/demo"
            className="inline-flex items-center gap-2 bg-[#EAF4FF] hover:bg-[#EAF4FF]/80 text-[#0055F4] font-semibold text-base px-6 py-3.5 rounded-xl border border-[#087BFF]/20 transition-all hover:border-[#087BFF]/40"
          >
            View Live Demo
          </Link>
        </div>

        {/* Product Preview Mockup */}
        <div className="w-full max-w-4xl mb-16 rounded-2xl overflow-hidden border border-slate-200/80 shadow-2xl shadow-[#087BFF]/10 bg-white">
          <div className="bg-slate-50 border-b border-slate-200/60 px-4 py-2.5 flex items-center gap-2">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            </div>
            <div className="mx-auto flex items-center justify-center bg-white border border-slate-200/80 rounded-md px-4 py-1 text-xs text-slate-500 font-mono w-full max-w-md">
              https://studio-shoes.com · Proofly Live Workspace
            </div>
          </div>
          <img
            src="/assets/proofly/proofly-feedback-preview.png"
            alt="Proofly Live Review Workspace"
            className="w-full h-auto object-cover select-none"
          />
        </div>

        {/* Value Prop Badges */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 w-full max-w-4xl text-left">
          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-[#087BFF]/40 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-[#EAF4FF] text-[#087BFF] flex items-center justify-center mb-3">
              <Globe size={20} />
            </div>
            <h3 className="font-bold text-slate-900 text-sm mb-1">Zero Script Installation</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Review any public HTTPS website instantly through our secure live proxy gateway.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-[#087BFF]/40 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-[#EAF4FF] text-[#087BFF] flex items-center justify-center mb-3">
              <MessageSquare size={20} />
            </div>
            <h3 className="font-bold text-slate-900 text-sm mb-1">Visual Pins & Comments</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Pin comments to exact DOM elements or draw rectangles, arrows, and highlights.
            </p>
          </div>

          <div className="p-5 rounded-2xl bg-white border border-slate-200/80 shadow-sm hover:border-[#087BFF]/40 transition-colors">
            <div className="w-10 h-10 rounded-xl bg-[#EAF4FF] text-[#087BFF] flex items-center justify-center mb-3">
              <Layers size={20} />
            </div>
            <h3 className="font-bold text-slate-900 text-sm mb-1">Versions & Compare</h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Track changes across V1, V2, and V3 iterations with side-by-side comparisons.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-100 py-8 text-center text-xs text-slate-500 bg-[#FFFFFF]">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <ProoflyLogo size="sm" variant="full" />
            <span className="text-slate-400">| Live Website Review</span>
          </div>
          <p>Proofly &copy; {new Date().getFullYear()} — Review visually. Fix confidently. Approve faster.</p>
        </div>
      </footer>
    </div>
  );
}
