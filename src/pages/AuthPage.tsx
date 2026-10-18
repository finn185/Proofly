import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";

export default function AuthPage({ mode = "login" }: { mode?: "login" | "register" }) {
  const [searchParams] = useSearchParams();
  const isRegister = mode === "register" || searchParams.get("mode") === "register";

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-800 flex flex-col justify-center items-center px-4 py-12 relative font-sans selection:bg-[#EAF4FF] selection:text-[#0055F4]">
      {/* Soft ambient background glow */}
      <div className="absolute top-0 inset-x-0 h-96 bg-gradient-to-b from-[#EAF4FF]/70 via-[#EAF4FF]/20 to-transparent pointer-events-none -z-10" />

      <div className="w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0055F4] mb-6 transition-colors"
        >
          <ArrowLeft size={14} /> Back to home
        </Link>

        <div className="bg-white border border-slate-200/90 rounded-3xl p-8 sm:p-9 shadow-xl shadow-slate-200/40 relative">
          {/* Logo */}
          <div className="mb-6">
            <ProoflyLogo size="md" variant="full" />
          </div>

          <h1 className="text-2xl font-extrabold text-slate-900 mb-2 tracking-tight">
            {isRegister ? "Create your Proofly account" : "Log in to Proofly"}
          </h1>
          <p className="text-sm text-slate-500 mb-6 leading-relaxed">
            {isRegister
              ? "Start reviewing websites and collecting visual feedback with your team."
              : "Welcome back. Log in to manage your review projects."}
          </p>

          {/* Google OAuth Button */}
          <div className="space-y-4">
            <button
              type="button"
              className="w-full py-3 px-4 bg-white hover:bg-slate-50 text-slate-700 font-semibold rounded-xl border border-slate-200 flex items-center justify-center gap-3 transition-all shadow-xs hover:border-slate-300 active:scale-[0.99] cursor-pointer text-sm"
              onClick={() => alert("Google Auth placeholder — ready to connect with your OAuth Client ID")}
            >
              <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>Continue with Google</span>
            </button>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink mx-3 text-xs text-slate-400 uppercase tracking-wider font-medium">or with email</span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>

            {/* Email form */}
            <div className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Work email</label>
                <input
                  type="email"
                  placeholder="name@company.com"
                  className="w-full px-3.5 py-2.5 bg-slate-50/60 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#087BFF] focus:bg-white focus:ring-3 focus:ring-[#087BFF]/10 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 bg-slate-50/60 border border-slate-200 rounded-xl text-sm text-slate-800 placeholder-slate-400 focus:outline-none focus:border-[#087BFF] focus:bg-white focus:ring-3 focus:ring-[#087BFF]/10 transition-all"
                />
              </div>

              <Link
                to="/dashboard"
                className="w-full py-3 bg-[#087BFF] hover:bg-[#0055F4] text-white font-semibold rounded-xl flex items-center justify-center transition-all text-sm shadow-md shadow-[#087BFF]/25 hover:shadow-lg hover:shadow-[#087BFF]/35 active:scale-[0.98]"
              >
                {isRegister ? "Create account" : "Sign in"}
              </Link>
            </div>
          </div>

          <div className="mt-8 text-center text-xs text-slate-500">
            {isRegister ? (
              <p>
                Already have an account?{" "}
                <Link to="/login" className="text-[#087BFF] hover:text-[#0055F4] font-semibold hover:underline">
                  Sign in
                </Link>
              </p>
            ) : (
              <p>
                Don't have an account?{" "}
                <Link to="/register" className="text-[#087BFF] hover:text-[#0055F4] font-semibold hover:underline">
                  Sign up free
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
