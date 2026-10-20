import { ActivityPage } from "@/workspace/ActivityFeed";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";
import AuthPage from "@/pages/AuthPage";
import {
  WorkspaceDashboard,
  ExecutiveDashboard,
  ProjectPage,
} from "@/workspace/WorkspacePages";
import SharedReviewPage from "@/pages/SharedReviewPage";
import ReviewPage from "@/pages/ReviewPage";
import NotFoundPage from "@/pages/NotFoundPage";
import { AuthProvider } from "@/lib/AuthContext";
import { ProtectedRoute, PublicOnlyRoute } from "@/lib/RouteGuards";
import "@/workspace/workspace-reference.css";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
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
      </AuthProvider>
    </BrowserRouter>
  );
}
