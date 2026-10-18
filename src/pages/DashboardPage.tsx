import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Globe, ExternalLink, MessageSquare, LogOut, Share2 } from "lucide-react";
import NewProjectModal from "@/components/NewProjectModal";

export default function DashboardPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [projects] = useState([
    {
      id: "proj_demo",
      name: "Studio Shoes",
      websiteUrl: "https://studio-shoes.com",
      status: "READY",
      openIssues: 3,
      updatedAt: "Vừa xong",
    },
  ]);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Dashboard Top Header */}
      <header className="border-b border-slate-800 bg-slate-900/50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg tracking-tight">
            <span className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white text-sm">P</span>
            <span>Proofly</span>
          </Link>
          <span className="text-xs bg-slate-800 text-slate-300 px-2.5 py-1 rounded-md font-medium">
            My Workspace
          </span>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors shadow-sm"
          >
            <Plus size={16} /> Dự án mới
          </button>
          <Link
            to="/login"
            className="text-slate-400 hover:text-slate-200 text-xs flex items-center gap-1.5 px-2 py-1 rounded transition-colors"
            title="Đăng xuất"
          >
            <LogOut size={14} />
          </Link>
        </div>
      </header>

      {/* Main Workspace Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Danh sách dự án</h1>
            <p className="text-sm text-slate-400 mt-1">
              Quản lý các trang web đang được đánh giá và thu thập phản hồi.
            </p>
          </div>
        </div>

        {/* Projects Grid Skeleton */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((proj) => (
            <div
              key={proj.id}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 hover:border-slate-700 transition-all flex flex-col justify-between group shadow-sm"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span className="p-2 rounded-lg bg-indigo-950/60 text-indigo-400 border border-indigo-900">
                      <Globe size={18} />
                    </span>
                    <div>
                      <h3 className="font-semibold text-slate-100 group-hover:text-indigo-400 transition-colors">
                        {proj.name}
                      </h3>
                      <p className="text-xs text-slate-400 truncate max-w-[200px]">
                        {proj.websiteUrl}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800">
                    {proj.status}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-400 my-4 py-3 border-y border-slate-800/80">
                  <span className="flex items-center gap-1.5">
                    <MessageSquare size={13} className="text-slate-500" />
                    {proj.openIssues} góp ý
                  </span>
                  <span>Cập nhật: {proj.updatedAt}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Link
                  to={`/r/${proj.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-300 font-medium text-xs py-2 px-3 rounded-lg border border-indigo-800/50 transition-colors"
                >
                  <ExternalLink size={13} /> Vào Review
                </Link>
                <button
                  type="button"
                  className="inline-flex items-center justify-center p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors text-xs"
                  title="Copy link chia sẻ"
                  onClick={() => alert(`Đã sao chép link review: ${window.location.origin}/r/${proj.id}`)}
                >
                  <Share2 size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </main>

      {/* New Project Modal integration */}
      <NewProjectModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreateProject={(newProj) => {
          setIsModalOpen(false);
          window.location.href = `/r/${encodeURIComponent(newProj.name)}`;
        }}
      />
    </div>
  );
}
