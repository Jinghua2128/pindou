"use client";
import { useState } from "react";
import { useI18n } from "@/hooks/useI18n";

import {
  ChevronDown,
  Pencil,
  Grab,
  Eraser,
  Pipette,
  PaintBucket,
  Slash,
  Square,
  FlipHorizontal2,
  Scan,
  Hand,
  Trash2,
} from "lucide-react";
import { interactiveTools, useEditor } from "@/stores/editor";
import { animatePress } from "@/lib/motion";
import type { Tool } from "@/types/project";
const tools: {
  id: Tool;
  label: string;
  shortcut: string;
  icon: typeof Pencil;
}[] = [
  { id: "grab", label: "Grab bead", shortcut: "G", icon: Grab },
  { id: "pencil", label: "Pencil", shortcut: "B", icon: Pencil },
  { id: "eraser", label: "Eraser", shortcut: "E", icon: Eraser },
  { id: "fill", label: "Fill", shortcut: "F", icon: PaintBucket },
  { id: "eyedropper", label: "Eyedropper", shortcut: "I", icon: Pipette },
  { id: "line", label: "Line", shortcut: "L", icon: Slash },
  { id: "rectangle", label: "Rectangle", shortcut: "R", icon: Square },
  { id: "select", label: "Select", shortcut: "V", icon: Scan },
  { id: "hand", label: "Pan / orbit", shortcut: "H", icon: Hand },
];
export function Toolbar({ onClear }: { onClear: () => void }) {
  const { tr } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const physical = useEditor((s) => s.placement === "interactive");
  const tool = useEditor((s) => s.tool),
    setTool = useEditor((s) => s.setTool),
    mirror = useEditor((s) => s.mirror),
    fused = useEditor((s) => s.fused);
  return (
    <div
      className={`tool-rail ${expanded ? "tools-open" : ""}`}
      aria-label={tr("Drawing tools")}
    >
      <button
        className="tool-picker"
        aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}
      >
        <span>{tr("Drawing tools")}</span>
        <strong>{tr(tools.find((item) => item.id === tool)!.label)}</strong>
        <ChevronDown size={16} />
      </button>
      {tools
        .filter((t) => !physical || interactiveTools.has(t.id))
        .map(({ id, label, shortcut, icon: Icon }) => (
          <button
            key={id}
            className={`tool-button ${tool === id ? "selected" : ""}`}
            title={`${tr(label)} (${shortcut})`}
            aria-label={`${tr(label)} (${shortcut})`}
            aria-pressed={tool === id}
            disabled={fused && id !== "hand"}
            onClick={(e) => {
              setTool(id);
              setExpanded(false);
              animatePress(e.currentTarget);
            }}
          >
            <Icon size={21} />
            <span>{label === "Pan / orbit" ? tr("Move") : tr(label)}</span>
          </button>
        ))}
      <span className="tool-divider" />
      {!physical && (
        <button
          className={`tool-button ${mirror ? "selected" : ""}`}
          title={tr("Mirror (M)")}
          aria-label={tr("Mirror (M)")}
          aria-pressed={mirror}
          onClick={(e) => {
            useEditor.setState({ mirror: !mirror });
            animatePress(e.currentTarget);
          }}
        >
          <FlipHorizontal2 size={21} />
          <span>{tr("Mirror")}</span>
        </button>
      )}
      <button
        className="tool-button clear-tool"
        title={tr("Clear board")}
        aria-label={tr("Clear board")}
        onClick={onClear}
      >
        <Trash2 size={18} />
      </button>
    </div>
  );
}
