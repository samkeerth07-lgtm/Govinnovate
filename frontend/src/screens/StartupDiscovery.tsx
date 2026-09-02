import { useEffect, useState } from "react";
import { Screen } from "../App";
import BackButton from "../components/BackButton";
import { api, type MatchResponse, type StartupMatch } from "../lib/api";

const S = {
  page: { padding: "32px 32px", minHeight: "100%" } as React.CSSProperties,
  card: { background: "#fff", borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 4px rgba(0,0,0,0.05)" } as React.CSSProperties,
};

interface Props { onNavigate: (s: Screen) => void; challengeId: number | null; onSelectStartup: (startupId: string) => void; }

function scoreColor(score: number) {
  return score >= 80 ? "#10B981" : score >= 60 ? "#F59E0B" : "#9CA3AF";
}

export default function StartupDiscovery({ onNavigate, challengeId, onSelectStartup }: Props) {
  const [startups, setStartups] = useState<(StartupMatch & { match_level?: string; explanation?: string; score_breakdown?: Record<string, number>; strengths?: string[]; gaps?: string[] })[]>([]);
  const [matchData, setMatchData] = useState<MatchResponse | null>(null);
  const [challenge, setChallenge] = useState<{ title: string; location: string; status: string } | null>(null);
  const [minimumScore, setMinimumScore] = useState(0);
  const [fundingStage, setFundingStage] = useState("");
  const [technology, setTechnology] = useState("");
  const [industry, setIndustry] = useState("");
  const [pilotReady, setPilotReady] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const hasActiveFilters = minimumScore !== 0 || Boolean(fundingStage || technology || industry || pilotReady);

  function resetFilters() {
    setMinimumScore(0);
    setFundingStage("");
    setTechnology("");
    setIndustry("");
    setPilotReady("");
  }

  useEffect(() => {
    if (!challengeId) {
      setStartups([]);
      setMatchData(null);
      setChallenge(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    const params = new URLSearchParams({ minimum_score: String(minimumScore) });
    if (fundingStage) params.set("funding_stage", fundingStage);
    if (technology) params.set("technology", technology);
    if (industry) params.set("industry", industry);
    if (pilotReady) params.set("pilot_ready", pilotReady);
    Promise.all([
      api<MatchResponse>(`/api/challenges/${challengeId}/matches?${params}`),
      api<{ title: string; location: string; status: string }>(`/api/challenges/${challengeId}`),
    ]).then(([results, challengeDetails]) => {
      setMatchData(results);
      setChallenge(challengeDetails);
      setStartups([...results.recommended_startups, ...results.partial_matches].map((result) => ({ ...result.startup, ai_match_score: result.ai_match_score, match_level: result.match_level, explanation: result.explanation, score_breakdown: result.score_breakdown, strengths: result.strengths, gaps: result.gaps })));
    })
      .catch(() => setError("Unable to load matching startups."))
      .finally(() => setLoading(false));
  }, [challengeId, minimumScore, fundingStage, technology, industry, pilotReady]);

  const challengeIsLaunched = Boolean(challenge && ["PUBLISHED", "PILOT_ACTIVE"].includes(challenge.status));

  const graphStartups = startups.slice(0, 8).map((startup, index, visibleStartups) => {
    const angle = -Math.PI / 2 + (index / Math.max(visibleStartups.length, 1)) * Math.PI * 2;
    const radiusX = visibleStartups.length <= 4 ? 190 : 230;
    const radiusY = visibleStartups.length <= 4 ? 125 : 155;
    const score = Math.round(startup.ai_match_score);
    return { ...startup, x: 340 + Math.cos(angle) * radiusX, y: 220 + Math.sin(angle) * radiusY, color: scoreColor(score), score, name: startup.startup_name, stage: startup.funding_stage, location: startup.city };
  });

  return (
    <div className="startup-discovery-page" style={S.page}>
      <BackButton onNavigate={onNavigate} screen="challenges" />
      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 13, color: "#6B7280", marginBottom: 4 }}>Challenges → Startup Discovery</div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 700, color: "#111827", margin: 0 }}>Startup Discovery Network</h1>
            <p style={{ fontSize: 14, color: "#6B7280", margin: "4px 0 0" }}>AI-matched startups for: {challenge?.title || "the selected challenge"}{challenge?.location ? ` · ${challenge.location}` : ""}</p>
          </div>
        </div>
      </div>

      {!challengeId || !challengeIsLaunched ? (
        <div style={{ ...S.card, padding: "56px 32px", textAlign: "center", maxWidth: 720 }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#111827", marginBottom: 8 }}>{challenge?.status === "DRAFT" ? "Challenge is not launched" : "No challenge launched yet"}</div>
          <div style={{ fontSize: 14, color: "#6B7280", lineHeight: 1.6, marginBottom: 20 }}>{challenge?.status === "DRAFT" ? "Complete readiness checks and publish the challenge to see matched startups." : "Publish a challenge to see startups matched to your specific requirements."}</div>
          <button onClick={() => onNavigate(challenge?.status === "DRAFT" ? "challenge-output" : "create-challenge")} style={{ background: "#5B4DFF", color: "#fff", border: "none", borderRadius: 8, padding: "11px 20px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "'Inter', sans-serif" }}>{challenge?.status === "DRAFT" ? "Review Challenge" : "Create a Challenge"}</button>
        </div>
      ) : matchData?.status === "NO_MATCH" ? (
        <div style={{ ...S.card, padding: "40px 32px", maxWidth: 760 }}>
          <div style={{ fontSize: 18, fontWeight: 800, color: "#991B1B", marginBottom: 8 }}>NO SUITABLE STARTUP FOUND</div>
          <div style={{ fontSize: 14, color: "#6B7280", lineHeight: 1.6, marginBottom: 24 }}>{matchData.message}</div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 24 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", marginBottom: 8 }}>Problem Domain</div>
              <div style={{ fontSize: 14, color: "#111827" }}>{matchData.problem_domain.join(", ") || "Not identified"}</div>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", marginBottom: 8 }}>Startup Database Coverage</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: "#991B1B" }}>{matchData.database_coverage_percentage}%</div>
            </div>
          </div>
          <div style={{ fontSize: 11, fontWeight: 700, color: "#6B7280", textTransform: "uppercase", marginBottom: 8 }}>Required Capabilities</div>
          <ul style={{ margin: "0 0 24px", paddingLeft: 20, color: "#374151", fontSize: 14, lineHeight: 1.8 }}>
            {matchData.required_capabilities.map((capability) => <li key={capability}>{capability}</li>)}
          </ul>
          <div style={{ padding: 16, background: "#FFF7ED", border: "1px solid #FED7AA", borderRadius: 8, color: "#9A3412", fontSize: 13, lineHeight: 1.5 }}>
            <strong>NEXT ACTION</strong><br />Expand the startup database or search for additional qualified startups before proceeding with startup selection.
          </div>
        </div>
      ) : <div className="startup-discovery-layout" style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(260px, 280px)", gap: 20 }}>
        {/* Network graph */}
        <div style={{ ...S.card, padding: 24, position: "relative", overflow: "hidden" }}>
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: "#111827" }}>Startup Network Map</div>
          </div>

          {/* SVG Network */}
          <div className="startup-discovery-map" style={{ position: "relative", height: 400, background: "#F9FAFB", borderRadius: 10, overflow: "hidden" }}>
            {(loading || error || (!loading && !error && startups.length === 0)) && (
              <div style={{ position: "absolute", inset: 0, zIndex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: 24, textAlign: "center" }}>
                <div style={{ fontSize: 13, color: error ? "#B91C1C" : "#6B7280" }}>
                  {loading ? "Finding matching startups..." : error || <>
                    <strong>No suitable startups found</strong><br />
                    <span>No startups in the current database meet the selected match threshold of {minimumScore}%.</span><br />
                    <button type="button" onClick={() => setMinimumScore((currentScore) => Math.max(0, currentScore - 10))} disabled={minimumScore === 0} style={{ marginTop: 12, padding: "8px 12px", border: "1px solid #E5E7EB", borderRadius: 8, background: minimumScore === 0 ? "#F3F4F6" : "#fff", color: "#374151", fontSize: 12, fontWeight: 600, cursor: minimumScore === 0 ? "not-allowed" : "pointer" }}>Lower Match Threshold</button>
                  </>}
                </div>
              </div>
            )}
            <svg width="100%" height="100%" viewBox="0 0 680 440" style={{ position: "absolute", inset: 0 }}>
              {/* Grid pattern */}
              <defs>
                <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                  <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#E5E7EB" strokeWidth="0.5"/>
                </pattern>
              </defs>
              <rect width="100%" height="100%" fill="url(#grid)"/>

              {/* Central challenge node */}
              <circle cx="340" cy="220" r="42" fill="#EEF0FF" stroke="#5B4DFF" strokeWidth="2" strokeDasharray="4 2"/>
              <text x="340" y="216" textAnchor="middle" fontSize="10" fontWeight="700" fill="#5B4DFF" fontFamily="Inter">{(matchData?.problem_domain[0] || "Selected").slice(0, 16)}</text>
              <text x="340" y="230" textAnchor="middle" fontSize="10" fontWeight="700" fill="#5B4DFF" fontFamily="Inter">Challenge</text>

              {/* Lines from center to startups */}
              {graphStartups.map((s) => (
                <line key={s.name} x1={340} y1={220} x2={s.x} y2={s.y} stroke="#C7C0FF" strokeWidth="1.5"/>
              ))}

              {/* Startup nodes */}
              {graphStartups.map((s) => (
                <g
                  key={s.name}
                  role="button"
                  tabIndex={0}
                  style={{ cursor: "pointer" }}
                  onClick={() => { onSelectStartup(s.startup_id); onNavigate("startup-detail"); }}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelectStartup(s.startup_id); onNavigate("startup-detail"); } }}
                >
                  <circle cx={s.x} cy={s.y} r={s.score >= 80 ? 36 : s.score >= 60 ? 30 : 26} fill="white" stroke={s.color} strokeWidth="2.5"/>
                  <circle cx={s.x} cy={s.y} r={s.score >= 80 ? 28 : s.score >= 60 ? 22 : 18} fill={s.color} opacity="0.15"/>
                  <text x={s.x} y={s.y - 4} textAnchor="middle" fontSize="11" fontWeight="800" fill={s.color} fontFamily="Inter">{s.score}</text>
                  <text x={s.x} y={s.y + 8} textAnchor="middle" fontSize="9" fill={s.color} fontFamily="Inter">%</text>
                  <text x={s.x} y={s.y + 48} textAnchor="middle" fontSize="10" fontWeight="700" fill="#111827" fontFamily="Inter">{s.name.length > 18 ? `${s.name.slice(0, 18)}...` : s.name}</text>
                  <text x={s.x} y={s.y + 61} textAnchor="middle" fontSize="10" fill="#6B7280" fontFamily="Inter">{s.location}</text>
                  <title>{`${s.name} - ${s.score}% - ${s.location}`}</title>
                </g>
              ))}
            </svg>
          </div>

          {/* Legend */}
          <div style={{ display: "flex", gap: 20, marginTop: 16, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6B7280" }}>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#10B981" }}/> Score 85+
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6B7280" }}>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#5B4DFF" }}/> Score 80-84
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "#6B7280" }}>
              <div style={{ width: 12, height: 12, borderRadius: "50%", background: "#F59E0B" }}/> Score 60-79
            </div>
            <div style={{ marginLeft: "auto", fontSize: 12, color: "#6B7280" }}>
              Showing {graphStartups.length} of {startups.length} matched startups
            </div>
          </div>
        </div>

        {/* Filters */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Filters */}
          <div style={{ ...S.card, padding: 20 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: "#111827", marginBottom: 16 }}>Filters</div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: "#374151", display: "block", marginBottom: 6 }}>Minimum Match Score: {minimumScore}%</label>
              <input type="range" min={0} max={100} step={1} value={minimumScore} onChange={(event) => setMinimumScore(Math.max(0, Math.min(100, Number(event.target.value))))} style={{ width: "100%", accentColor: "#5B4DFF" }}/>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#9CA3AF" }}>
                <span>0%</span><span>{minimumScore}%+</span><span>100%</span>
              </div>
            </div>

            <select value={fundingStage} onChange={(event) => setFundingStage(event.target.value)} style={{ width: "100%", marginBottom: 8, padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 8, color: "#374151" }}>
              <option value="">All funding stages</option><option>Pre-Seed</option><option>Seed</option><option>Series A</option><option>Series B</option><option>Series C</option>
            </select>
            <input value={technology} onChange={(event) => setTechnology(event.target.value)} placeholder="Technology" style={{ width: "100%", marginBottom: 8, padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 8, color: "#374151" }}/>
            <input value={industry} onChange={(event) => setIndustry(event.target.value)} placeholder="Industry" style={{ width: "100%", marginBottom: 8, padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 8, color: "#374151" }}/>
            <select value={pilotReady} onChange={(event) => setPilotReady(event.target.value)} style={{ width: "100%", padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 8, color: "#374151" }}>
              <option value="">Any pilot readiness</option><option value="true">Pilot ready</option><option value="false">Not pilot ready</option>
            </select>
            {hasActiveFilters && <button type="button" onClick={resetFilters} style={{ width: "100%", marginTop: 12, padding: "8px 10px", border: "1px solid #E5E7EB", borderRadius: 8, background: "#F9FAFB", color: "#374151", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>Reset filters</button>}

            </div>

        </div>
      </div>}
    </div>
  );
}
