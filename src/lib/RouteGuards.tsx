import { type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "./AuthContext";
import ProoflyLogo from "@/components/ProoflyLogo";
import { Loader2 } from "lucide-react";

/**
 * Screen displayed while checking active Supabase session
 */
export function AuthLoadingScreen({ message = "Verifying session..." }: { message?: string }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        minHeight: "100vh",
        background: "#0c111d",
        color: "#f8fafc",
        fontFamily: "Inter, system-ui, -apple-system, sans-serif",
        padding: 24,
      }}
    >
      <div style={{ transform: "scale(1.1)", marginBottom: 20 }}>
        <ProoflyLogo size="lg" />
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          color: "#94a3b8",
          fontSize: 14,
          fontWeight: 500,
        }}
      >
        <Loader2
          size={18}
          style={{
            animation: "spin 1s linear infinite",
            color: "#087BFF",
          }}
        />
        <span>{message}</span>
      </div>
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}

/**
 * ProtectedRoute: Requires active authentication.
 * If user is not authenticated, redirects to /login with redirectTo set to the current URL.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen message="Checking authorization..." />;
  }

  if (!user) {
    // Preserve full target URL including search query (e.g. /projects/proj_techstore?tab=settings)
    const targetUrl = encodeURIComponent(location.pathname + location.search);
    return (
      <Navigate
        to={`/login?redirectTo=${targetUrl}`}
        state={{ from: location }}
        replace
      />
    );
  }

  return <>{children}</>;
}

/**
 * PublicOnlyRoute: For /login and /register pages.
 * If user is already authenticated, redirects them back to their requested page or /projects.
 */
export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen message="Connecting..." />;
  }

  if (user) {
    const searchParams = new URLSearchParams(location.search);
    const redirectTo = searchParams.get("redirectTo");
    const stateFrom = (location.state as { from?: { pathname: string; search?: string } })?.from;

    let destination = "/projects";
    if (redirectTo) {
      destination = decodeURIComponent(redirectTo);
    } else if (stateFrom?.pathname) {
      destination = stateFrom.pathname + (stateFrom.search || "");
    }

    return <Navigate to={destination} replace />;
  }

  return <>{children}</>;
}
