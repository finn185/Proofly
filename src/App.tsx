import { lazy, Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";
import { AuthProvider } from "@/lib/AuthContext";
import { ProtectedRoute, PublicOnlyRoute } from "@/lib/RouteGuards";
import "@/workspace/workspace-reference.css";

// Only the marketing page ships in the entry bundle. The workspace and review
// studio are large, so they load on demand (and are warmed up while idle).
const AuthPage = lazy(() => import("@/pages/AuthPage"));
const ActivityPage = lazy(() => import("@/workspace/ActivityFeed").then((m) => ({ default: m.ActivityPage })));
const WorkspaceDashboard = lazy(() => import("@/workspace/WorkspacePages").then((m) => ({ default: m.WorkspaceDashboard })));
const ExecutiveDashboard = lazy(() => import("@/workspace/WorkspacePages").then((m) => ({ default: m.ExecutiveDashboard })));
const ProjectPage = lazy(() => import("@/workspace/WorkspacePages").then((m) => ({ default: m.ProjectPage })));
const SharedReviewPage = lazy(() => import("@/pages/SharedReviewPage"));
const ReviewPage = lazy(() => import("@/pages/ReviewPage"));
const NotFoundPage = lazy(() => import("@/pages/NotFoundPage"));

function PageLoading() {
  return (
    <div role="status" aria-live="polite" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, color: "#475569", font: "14px system-ui, sans-serif" }}>
      <span aria-hidden="true" style={{ width: 20, height: 20, borderRadius: "50%", border: "2px solid #c7d2fe", borderTopColor: "#4f46e5", animation: "proofly-page-spin 0.8s linear infinite" }} />
      <style>{"@keyframes proofly-page-spin{to{transform:rotate(360deg)}}"}</style>
      Loading…
    </div>
  );
}

if (typeof window !== "undefined") {
  const warmUp = () => {
    void import("@/pages/ReviewPage");
    void import("@/pages/SharedReviewPage");
    void import("@/workspace/WorkspacePages");
    void import("@/pages/AuthPage");
  };
  const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(warmUp, { timeout: 4000 }); else window.setTimeout(warmUp, 2000);
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<PageLoading />}>
          <Routes>
            {/* Public Landing Page */}
            <Route path="/" element={<LandingPage />} />

            {/* Guest / Public Authentication Routes */}
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <AuthPage mode="login" />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <AuthPage mode="register" />
                </PublicOnlyRoute>
              }
            />

            {/* Protected Workspace & Project Routes */}
            <Route
              path="/activity"
              element={
                <ProtectedRoute>
                  <ActivityPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <ExecutiveDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects"
              element={
                <ProtectedRoute>
                  <WorkspaceDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects/new"
              element={
                <ProtectedRoute>
                  <WorkspaceDashboard newProject />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects/:id/created"
              element={
                <ProtectedRoute>
                  <ProjectPage created />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects/:id/settings"
              element={
                <ProtectedRoute>
                  <ProjectPage settings />
                </ProtectedRoute>
              }
            />
            <Route
              path="/projects/:id"
              element={
                <ProtectedRoute>
                  <ProjectPage />
                </ProtectedRoute>
              }
            />

            {/* Client Review Portal (Public with token, enriched with user session if logged in) */}
            <Route path="/demo" element={<Navigate to="/r/demo" replace />} />
            <Route path="/r/:token" element={<SharedReviewPage />} />
            <Route path="/r" element={<SharedReviewPage />} />
            <Route path="/r/*" element={<SharedReviewPage />} />

            {/* Protected Internal Review Studio */}
            <Route
              path="/review"
              element={
                <ProtectedRoute>
                  <ReviewPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/project/:projectId"
              element={
                <ProtectedRoute>
                  <ReviewPage />
                </ProtectedRoute>
              }
            />

            {/* 404 Not Found */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}
