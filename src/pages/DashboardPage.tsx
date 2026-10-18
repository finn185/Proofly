import { useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Globe, ExternalLink, MessageSquare, LogOut, Share2 } from "lucide-react";
import NewProjectModal from "@/components/NewProjectModal";
import ProoflyLogo from "@/components/ProoflyLogo";

export default function DashboardPage() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [projects] = useState([
    {
      id: "proj_demo",
      name: "Studio Shoes",
      websiteUrl: "https://studio-shoes.com",
      status: "READY",
      openIssues: 3,
      updatedAt: "Just now",
    },
  ]);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-slate-800 flex flex-col font-sans selection:bg-[#EAF4FF] selection:text-[#0055F4]">
      {/* Dashboard Top Header */}
      <header className="border-b border-slate-100 bg-[#FFFFFF] sticky top-0 z-40 px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <Link to="/" className="flex items-center gap-2">
            <ProoflyLogo size="sm" variant="full" />
          </Link>
          <span className="text-xs bg-[#EAF4FF] text-[#0055F4] px-3 py-1 rounded-full font-semibold border border-[#087BFF]/15">
            My Workspace
          </span>
        </div>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 bg-[#087BFF] hover:bg-[#0055F4] text-white text-xs sm:text-sm font-semibold px-4 py-2.5 rounded-xl transition-all shadow-md shadow-[#087BFF]/25 hover:shadow-lg hover:shadow-[#087BFF]/35 active:scale-[0.98] cursor-pointer"
          >
            <Plus size={16} /> New Project
          </button>
          <Link
            to="/login"
            className="text-slate-400 hover:text-rose-600 text-xs flex items-center gap-1.5 p-2 rounded-lg hover:bg-slate-50 transition-colors"
            title="Log out"
          >
            <LogOut size={16} />
          </Link>
        </div>
      </header>

      {/* Main Workspace Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Projects</h1>
            <p className="text-sm text-slate-500 mt-1">
              Manage websites currently in visual review and collect live client feedback.
            </p>
          </div>
        </div>

        {/* Projects Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {projects.map((proj) => (
            <div
              key={proj.id}
              className="bg-white border border-slate-200/90 rounded-2xl p-5 hover:border-[#087BFF]/50 transition-all flex flex-col justify-between group shadow-sm hover:shadow-md"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="p-2.5 rounded-xl bg-[#EAF4FF] text-[#087BFF] border border-[#087BFF]/20 flex-shrink-0">
                      <Globe size={18} />
                    </span>
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 group-hover:text-[#087BFF] transition-colors truncate">
                        {proj.name}
                      </h3>
                      <p className="text-xs text-slate-400 truncate max-w-[180px]">
                        {proj.websiteUrl}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    {proj.status}
                  </span>
                </div>

                <div className="flex items-center gap-4 text-xs text-slate-500 my-4 py-3 border-y border-slate-100">
                  <span className="flex items-center gap-1.5 font-medium">
                    <MessageSquare size={13} className="text-[#087BFF]" />
                    {proj.openIssues} comments
                  </span>
                  <span>Updated: {proj.updatedAt}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Link
                  to={`/r/${proj.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#EAF4FF] hover:bg-[#087BFF] text-[#0055F4] hover:text-white font-semibold text-xs py-2.5 px-3 rounded-xl border border-[#087BFF]/25 hover:border-[#087BFF] transition-all shadow-xs"
                >
                  <ExternalLink size={13} /> Open Review
                </Link>
                <button
                  type="button"
                  className="inline-flex items-center justify-center p-2.5 rounded-xl bg-slate-50 hover:bg-[#EAF4FF] text-slate-500 hover:text-[#087BFF] border border-slate-200 hover:border-[#087BFF]/30 transition-all text-xs cursor-pointer"
                  title="Copy share link"
                  onClick={() => alert(`Review link copied: ${window.location.origin}/r/${proj.id}`)}
                >
                  <Share2 size={14} />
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
