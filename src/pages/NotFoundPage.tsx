import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center">
      <div className="w-16 h-16 rounded-2xl bg-indigo-950 border border-indigo-800 flex items-center justify-center text-indigo-400 font-extrabold text-2xl mb-6">
        404
      </div>
      <h1 className="text-3xl font-bold mb-3">Không tìm thấy trang</h1>
      <p className="text-slate-400 text-sm max-w-md mb-8">
        Đường dẫn bạn truy cập không tồn tại hoặc đã bị thay đổi.
      </p>
      <Link
        to="/"
        className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors"
      >
        <ArrowLeft size={16} /> Về trang chủ
      </Link>
    </div>
  );
}
