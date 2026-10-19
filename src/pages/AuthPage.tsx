import { useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams, useLocation } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  LoaderCircle,
  CircleAlert,
  CheckCircle2,
  Mail,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import ProoflyLogo from "@/components/ProoflyLogo";
import "./AuthPage.css";

type AuthMode = "login" | "register" | "forgot" | "recovery";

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

function humanizeAuthError(err: Error | null | unknown): string {
  if (!err) return "An unexpected error occurred.";
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();

  if (lower.includes("invalid login credentials") || lower.includes("invalid_credentials")) {
    return "Invalid email or password. Please verify your credentials.";
  }
  if (lower.includes("email not confirmed") || lower.includes("email_not_confirmed")) {
    return "Your email has not been verified yet. Please check your inbox for the confirmation link.";
  }
  if (lower.includes("user already registered") || lower.includes("already registered")) {
    return "An account with this email already exists. Please sign in instead.";
  }
  if (lower.includes("password is known to be weak") || lower.includes("weak_password") || lower.includes("should be at least")) {
    return "Password is too common or easy to guess. Please choose a stronger password (at least 8 characters with numbers or symbols).";
  }
  if (lower.includes("rate limit") || lower.includes("too many requests")) {
    return "Too many requests. Please wait a few moments before trying again.";
  }
  return msg;
}

export default function AuthPage({ mode: initialMode = "login" }: { mode?: "login" | "register" }) {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { signIn, signUp, resetPassword, updatePassword, user, isRecovery } = useAuth();

  // Determine current active mode
  const modeParam = searchParams.get("mode") as AuthMode | null;
  const isHashRecovery = typeof window !== "undefined" && window.location.hash.includes("type=recovery");
  const [currentMode, setCurrentMode] = useState<AuthMode>(() => {
    if (isRecovery || isHashRecovery || modeParam === "recovery") return "recovery";
    if (modeParam === "forgot") return "forgot";
    if (modeParam === "register" || initialMode === "register") return "register";
    return "login";
  });

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "info"; text: string } | null>(null);

  // Sync mode changes from url
  useEffect(() => {
    if (isRecovery || isHashRecovery || modeParam === "recovery") {
      setCurrentMode("recovery");
    } else if (modeParam === "forgot") {
      setCurrentMode("forgot");
    } else if (modeParam === "register" || initialMode === "register") {
      setCurrentMode("register");
    } else {
      setCurrentMode("login");
    }
  }, [modeParam, initialMode, isRecovery, isHashRecovery]);

  // If already logged in and not in recovery mode, redirect to target
  useEffect(() => {
    if (user && currentMode !== "recovery") {
      const redirectTo = searchParams.get("redirectTo");
      const stateFrom = (location.state as { from?: { pathname: string; search?: string } })?.from;
      let target = "/projects";
      if (redirectTo) {
        target = decodeURIComponent(redirectTo);
      } else if (stateFrom?.pathname) {
        target = stateFrom.pathname + (stateFrom.search || "");
      }
      navigate(target, { replace: true });
    }
  }, [user, currentMode, searchParams, location, navigate]);

  // Reset form inputs when mode switches
  useEffect(() => {
    setErrors({});
    setNotice(null);
    setSubmitting(false);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
  }, [currentMode]);

  const validate = (): boolean => {
    const next: Record<string, string> = {};

    if (currentMode !== "recovery") {
      if (!email.trim()) {
        next.email = "Please enter your email address.";
      } else if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
        next.email = "That doesn't look like a valid email.";
      }
    }

    if (currentMode === "register" || currentMode === "login" || currentMode === "recovery") {
      if (!password) {
        next.password = currentMode === "login" ? "Please enter your password." : "Please choose a password.";
      } else if ((currentMode === "register" || currentMode === "recovery") && password.length < 8) {
        next.password = "Password must be at least 8 characters.";
      }
    }

    if ((currentMode === "register" || currentMode === "recovery") && confirmPassword !== password) {
      next.confirmPassword = "Passwords do not match.";
    }

    if (currentMode === "register" && !agreeTerms) {
      next.agreeTerms = "Please accept the terms to continue.";
    }

    setErrors(next);
    const firstInvalid = Object.keys(next)[0];
    if (firstInvalid) document.getElementById(firstInvalid)?.focus();
    return Object.keys(next).length === 0;
  };

  const redirectAfterSuccess = () => {
    const redirectTo = searchParams.get("redirectTo");
    const stateFrom = (location.state as { from?: { pathname: string; search?: string } })?.from;
    let target = "/projects";
    if (redirectTo) {
      target = decodeURIComponent(redirectTo);
    } else if (stateFrom?.pathname) {
      target = stateFrom.pathname + (stateFrom.search || "");
    }
    navigate(target, { replace: true });
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!validate() || submitting) return;
    setSubmitting(true);
    setNotice(null);
    setErrors({});

    try {
      if (currentMode === "forgot") {
        const { error } = await resetPassword(email);
        if (error) {
          setErrors({ form: humanizeAuthError(error) });
        } else {
          setNotice({
            type: "success",
            text: `Password reset instructions have been sent to ${email.trim()}. Please check your inbox.`,
          });
        }
        return;
      }

      if (currentMode === "recovery") {
        const { error } = await updatePassword(password);
        if (error) {
          setErrors({ form: humanizeAuthError(error) });
        } else {
          setNotice({
            type: "success",
            text: "Your password has been updated successfully! Redirecting to workspace...",
          });
          setTimeout(() => redirectAfterSuccess(), 1500);
        }
        return;
      }

      if (currentMode === "register") {
        const { error, needsConfirmation } = await signUp(email, password, name);
        if (error) {
          setErrors({ form: humanizeAuthError(error) });
          return;
        }
        if (needsConfirmation) {
          setNotice({
            type: "info",
            text: `Account created for ${email.trim()}! Please verify your email before logging in.`,
          });
          return;
        }
        redirectAfterSuccess();
        return;
      }

      // Login mode
      const { error } = await signIn(email, password);
      if (error) {
        setErrors({ form: humanizeAuthError(error) });
        return;
      }
      redirectAfterSuccess();
    } catch (err: unknown) {
      setErrors({ form: humanizeAuthError(err) });
    } finally {
      setSubmitting(false);
    }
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
          <Link to="/" className="auth-back">
            <ArrowLeft size={15} /> Back to home
          </Link>
          <Link to="/" className="auth-brand" aria-label="Proofly home">
            <ProoflyLogo size="md" />
          </Link>
        </header>

        <div className="auth-form-wrap">
          <div className="auth-card">
            {/* Header Titles */}
            <h1 id="auth-title" className="text-2xl font-extrabold tracking-tight text-slate-900">
              {currentMode === "login" && "Sign in"}
              {currentMode === "register" && "Create your account"}
              {currentMode === "forgot" && "Reset your password"}
              {currentMode === "recovery" && "Choose new password"}
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-slate-500">
              {currentMode === "login" && "Enter your credentials to continue to Proofly."}
              {currentMode === "register" && "Start reviewing and collecting feedback on live websites."}
              {currentMode === "forgot" && "Enter your account email to receive a password recovery link."}
              {currentMode === "recovery" && "Create a secure new password for your account."}
            </p>

            <div className="auth-form-content">
              {/* Form Error Banner */}
              {errors.form && (
                <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs flex items-center gap-2">
                  <CircleAlert size={15} className="flex-shrink-0 text-red-500" />
                  <span>{errors.form}</span>
                </div>
              )}

              {/* Form Success/Info Notice */}
              {notice && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-center gap-2 ${
                    notice.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-blue-200 bg-blue-50 text-blue-800"
                  }`}
                  role="status"
                >
                  <CheckCircle2
                    size={15}
                    className={`flex-shrink-0 ${notice.type === "success" ? "text-emerald-600" : "text-blue-600"}`}
                  />
                  <span>{notice.text}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="auth-fields" aria-busy={submitting}>
                {/* Name field for registration */}
                {currentMode === "register" && (
                  <Field
                    id="name"
                    label="Full name"
                    type="text"
                    placeholder="e.g. Sarah Chen"
                    autoComplete="name"
                    name="name"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      clearError("name");
                    }}
                  />
                )}

                {/* Email field (for login, register, forgot) */}
                {currentMode !== "recovery" && (
                  <Field
                    id="email"
                    label="Email address"
                    type="email"
                    placeholder="you@company.com"
                    autoComplete="email"
                    name="email"
                    required
                    error={errors.email}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      clearError("email");
                    }}
                    trailing={<Mail size={16} className="text-slate-400" />}
                  />
                )}

                {/* Password field (for login, register, recovery) */}
                {currentMode !== "forgot" && (
                  <Field
                    id="password"
                    label={currentMode === "recovery" ? "New password" : "Password"}
                    type={showPassword ? "text" : "password"}
                    placeholder={currentMode === "login" ? "Enter your password" : "At least 8 characters"}
                    autoComplete={currentMode === "login" ? "current-password" : "new-password"}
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
                )}

                {/* Confirm password (for register, recovery) */}
                {(currentMode === "register" || currentMode === "recovery") && (
                  <Field
                    id="confirmPassword"
                    label={currentMode === "recovery" ? "Confirm new password" : "Confirm password"}
                    type={showConfirmPassword ? "text" : "password"}
                    placeholder="Re-enter password"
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

                {/* Terms agreement checkbox */}
                {currentMode === "register" && (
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
                )}

                {/* Remember me & Forgot Password link on Login */}
                {currentMode === "login" && (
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
                      onClick={() => setCurrentMode("forgot")}
                      className="text-xs font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4]"
                    >
                      Forgot password?
                    </button>
                  </div>
                )}

                {/* Submit Action Button */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="auth-submit"
                >
                  {submitting ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      {currentMode === "login" && "Signing you in..."}
                      {currentMode === "register" && "Creating account..."}
                      {currentMode === "forgot" && "Sending reset link..."}
                      {currentMode === "recovery" && "Updating password..."}
                    </>
                  ) : (
                    <>
                      {currentMode === "login" && "Sign in"}
                      {currentMode === "register" && "Create account"}
                      {currentMode === "forgot" && "Send recovery email"}
                      {currentMode === "recovery" && "Set new password"}
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Bottom navigation switches between modes */}
            <div className="auth-switch">
              {currentMode === "login" && (
                <p>
                  Don't have an account?{" "}
                  <button
                    type="button"
                    onClick={() => setCurrentMode("register")}
                    className="font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4] hover:underline"
                  >
                    Sign up
                  </button>
                </p>
              )}

              {currentMode === "register" && (
                <p>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => setCurrentMode("login")}
                    className="font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4] hover:underline"
                  >
                    Sign in
                  </button>
                </p>
              )}

              {(currentMode === "forgot" || currentMode === "recovery") && (
                <p>
                  Remembered your password?{" "}
                  <button
                    type="button"
                    onClick={() => setCurrentMode("login")}
                    className="font-semibold text-[#087BFF] transition-colors hover:text-[#0055F4] hover:underline"
                  >
                    Back to sign in
                  </button>
                </p>
              )}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
