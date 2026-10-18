import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2 } from "lucide-react";

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header / Nav Placeholder */}
      <header className="border-b border-slate-800 px-6 py-4 flex items-center justify-between max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-2 font-bold text-xl tracking-tight">
          <span className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center text-white">P</span>
          <span>Proofly</span>
        </div>
        <nav className="flex items-center gap-4">
          <Link
            to="/login"
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
          >
            Đăng nhập
          </Link>
          <Link
            to="/register"
            className="text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-4 py-2 rounded-lg transition-colors"
          >
            Bắt đầu miễn phí
          </Link>
        </nav>
      </header>

      {/* Hero Section Placeholder */}
      <main className="flex-1 flex flex-col items-center justify-center text-center px-4 py-16 max-w-4xl mx-auto">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-950/80 border border-indigo-800 text-xs font-semibold text-indigo-300 mb-6">
          <CheckCircle2 size={14} />
          <span>Proofly v4.0 — Live Website Review</span>
        </div>
        <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight mb-6 text-white">
          Review visually. Fix confidently. Approve faster.
        </h1>
        <p className="text-lg text-slate-400 max-w-2xl mb-8">
          Không cần cài đặt script, không cần xác minh DNS. Nhập URL website, chia sẻ link và nhận phản hồi trực tiếp trên giao diện thực tế.
        </p>

        {/* Quick Route Navigators for development */}
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold px-6 py-3 rounded-xl transition-all shadow-lg shadow-indigo-600/20"
          >
            Vào Dashboard <ArrowRight size={18} />
          </Link>
          <Link
            to="/r/demo"
            className="inline-flex items-center gap-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold px-6 py-3 rounded-xl border border-slate-700 transition-all"
          >
            Trang Review Client mẫu
          </Link>
        </div>
      </main>

      <footer className="border-t border-slate-800 py-6 text-center text-xs text-slate-500">
        Proofly &copy; {new Date().getFullYear()} — Thiết kế và đánh giá trực tiếp trên website
      </footer>
    </div>
  );
}
