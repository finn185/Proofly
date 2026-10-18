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
        {/* Trang chủ / Giới thiệu */}
        <Route path="/" element={<LandingPage />} />

        {/* Trang xác thực / Tài khoản */}
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/register" element={<AuthPage mode="register" />} />

        {/* Trang quản lý của người dùng / Dashboard */}
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/projects" element={<Navigate to="/dashboard" replace />} />

        {/* Trang Review Client (cho khách qua token hoặc truy cập trực tiếp) */}
        <Route path="/r/:token" element={<ReviewPage />} />
        <Route path="/review" element={<ReviewPage />} />
        <Route path="/project/:projectId" element={<ReviewPage />} />

        {/* 404 Trang không tồn tại */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
