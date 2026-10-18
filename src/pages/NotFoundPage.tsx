import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-800 flex flex-col items-center justify-center p-6 text-center font-sans selection:bg-[#EAF4FF] selection:text-[#0055F4] relative">
      <div className="absolute top-0 inset-x-0 h-80 bg-gradient-to-b from-[#EAF4FF]/70 to-transparent pointer-events-none -z-10" />

      <div className="mb-6">
        <ProoflyLogo size="md" variant="full" />
      </div>

      <div className="w-16 h-16 rounded-2xl bg-[#EAF4FF] border border-[#087BFF]/20 flex items-center justify-center text-[#087BFF] font-black text-2xl mb-6 shadow-xs">
        404
      </div>
      <h1 className="text-3xl font-extrabold text-slate-900 mb-3 tracking-tight">Page not found</h1>
      <p className="text-slate-500 text-sm max-w-md mb-8 leading-relaxed">
        The link you are trying to access does not exist or has been moved.
      </p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 bg-[#087BFF] hover:bg-[#0055F4] text-white text-sm font-semibold px-6 py-3 rounded-xl transition-all shadow-md shadow-[#087BFF]/25 hover:shadow-lg hover:shadow-[#087BFF]/35 active:scale-[0.98]"
      >
        <ArrowLeft size={16} /> Back to home
      </Link>
    </div>
  );
}
