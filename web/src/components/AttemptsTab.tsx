import type { DiffLine } from "../diff";
import type { SubmissionSummary } from "../types";

function ago(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}

export default function AttemptsTab({
  history,
  loading,
  selectedId,
  onSelect,
  selected,
  diff,
  onUse,
}: {
  history: SubmissionSummary[] | null;
  loading: boolean;
  selectedId: number | null;
  onSelect: (id: number | null) => void;
  selected: SubmissionSummary | null;
  diff: DiffLine[] | null;
  onUse: (code: string) => void;
}) {
  if (loading || history === null) return <div className="muted small">loading…</div>;
  if (history.length === 0)
    return <div className="muted small">no submissions yet — submit once and it shows up here.</div>;
  const changed = diff?.filter((l) => l.kind !== "same") ?? [];
  return (
    <div className="pw-attempts">
      {history.map((s) => (
        <button
          key={s.id}
          className={`history-row ${selectedId === s.id ? "active" : ""}`}
          onClick={() => onSelect(selectedId === s.id ? null : s.id)}
        >
          <span className={`verdict-chip verdict-${s.verdict}`}>{s.verdict}</span>
          <span className="history-meta">
            {s.language} · {s.publicPassed}/{s.publicTotal} visible
            {s.privateTotal > 0 && ` · ${s.privatePassed}/${s.privateTotal} hidden`}
          </span>
          <span className="muted small">{ago(s.createdAt)}</span>
        </button>
      ))}
      {selected && (
        <div className="history-detail">
          <div className="history-detail-head">
            <span className="muted small">
              diff vs the attempt before it{changed.length === 0 && " — identical code"}
            </span>
            <button className="ghost small-ghost" onClick={() => onUse(selected.code)}>
              use this code
            </button>
          </div>
          {changed.length > 0 ? (
            <pre className="history-diff">
              {changed.map((l, i) => (
                <div key={i} className={`diff-${l.kind}`}>
                  {l.kind === "add" ? "+" : "−"} {l.text}
                </div>
              ))}
            </pre>
          ) : (
            <pre className="history-code">{selected.code}</pre>
          )}
        </div>
      )}
    </div>
  );
}
