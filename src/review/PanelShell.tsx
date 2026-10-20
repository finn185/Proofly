import type { ReactNode } from "react";
import { ArrowLeft, X } from "lucide-react";

interface PanelShellProps {
  className?: string;
  title: string;
  description?: string;
  count?: number;
  onClose?: () => void;
  onBack?: () => void;
  children: ReactNode;
}

export default function PanelShell({ className, title, count, onClose, onBack, children }: PanelShellProps) {
  return (
    <section className={`review-panel ${className ?? ""}`} aria-label={title}>
      <header className="feedback-header border-b border-zinc-100 pb-2.5">
        {onBack && (
          <button type="button" className="panel-icon-button" onClick={onBack} aria-label="Back to list">
            <ArrowLeft className="size-4" />
          </button>
        )}
        <h2>{title}</h2>
        {count !== undefined && <span className="panel-count">{count}</span>}
        {onClose && (
          <button
            type="button"
            className="panel-icon-button ml-auto"
            onClick={onClose}
            aria-label="Close panel"
            title="Close panel"
          >
            <X size={16} />
          </button>
        )}
      </header>
      {children}
    </section>
  );
}

export function PanelEmpty({ children }: { children: ReactNode }) {
  return <div className="px-6 py-12 text-center text-xs leading-6 text-zinc-500">{children}</div>;
}
