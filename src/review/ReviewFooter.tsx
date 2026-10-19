import ToolPalette from "@/review/ToolPalette";
import { useRef } from "react";
import { VersionControl } from "@/review/HeaderControls";
import { GitCompareArrows } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/menu";
import type { CompareSelection, MarkupToolId, ReviewVersion, ToolId } from "@/review/types";

export default function ReviewFooter(props: {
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
  onCompareSelect: (selection: CompareSelection) => void;
  compareSelection: CompareSelection | null;
  onOpenShortcuts?: () => void;
}) {
  const openingCompare = useRef(false);
  const openCompare = (selection: CompareSelection) => {
    openingCompare.current = true;
    props.onCompareSelect(selection);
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
        <DropdownMenu>
          <DropdownMenuTrigger
            className="footer-compare"
            aria-label="Compare versions"
            data-active={!!props.compareSelection}
          >
            <GitCompareArrows size={16} />
            <span>Compare</span>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="top"
            sideOffset={14}
            onCloseAutoFocus={(event) => {
              if (openingCompare.current) {
                event.preventDefault();
                openingCompare.current = false;
              }
            }}
          >
            <DropdownMenuItem disabled={props.versions.length < 2} onSelect={() => openCompare({ kind: "versions", left: props.selectedVersionId, right: props.versions.find(version => version.id !== props.selectedVersionId)?.id || "" })}>
              Feedback by Version
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => openCompare({ kind: "proposal", left: "Before", right: "After" })}>
              Before / After · Proposals
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="footer-tools">
        <ToolPalette {...props} />
      </div>
    </footer>
  );
}
