import { ActivityPage } from "@/workspace/ActivityFeed";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";
import AuthPage from "@/pages/AuthPage";
import {
  WorkspaceDashboard,
  ExecutiveDashboard,
  ProjectPage,
  SharedReviewPage,
} from "@/workspace/WorkspacePages";
import ReviewPage from "@/pages/ReviewPage";
import NotFoundPage from "@/pages/NotFoundPage";
import "@/workspace/workspace-reference.css";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* Landing Page */}
        <Route path="/" element={<LandingPage />} />

        {/* Authentication */}
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />

        {/* User Dashboard */}
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/dashboard" element={<ExecutiveDashboard />} />
        <Route path="/projects" element={<WorkspaceDashboard />} />
        <Route
          path="/projects/new"
          element={<WorkspaceDashboard newProject />}
        />
        <Route path="/projects/:id/created" element={<ProjectPage created />} />
        <Route
          path="/projects/:id/settings"
          element={<ProjectPage settings />}
        />
        <Route path="/projects/:id" element={<ProjectPage />} />

        {/* Client Review Portal */}
        <Route path="/r/:token" element={<SharedReviewPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/project/:projectId" element={<ReviewPage />} />

        {/* 404 Not Found */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
