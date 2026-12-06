import { TOOLS, type Tool } from "./tools";

// The row of drawing tools above the slide. The chosen one is highlighted
export default function Toolbar({
  tool,
  onChange,
}: {
  tool: Tool;
  onChange: (tool: Tool) => void;
}) {
  return (
    <div className="toolbar" role="toolbar" aria-label="Drawing tools">
      {TOOLS.map(({ id, label, hint }) => (
        <button
          key={id}
          type="button"
          aria-pressed={tool === id}
          title={hint}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
