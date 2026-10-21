import { memo } from "react";
import ToolPalette from "@/review/ToolPalette";
import { VersionControl } from "@/review/HeaderControls";
import { GitCompareArrows } from "lucide-react";
import type { CompareSelection, MarkupToolId, ReviewVersion, ToolId } from "@/review/types";

const ReviewFooter = memo(function ReviewFooter(props: {
  activeTool: ToolId | null;
  activeMarkup: MarkupToolId;
  activeColor?: string;
  onSelectTool: (tool: ToolId) => void;
  onSelectMarkup: (tool: MarkupToolId) => void;
  onSelectColor?: (color: string) => void;
  disabled?: boolean;
  versions: ReviewVersion[];
  selectedVersionId: string;
  onSelectVersion: (id: string) => void;
  onCompareSelect: (selection: CompareSelection | null) => void;
  compareSelection: CompareSelection | null;
  onOpenShortcuts?: () => void;
}) {
  const otherVersion = props.versions.find(version => version.id !== props.selectedVersionId);
  const leftDefault = props.versions.length > 1 ? (otherVersion?.id || props.versions[0]?.id || "before") : "before";

  const handleToggleCompare = () => {
    if (props.compareSelection) {
      props.onCompareSelect(null);
    } else {
      props.onCompareSelect({
        kind: "versions",
        left: leftDefault,
        right: props.selectedVersionId,
      });
    }
  };

  return (
    <footer className="editing-footer" aria-label="Review control bar">
      <div className="footer-context">
        <VersionControl
          compact
          versions={props.versions}
          selectedVersionId={props.selectedVersionId}
          onSelectVersion={props.onSelectVersion}
        />
        <span className="footer-divider" />
        <button
          type="button"
          className="footer-compare"
          aria-label="Compare versions"
          aria-pressed={!!props.compareSelection}
          data-active={!!props.compareSelection}
          onClick={(e) => {
            handleToggleCompare();
            e.currentTarget.blur();
          }}
        >
          <GitCompareArrows size={16} />
          <span>Compare</span>
        </button>
      </div>
      <div className="footer-tools">
        <ToolPalette {...props} />
      </div>
    </footer>
  );
});

export default ReviewFooter;
