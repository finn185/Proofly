import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LandingPage from "@/pages/LandingPage";
import AuthPage from "@/pages/AuthPage";
import DashboardPage from "@/pages/DashboardPage";
import ReviewPage from "@/pages/ReviewPage";
import NotFoundPage from "@/pages/NotFoundPage";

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
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<Navigate to="/dashboard" replace />} />

        {/* Client Review Portal */}
        <Route path="/r/:token" element={<ReviewPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/project/:projectId" element={<ReviewPage />} />

        {/* 404 Not Found */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
