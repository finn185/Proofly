import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function AuthPage({ mode = "login" }: { mode?: "login" | "register" }) {
  const [searchParams] = useSearchParams();
  const isRegister = mode === "register" || searchParams.get("mode") === "register";

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 mb-6 transition-colors"
        >
          <ArrowLeft size={14} /> Quay lại trang chủ
        </Link>

        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-xl">
          <div className="flex items-center gap-2 mb-6">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-sm">P</span>
            <span className="font-bold text-lg">Proofly</span>
          </div>

          <h1 className="text-2xl font-bold mb-2">
            {isRegister ? "Tạo tài khoản Proofly" : "Đăng nhập vào Proofly"}
          </h1>
          <p className="text-sm text-slate-400 mb-6">
            {isRegister
              ? "Bắt đầu review và thu thập feedback website cùng team."
              : "Chào mừng bạn quay trở lại. Đăng nhập để tiếp tục."}
          </p>

          {/* Placeholder for Google OAuth */}
          <div className="space-y-4">
            <button
              type="button"
              className="w-full py-2.5 px-4 bg-white text-slate-900 hover:bg-slate-100 font-semibold rounded-xl flex items-center justify-center gap-3 transition-colors shadow-sm"
              onClick={() => alert("Google Auth placeholder - sẽ tích hợp ở bước tiếp theo")}
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24">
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
              Tiếp tục với Google
            </button>

            <div className="relative flex py-2 items-center">
              <div className="flex-grow border-t border-slate-800"></div>
              <span className="flex-shrink mx-3 text-xs text-slate-500 uppercase tracking-wider">hoặc</span>
              <div className="flex-grow border-t border-slate-800"></div>
            </div>

            {/* Email form skeleton */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  placeholder="name@company.com"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Mật khẩu</label>
                <input
                  type="password"
                  placeholder="••••••••"
                  className="w-full px-3 py-2 bg-slate-950 border border-slate-800 rounded-lg text-sm text-slate-200 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <Link
                to="/dashboard"
                className="w-full py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold rounded-xl flex items-center justify-center transition-colors text-sm"
              >
                {isRegister ? "Đăng ký" : "Đăng nhập"}
              </Link>
            </div>
          </div>

          <div className="mt-6 text-center text-xs text-slate-400">
            {isRegister ? (
              <p>
                Đã có tài khoản?{" "}
                <Link to="/login" className="text-indigo-400 hover:underline">
                  Đăng nhập
                </Link>
              </p>
            ) : (
              <p>
                Chưa có tài khoản?{" "}
                <Link to="/register" className="text-indigo-400 hover:underline">
                  Đăng ký miễn phí
                </Link>
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
