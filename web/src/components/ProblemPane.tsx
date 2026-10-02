import type { ReactNode } from "react";
import { PiEye, PiEyeSlash, PiLightbulb, PiLock } from "react-icons/pi";
import type { CodeBlock, Lang } from "../types";
import Markdown from "./Markdown";

export type PaneTab = "problem" | "lesson" | "hints" | "solution" | "attempts";

export interface PaneTabDef {
  id: PaneTab;
  label: string;
  /** small count/dot shown next to the label */
  badge?: string;
  /** Interview mode: the tab is shown but closed. */
  locked?: boolean;
}

/** Tab shell for the left pane: Problem · Lesson · Hints · Solution · Attempts. */
export function PaneTabs({
  tabs,
  tab,
  onTab,
}: {
  tabs: PaneTabDef[];
  tab: PaneTab;
  onTab: (t: PaneTab) => void;
}) {
  return (
    <div className="pw-tabs" role="tablist">
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={tab === t.id}
          className={`pw-tab ${tab === t.id ? "on" : ""}`}
          onClick={() => onTab(t.id)}
        >
          {t.label}
          {t.locked ? <PiLock size={11} className="pw-tab-lock" /> : t.badge && <span className="pw-tab-badge">{t.badge}</span>}
        </button>
      ))}
    </div>
  );
}

/** Best-effort parameter names from a signature, so examples can read
 *  `nums = [2, 7]` instead of an anonymous args array. */
export function paramNames(sig: string | undefined, n: number): string[] {
  const fallback = Array.from({ length: n }, (_, i) => `arg${i + 1}`);
  if (!sig) return fallback;
  const open = sig.indexOf("(");
  const close = sig.lastIndexOf(")");
  if (open < 0 || close < open) return fallback;
  const params: string[] = [];
  let depth = 0;
  let cur = "";
  for (const ch of sig.slice(open + 1, close)) {
    if (ch === "<" || ch === "[" || ch === "(") depth++;
    if (ch === ">" || ch === "]" || ch === ")") depth--;
    if (ch === "," && depth === 0) {
      params.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) params.push(cur);
  const names = params.map((p) => {
    // python/ts: `name: type` or `name=default`; java/cpp: `type name`
    const head = p.split("=")[0].trim();
    // `name: type` (python/ts) but never the `::` of std::vector<int> nums
    const colon = head.replace(/::/g, "\u0000").split(":")[0].replace(/\u0000/g, "::").trim();
    const last = colon.split(/\s+/).pop() ?? "";
    return last.replace(/[&*]/g, "");
  });
  return names.length === n && names.every(Boolean) ? names : fallback;
}

export const fmt = (v: unknown) => (typeof v === "string" ? JSON.stringify(v) : JSON.stringify(v));

export interface ProblemMeta {
  title: string;
  difficulty: string;
  tags: string[];
  index: number;
  count: number;
  solved: boolean;
}

export function ProblemTab({
  block,
  lang,
  onGoLesson,
  hasLesson,
  meta,
}: {
  block: CodeBlock;
  lang: Lang;
  onGoLesson: () => void;
  hasLesson: boolean;
  meta: ProblemMeta;
}) {
  const sig = block.signature[lang];
  return (
    <div className="pw-problem">
      <header className="pw-problem-head">
        <div className="pw-problem-meta">
          <span className="pw-problem-n">{String(meta.index).padStart(2, "0")}</span>
          <span className={`pw-diff diff-${meta.difficulty}`}>{meta.difficulty}</span>
          {meta.solved && <span className="pw-problem-solved">solved</span>}
        </div>
        <h2 className="pw-problem-title">{meta.title}</h2>
        {meta.tags.length > 0 && (
          <div className="pw-problem-tags">
            {meta.tags.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        )}
      </header>
      <div className="pw-statement">
        <Markdown>{block.task}</Markdown>
      </div>
      {sig && (
        <div className="pw-sig">
          <span className="pw-eyebrow">signature</span>
          <code>{sig}</code>
        </div>
      )}
      {block.publicTests.length > 0 && (
        <div className="pw-examples">
          <span className="pw-eyebrow">examples</span>
          {block.publicTests.slice(0, 3).map((t, i) => {
            const names = paramNames(sig, t.args.length);
            return (
              <div key={i} className="pw-example">
                <div className="pw-example-name">{t.name}</div>
                <div className="pw-kv">
                  <span>input</span>
                  <code>
                    {t.args.map((a, j) => (
                      <span key={j} className="pw-arg">
                        <i>{names[j]}</i> = {fmt(a)}
                      </span>
                    ))}
                  </code>
                </div>
                <div className="pw-kv">
                  <span>output</span>
                  <code>{t.expected}</code>
                </div>
              </div>
            );
          })}
          {block.publicTests.length > 3 && (
            <div className="muted small">+ {block.publicTests.length - 3} more in the Testcases tab</div>
          )}
        </div>
      )}
      <div className="pw-limits">
        <span>time limit {block.timeLimitMs >= 1000 ? `${block.timeLimitMs / 1000}s` : `${block.timeLimitMs}ms`}</span>
        {block.mode !== "module" && <span>·</span>}
        {block.mode !== "module" && <span>hidden tests run on submit</span>}
        {hasLesson && (
          <>
            <span>·</span>
            <button className="pw-link" onClick={onGoLesson}>
              stuck on the idea? read the lesson
            </button>
          </>
        )}
      </div>
    </div>
  );
}

/** Hints reveal one at a time — peeking at hint 3 should be a choice. */
export function HintsTab({
  hints,
  shown,
  onShown,
}: {
  hints: string[];
  shown: number;
  onShown: (n: number) => void;
}) {
  const setShown = (f: (n: number) => number) => onShown(f(shown));
  return (
    <div className="pw-hints">
      {hints.slice(0, shown).map((h, i) => (
        <div key={i} className="pw-hint">
          <span className="pw-hint-n">{i + 1}</span>
          <Markdown>{h}</Markdown>
        </div>
      ))}
      {shown < hints.length ? (
        <button className="pw-reveal" onClick={() => setShown((s) => s + 1)}>
          <PiLightbulb size={15} />
          {shown === 0 ? "reveal a hint" : "reveal the next hint"}
          <span className="muted">
            {hints.length - shown} left
          </span>
        </button>
      ) : (
        <div className="muted small">that is every hint — the solution tab is next.</div>
      )}
    </div>
  );
}

export function SolutionTab({
  lang,
  solution,
  loading,
  revealed,
  onReveal,
  onHide,
}: {
  lang: Lang;
  solution: string;
  loading: boolean;
  revealed: boolean;
  onReveal: () => void;
  onHide: () => void;
}) {
  if (!revealed) {
    return (
      <div className="pw-spoiler">
        <PiEyeSlash size={22} />
        <p>
          Give it an honest try first. Reading a solution before you have fought with the problem
          teaches a lot less.
        </p>
        <button className="pw-reveal" onClick={onReveal}>
          <PiEye size={15} /> show reference solution
        </button>
      </div>
    );
  }
  return (
    <div className="pw-solution">
      <div className="pw-solution-head">
        <span className="pw-eyebrow">reference solution · {lang}</span>
        <button className="ghost small-ghost" onClick={onHide}>
          hide
        </button>
      </div>
      {loading ? (
        <div className="muted small">loading…</div>
      ) : (
        <Markdown>{"```" + (lang === "cpp" ? "cpp" : lang) + "\n" + solution.trimEnd() + "\n```"}</Markdown>
      )}
    </div>
  );
}

export function PaneBody({ children }: { children: ReactNode }) {
  return <div className="pw-pane-body">{children}</div>;
}

export function LockedTab({ what, onLeave }: { what: string; onLeave: () => void }) {
  return (
    <div className="pw-spoiler">
      <PiLock size={22} />
      <p>{what} are closed while interview mode is on. That is the point: you get the problem, a clock and nothing else.</p>
      <button className="pw-reveal" onClick={onLeave}>
        leave interview mode
      </button>
    </div>
  );
}
