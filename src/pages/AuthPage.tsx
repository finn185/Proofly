import { useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  Lock,
  Mail,
  LoaderCircle,
  CircleAlert,
  MessageCircle,
} from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";

type Mode = "login" | "register";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  icon: ReactNode;
  error?: string;
  trailing?: ReactNode;
  id: string;
}

function Field({ label, icon, error, trailing, id, ...inputProps }: FieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      <div
        className={`relative flex items-center rounded-xl border bg-slate-50/60 transition-all focus-within:bg-white ${
          error
            ? "border-red-300 focus-within:border-red-400 focus-within:ring-3 focus-within:ring-red-500/10"
            : "border-slate-200 focus-within:border-[#087BFF] focus-within:ring-3 focus-within:ring-[#087BFF]/10"
        }`}
      >
        <span className="pl-3.5 text-slate-400 flex-shrink-0 [&>svg]:w-4 [&>svg]:h-4">{icon}</span>
        <input
          id={id}
          {...inputProps}
          className="w-full bg-transparent px-3 py-2.5 text-sm text-slate-800 placeholder-slate-400 outline-none"
        />
        {trailing && <span className="pr-2.5 flex-shrink-0">{trailing}</span>}
      </div>
      {error && (
        <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-red-500">
          <CircleAlert size={12} /> {error}
        </p>
      )}
    </div>
  );
}

function PasswordToggle({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide password" : "Show password"}
      className="grid place-items-center w-8 h-8 rounded-lg text-slate-400 hover:text-[#087BFF] hover:bg-[#EAF4FF] transition-colors"
    >
      {visible ? <EyeOff size={15} /> : <Eye size={15} />}
    </button>
  );
}

const PANEL_BULLETS = [
  "Pin comments and report bugs right on the page",
  "Invite your team and clients to any review link",
  "Keep every revision and decision in one place",
];

function BrandPanel() {
  return (
    <div className="relative hidden lg:flex w-[46%] max-w-[560px] flex-col justify-between overflow-hidden bg-[#0052CC] p-12 text-white">
      {/* Ambient decoration */}
      <div className="absolute -top-32 -right-32 h-96 w-96 rounded-full bg-[#087BFF]/50 blur-3xl" />
      <div className="absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-[#06B6D4]/25 blur-3xl" />
      <div className="absolute inset-0 bg-gradient-to-br from-[#0866F5]/40 via-transparent to-[#0040A8]/60" />

      <div className="relative">
        <div className="flex items-center gap-2.5">
          <ProoflyLogo size="md" variant="icon" />
          <span className="text-xl font-extrabold tracking-tight">Proofly</span>
        </div>
      </div>

      <div className="relative">
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.14em] text-[#BFD9FF]">
          Visual feedback for websites
        </p>
        <h2 className="text-3xl font-extrabold leading-[1.2] tracking-tight">
          Website feedback,
          <br />
          right where it belongs.
        </h2>
        <ul className="mt-8 space-y-3.5">
          {PANEL_BULLETS.map((bullet) => (
            <li key={bullet} className="flex items-start gap-3 text-sm text-[#DDEBFF]">
              <span className="mt-0.5 grid h-5 w-5 flex-shrink-0 place-items-center rounded-full bg-white/15">
                <Check size={12} className="text-white" />
              </span>
              {bullet}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-white text-[#0866F5]">
            <MessageCircle size={16} />
          </span>
          <div>
            <p className="text-sm font-semibold">“Our clients finally see feedback in context.”</p>
            <p className="mt-1 text-xs text-[#BFD9FF]">Design studio team, reviewing every release</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function AuthPage({ mode = "login" }: { mode?: Mode }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const isRegister = mode === "register" || searchParams.get("mode") === "register";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!email.trim()) next.email = "Please enter your email address.";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = "That doesn't look like a valid email.";
    if (!password) next.password = isRegister ? "Please choose a password." : "Please enter your password.";
    else if (isRegister && password.length < 8) next.password = "Use at least 8 characters.";
    if (isRegister && confirmPassword !== password) next.confirmPassword = "Passwords don't match.";
    if (isRegister && !agreeTerms) next.agreeTerms = "Please accept the terms to continue.";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    window.setTimeout(() => navigate("/dashboard"), 700);
  };

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  return (
    <div className="min-h-screen bg-white text-slate-800 flex font-sans selection:bg-[#EAF4FF] selection:text-[#0055F4]">
      {/* Form side */}
      <div className="relative flex flex-1 flex-col px-5 py-8 sm:px-10 lg:px-16 xl:px-24">
        <div className="absolute top-0 inset-x-0 h-72 bg-gradient-to-b from-[#EAF4FF]/70 via-[#EAF4FF]/25 to-transparent pointer-events-none lg:hidden" />

        <Link
          to="/"
          className="relative inline-flex items-center gap-1.5 self-start rounded-lg px-1.5 py-1 text-xs font-medium text-slate-500 transition-colors hover:text-[#0055F4]"
        >
          <ArrowLeft size={14} /> Back to home
        </Link>

        <div className="relative mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div className="mb-8 lg:hidden">
            <ProoflyLogo size="md" variant="full" />
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[1.75rem]">
            {isRegister ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {isRegister
              ? "Start reviewing websites and collecting visual feedback with your team — free."
              : "Log in to manage your projects and review links."}
          </p>

          <div className="mt-7 space-y-4">
            <button
              type="button"
              onClick={() => alert("Google Auth placeholder — ready to connect with your OAuth Client ID")}
              className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 shadow-xs transition-all hover:border-slate-300 hover:bg-slate-50 active:scale-[0.99]"
            >
              <svg className="h-5 w-5 flex-shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
              Continue with Google
            </button>

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                or with email
              </span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <Field
                id="email"
                label="Work email"
                type="email"
                placeholder="name@company.com"
                autoComplete="email"
                icon={<Mail />}
                error={errors.email}
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  clearError("email");
                }}
              />

              <Field
                id="password"
                label="Password"
                type={showPassword ? "text" : "password"}
                placeholder={isRegister ? "At least 8 characters" : "Enter your password"}
                autoComplete={isRegister ? "new-password" : "current-password"}
                icon={<Lock />}
                error={errors.password}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  clearError("password");
                }}
                trailing={
                  <PasswordToggle
                    visible={showPassword}
                    onToggle={() => setShowPassword((v) => !v)}
                  />
                }
              />

              {isRegister && (
                <Field
                  id="confirmPassword"
                  label="Confirm password"
                  type={showConfirmPassword ? "text" : "password"}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  icon={<Lock />}
                  error={errors.confirmPassword}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    clearError("confirmPassword");
                  }}
                  trailing={
                    <PasswordToggle
                      visible={showConfirmPassword}
                      onToggle={() => setShowConfirmPassword((v) => !v)}
                    />
                  }
                />
              )}

              {isRegister ? (
                <div>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-slate-500">
                    <input
                      type="checkbox"
                      checked={agreeTerms}
                      onChange={(e) => {
                        setAgreeTerms(e.target.checked);
                        clearError("agreeTerms");
                      }}
                      className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 accent-[#087BFF]"
                    />
                    <span>
                      I agree to the{" "}
                      <span className="font-semibold text-[#087BFF]">Terms of Service</span> and{" "}
                      <span className="font-semibold text-[#087BFF]">Privacy Policy</span>.
                    </span>
                  </label>
                  {errors.agreeTerms && (
                    <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-red-500">
                      <CircleAlert size={12} /> {errors.agreeTerms}
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                      className="h-3.5 w-3.5 accent-[#087BFF]"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    className="text-xs font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4]"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#087BFF] py-3 text-sm font-semibold text-white shadow-md shadow-[#087BFF]/25 transition-all hover:bg-[#0055F4] hover:shadow-lg hover:shadow-[#087BFF]/35 active:scale-[0.98] disabled:cursor-wait disabled:opacity-80"
              >
                {submitting ? (
                  <>
                    <LoaderCircle size={16} className="animate-spin" />
                    {isRegister ? "Creating account..." : "Signing you in..."}
                  </>
                ) : (
                  <>
                    {isRegister ? "Create account" : "Sign in"}
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="mt-8 text-center text-xs text-slate-500">
            {isRegister ? "Already have an account? " : "Don't have an account? "}
            <Link
              to={isRegister ? "/login" : "/register"}
              className="font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4] hover:underline"
            >
              {isRegister ? "Sign in" : "Sign up free"}
            </Link>
          </p>
        </div>
      </div>

      <BrandPanel />
    </div>
  );
}
