import { useEffect, useMemo, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api } from "../lib/api";

const S = {
  page: { padding: "32px", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
  button: (background: string, color: string) => ({ background, color, border: "none", borderRadius: 8, padding: "10px 16px", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif" } as React.CSSProperties),
};

type Challenge = { id: number; title: string; department: string; location: string; status: string; budget: number; pilot_duration: number; created_at?: string; pilot_count?: number };

interface Props { onNavigate: (screen: Screen) => void; onSelectChallenge: (challengeId: number) => void; }

const filters = [
  { label: "All", value: "ALL" },
  { label: "Draft", value: "DRAFT" },
  { label: "Published", value: "PUBLISHED" },
  { label: "Pilot Active", value: "PILOT_ACTIVE" },
  { label: "Completed", value: "COMPLETED" },
];

function formatStatus(status: string) {
  return status.replaceAll("_", " ");
}

function formatBudget(budget: number) {
  return `INR ${(budget / 100000).toLocaleString("en-IN")}L`;
}

function formatDuration(days: number) {
  const months = days / 30;
  return `${Number.isInteger(months) ? months : months.toFixed(1)} Months`;
}

function canDiscover(status: string) {
  return ["READY", "PUBLISHED", "PILOT_ACTIVE"].includes(status);
}

export default function Challenges({ onNavigate, onSelectChallenge }: Props) {
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  function loadChallenges() {
    setLoading(true);
    setError("");
    api<Challenge[]>("/api/challenges")
      .then(setChallenges)
      .catch(() => setError("Unable to load challenges."))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadChallenges(); }, []);

  const filteredChallenges = useMemo(() => {
    const query = search.trim().toLowerCase();
    return challenges.filter((challenge) => {
      const matchesStatus = statusFilter === "ALL" || challenge.status === statusFilter;
      const searchable = `${challenge.title} ${challenge.department} ${challenge.location}`.toLowerCase();
      return matchesStatus && (!query || searchable.includes(query));
    });
  }, [challenges, search, statusFilter]);

  function openDetails(challengeId: number) {
    onSelectChallenge(challengeId);
    onNavigate("challenge-output");
  }

  function discoverStartups(challengeId: number) {
    onSelectChallenge(challengeId);
    onNavigate("startup-discovery");
  }

  async function deleteDraft(challengeId: number) {
    if (!window.confirm("Delete this challenge?")) return;
    setDeletingId(challengeId);
    setError("");
    try {
      await api(`/api/challenges/${challengeId}`, { method: "DELETE" });
      setChallenges((currentChallenges) => currentChallenges.filter((challenge) => challenge.id !== challengeId));
    } catch {
      setError("Challenge could not be deleted.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div style={S.page}>
      <BackButton onNavigate={onNavigate} screen="dashboard" />
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 20, marginBottom: 28, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Challenges</div>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: "#111827", margin: 0 }}>Challenges</h1>
          <p style={{ fontSize: 14, color: "#6B7280", margin: "6px 0 0" }}>Manage government challenges and discover suitable startups.</p>
        </div>
        <button onClick={() => onNavigate("create-challenge")} style={{ ...S.button("#5B4DFF", "#fff"), display: "flex", alignItems: "center", gap: 8 }}>
          <span aria-hidden="true">+</span> Create New Challenge
        </button>
      </div>

      <div style={{ ...S.card, padding: 16, marginBottom: 20, display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", flex: 1 }}>
          {filters.map((filter) => (
            <button key={filter.value} onClick={() => setStatusFilter(filter.value)} style={{ padding: "8px 12px", borderRadius: 7, border: statusFilter === filter.value ? "1px solid #5B4DFF" : "1px solid #E5E7EB", background: statusFilter === filter.value ? "#EEF0FF" : "#fff", color: statusFilter === filter.value ? "#5B4DFF" : "#6B7280", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>
              {filter.label}
            </button>
          ))}
        </div>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search challenges..." aria-label="Search challenges" style={{ width: "min(100%, 280px)", padding: "9px 12px", border: "1px solid #E5E7EB", borderRadius: 8, fontSize: 13, outline: "none" }} />
      </div>

      {loading && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 16 }}>
        {[1, 2, 3].map((item) => <div key={item} style={{ ...S.card, height: 190, background: "linear-gradient(90deg, #fff 25%, #F3F4F6 50%, #fff 75%)", backgroundSize: "200% 100%", animation: "challenge-loading 1.4s infinite" }} />)}
      </div>}

      {!loading && error && <div style={{ ...S.card, padding: 32, textAlign: "center" }}>
        <div style={{ color: "#B91C1C", fontSize: 14, marginBottom: 16 }}>{error}</div>
        <button onClick={loadChallenges} style={S.button("#5B4DFF", "#fff")}>Retry</button>
      </div>}

      {!loading && !error && filteredChallenges.length === 0 && <div style={{ ...S.card, padding: 48, textAlign: "center" }}>
        <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 6 }}>No challenges found</div>
        <div style={{ fontSize: 13, color: "#6B7280" }}>Try changing your search or filters.</div>
      </div>}

      {!loading && !error && filteredChallenges.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
        {filteredChallenges.map((challenge) => (
          <article key={challenge.id} style={{ ...S.card, padding: 20, display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
              <h2 style={{ fontSize: 16, lineHeight: 1.35, color: "#111827", margin: 0 }}>{challenge.title}</h2>
              <span style={{ flexShrink: 0, fontSize: 10, background: "#EEF0FF", color: "#5B4DFF", padding: "5px 8px", borderRadius: 99, fontWeight: 800 }}>{formatStatus(challenge.status)}</span>
            </div>
            <div style={{ fontSize: 13, color: "#6B7280", lineHeight: 1.7 }}>
              <div><strong style={{ color: "#374151" }}>Department:</strong> {challenge.department}</div>
              <div><strong style={{ color: "#374151" }}>Location:</strong> {challenge.location}</div>
              <div><strong style={{ color: "#374151" }}>Pilots:</strong> {challenge.pilot_count ?? 0}</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: "auto" }}>
              <div style={{ padding: 10, background: "#F9FAFB", borderRadius: 8 }}><div style={{ fontSize: 11, color: "#6B7280" }}>Budget</div><div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{formatBudget(challenge.budget)}</div></div>
              <div style={{ padding: 10, background: "#F9FAFB", borderRadius: 8 }}><div style={{ fontSize: 11, color: "#6B7280" }}>Pilot Duration</div><div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>{formatDuration(challenge.pilot_duration)}</div></div>
            </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={() => openDetails(challenge.id)} style={S.button("#F3F4F6", "#374151")}>View Details</button>
              {canDiscover(challenge.status) && <button onClick={() => discoverStartups(challenge.id)} style={S.button("#5B4DFF", "#fff")}>Discover Startups</button>}
              {(challenge.status === "DRAFT" || (challenge.status === "PUBLISHED" && challenge.pilot_duration <= 7)) && <button onClick={() => deleteDraft(challenge.id)} disabled={deletingId === challenge.id} style={S.button("#FFF1F2", "#B91C1C")}>{deletingId === challenge.id ? "Deleting..." : challenge.status === "DRAFT" ? "Delete Draft" : "Remove Short Challenge"}</button>}
            </div>
          </article>
        ))}
      </div>}
    </div>
  );
}
