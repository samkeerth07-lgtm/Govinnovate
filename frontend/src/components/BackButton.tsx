import { Screen } from "../App";

interface Props { onNavigate: (screen: Screen) => void; screen: Screen; }

export default function BackButton({ onNavigate, screen }: Props) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(screen)}
      style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: 0, marginBottom: 14, border: "none", background: "transparent", color: "#6B7280", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}
    >
      <span aria-hidden="true" style={{ fontSize: 16, lineHeight: 1 }}>←</span>
      Back
    </button>
  );
}
