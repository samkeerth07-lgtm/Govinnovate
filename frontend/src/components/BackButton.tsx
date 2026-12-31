import { Screen } from "../App";

interface Props { onNavigate: (screen: Screen) => void; screen: Screen; }

export default function BackButton({ onNavigate, screen }: Props) {
  return (
    <button
      type="button"
      onClick={() => onNavigate(screen)}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 0",
        marginBottom: 14,
        border: "none",
        background: "transparent",
        color: "#52524E",
        fontSize: 12.5,
        fontWeight: 500,
        cursor: "pointer",
      }}
    >
      <span aria-hidden="true" style={{ fontSize: 14, lineHeight: 1 }}>←</span>
      Back
    </button>
  );
}
