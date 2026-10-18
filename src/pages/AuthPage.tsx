import { useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LoaderCircle,
  CircleAlert,
} from "lucide-react";
import ProoflyLogo from "@/components/ProoflyLogo";
import "./AuthPage.css";

type Mode = "login" | "register";

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  trailing?: ReactNode;
  id: string;
}

function Field({ label, error, trailing, id, ...inputProps }: FieldProps) {
  return (
    <div className="auth-field">
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      <div
        className={`relative flex items-center rounded-xl border bg-white transition-all ${
          error
            ? "border-red-300 focus-within:border-red-400 focus-within:ring-3 focus-within:ring-red-500/10"
            : "border-slate-200 focus-within:border-[#087BFF] focus-within:ring-3 focus-within:ring-[#087BFF]/15"
        }`}
      >
        <input
          id={id}
          {...inputProps}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : inputProps["aria-describedby"]}
          className="w-full bg-transparent px-3 py-3 text-sm text-slate-800 placeholder-slate-400 outline-none"
        />
        {trailing && <span className="pr-2 flex-shrink-0">{trailing}</span>}
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-red-500">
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
      aria-pressed={visible}
      className="grid place-items-center w-8 h-8 rounded-lg text-slate-400 hover:text-[#087BFF] hover:bg-[#EAF4FF] transition-colors"
    >
      {visible ? <EyeOff size={15} /> : <Eye size={15} />}
    </button>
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
  const [notice, setNotice] = useState("");
  const submitTimer = useRef<number>();

  useEffect(() => {
    setErrors({});
    setNotice("");
    setSubmitting(false);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setAgreeTerms(false);
    return () => window.clearTimeout(submitTimer.current);
  }, [isRegister]);

  const validate = (): boolean => {
    const next: Record<string, string> = {};
    if (!email.trim()) next.email = "Please enter your email address.";
    else if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = "That doesn't look like a valid email.";
    if (!password) next.password = isRegister ? "Please choose a password." : "Please enter your password.";
    else if (isRegister && password.length < 8) next.password = "Use at least 8 characters.";
    if (isRegister && confirmPassword !== password) next.confirmPassword = "Passwords don't match.";
    if (isRegister && !agreeTerms) next.agreeTerms = "Please accept the terms to continue.";
    setErrors(next);
    const firstInvalid = Object.keys(next)[0];
    if (firstInvalid) document.getElementById(firstInvalid)?.focus();
    return Object.keys(next).length === 0;
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    submitTimer.current = window.setTimeout(() => navigate("/dashboard"), 700);
  };

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  return (
    <main className="auth-page">
      <section className="auth-form-panel" aria-labelledby="auth-title">
        <header className="auth-topbar">
          <Link to="/" className="auth-back"><ArrowLeft size={15} /> Back to home</Link>
          <Link to="/" className="auth-brand" aria-label="Proofly home"><ProoflyLogo size="md" /></Link>
        </header>
        <div className="auth-form-wrap">
        <div className="auth-card">
          <h1 id="auth-title" className="text-2xl font-extrabold tracking-tight text-slate-900">
            {isRegister ? "Create your account" : "Sign in"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {isRegister
              ? "Create an account to start using Proofly."
              : "Enter your details to continue to Proofly."}
          </p>

          <div className="auth-form-content">
            <button
              type="button"
              onClick={() => setNotice("Google sign-in isn’t available yet. You can explore the preview using the email form.")}
              className="auth-google"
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

            <div className="flex items-center gap-3 py-1">
              <span className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
                or with email
              </span>
              <span className="h-px flex-1 bg-slate-200" />
            </div>

            {notice && <p className="auth-notice" role="status">{notice}</p>}
            <form onSubmit={handleSubmit} noValidate className="auth-fields" aria-busy={submitting}>
              <Field
                id="email"
                label="Work email"
                type="email"
                placeholder="name@company.com"
                autoComplete="email"
                name="email"
                required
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
                name="password"
                required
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
                  name="confirmPassword"
                  required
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
                      id="agreeTerms"
                      aria-invalid={Boolean(errors.agreeTerms)}
                      aria-describedby={errors.agreeTerms ? "terms-error" : undefined}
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
                    <p id="terms-error" role="alert" className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-red-500">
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
                    onClick={() => setNotice("Password reset isn’t available in this preview. No account credentials are required to explore the dashboard.")}
                    className="text-xs font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4]"
                  >
                    Forgot password?
                  </button>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="auth-submit"
              >
                {submitting ? (
                  <>
                    <LoaderCircle size={16} className="animate-spin" />
                    {isRegister ? "Creating account..." : "Signing you in..."}
                  </>
                ) : (
                  <>
                    {isRegister ? "Create account" : "Sign in"}
                  </>
                )}
              </button>
            </form>
          </div>

          <p className="auth-switch">
            {isRegister ? "Already have an account? " : "Don't have an account? "}
            <Link
              to={isRegister ? "/login" : "/register"}
              className="font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4] hover:underline"
            >
              {isRegister ? "Sign in" : "Sign up"}
            </Link>
          </p>
        </div>
        </div>
      </section>
    </main>
  );
}
