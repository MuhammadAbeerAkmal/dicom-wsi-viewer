import { TOOLS, type Tool } from "./tools";

// The row of drawing tools above the slide, and below it a line that says
// how to use the chosen tool
export default function Toolbar({
  tool,
  onChange,
}: {
  tool: Tool;
  onChange: (tool: Tool) => void;
}) {
  const chosen = TOOLS.find(({ id }) => id === tool);
  return (
    <div className="toolbar-area">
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
      <p className="tool-hint">{chosen?.hint}</p>
    </div>
  );
}
