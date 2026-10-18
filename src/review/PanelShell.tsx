import type { ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";

interface PanelShellProps {
  className?: string;
  title: string;
  description: string;
  count?: number;
  onClose?: () => void;
  onBack?: () => void;
  children: ReactNode;
}

export default function PanelShell({ className, title, description, count, onClose, onBack, children }: PanelShellProps) {
  return (
    <section className={`review-panel ${className ?? ""}`} aria-label={title}>
      <header className="review-panel-header">
        {onBack && <button type="button" className="panel-icon-button" onClick={onBack} aria-label="Quay lại danh sách"><ArrowLeft className="size-4" /></button>}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="truncate text-sm font-semibold text-zinc-900">{title}</h2>
            {count !== undefined && <span className="panel-count">{count}</span>}
          </div>
          <p className="mt-1 truncate text-[11px] text-zinc-500">{description}</p>
        </div>
        {onClose && <button type="button" className="panel-icon-button" onClick={onClose} aria-label="Đóng panel" title="Đóng panel"><X className="size-4" /></button>}
      </header>
      {children}
    </section>
  );
}

export function PanelEmpty({ children }: { children: ReactNode }) {
  return <div className="px-6 py-12 text-center text-xs leading-6 text-zinc-500">{children}</div>;
}
