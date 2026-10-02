import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { PiArrowRight, PiCaretDown, PiCaretUp, PiCheck, PiPlus, PiX } from "react-icons/pi";
import type {
  CodeBlock,
  CustomTestResult,
  Lang,
  RunResult,
  SubmitResult,
  TestResult,
} from "../types";
import Mascot from "./Mascot";
import { fmt, paramNames } from "./ProblemPane";

export type ConsoleTab = "tests" | "result";

export interface AcceptStats {
  timeSec: number;
  attempts: number;
  hints: number;
  hintTotal: number;
  peeked: boolean;
  ms?: number;
  /** Previous best solve time on this lesson (seconds), if any. */
  prevBest: number | null;
  isBest: boolean;
  /** Interview mode countdown budget (seconds), when it was on. */
  limitSec: number | null;
}

const clock = (t: number) => {
  const a = Math.abs(Math.round(t));
  return `${String(Math.floor(a / 60)).padStart(2, "0")}:${String(a % 60).padStart(2, "0")}`;
};
export const fmtMs = (ms: number) => (ms < 0.1 ? "<0.1 ms" : ms < 10 ? `${ms.toFixed(1)} ms` : `${Math.round(ms)} ms`);

function Stat({ label, value, sub, tone }: { label: string; value: string; sub?: string; tone?: "ok" | "err" }) {
  return (
    <div className="tc-stat">
      <span className="tc-stat-label">{label}</span>
      <span className={`tc-stat-value ${tone ?? ""}`}>{value}</span>
      {sub && <span className="tc-stat-sub">{sub}</span>}
    </div>
  );
}

function AcceptCard({ stats, nextLesson, courseId, privateTotal, privatePassed }: {
  stats: AcceptStats;
  nextLesson: { id: string; title: string } | null;
  courseId: string;
  privateTotal: number;
  privatePassed: number;
}) {
  const delta = stats.prevBest !== null ? stats.timeSec - stats.prevBest : null;
  const budget = stats.limitSec;
  return (
    <div className="tc-accept">
      <div className="tc-accept-head">
        <Mascot state="correct" size={18} className="mascot-ok" />
        <span className="tc-verdict ok">Accepted</span>
        {stats.isBest && stats.prevBest !== null && <span className="tc-pill best">new best</span>}
        {stats.limitSec !== null && (
          <span className={`tc-pill ${stats.timeSec <= stats.limitSec ? "best" : "over"}`}>
            interview · {stats.timeSec <= stats.limitSec ? "inside the clock" : "over time"}
          </span>
        )}
        {nextLesson && (
          <Link to={`/course/${courseId}/lessons/${nextLesson.id}`} className="tc-next" title={nextLesson.title}>
            next lesson <PiArrowRight size={13} />
          </Link>
        )}
      </div>
      <div className="tc-stats">
        <Stat
          label="time"
          value={clock(stats.timeSec)}
          sub={
            delta === null
              ? "first solve"
              : delta < 0
                ? `${clock(delta)} faster than your best`
                : delta === 0
                  ? "matches your best"
                  : `${clock(delta)} slower than your best`
          }
          tone={delta !== null && delta < 0 ? "ok" : undefined}
        />
        <Stat label="attempts" value={String(stats.attempts)} sub={stats.attempts === 1 ? "first try" : `${stats.attempts - 1} wrong before this`} />
        <Stat
          label="hints"
          value={stats.hintTotal ? `${stats.hints}/${stats.hintTotal}` : "none"}
          sub={stats.peeked ? "solution viewed" : stats.hints === 0 ? "unaided" : undefined}
          tone={stats.peeked ? "err" : undefined}
        />
        {stats.ms !== undefined && <Stat label="slowest case" value={fmtMs(stats.ms)} sub="solve() only, every test" />}
        {privateTotal > 0 && <Stat label="hidden tests" value={`${privatePassed}/${privateTotal}`} />}
        {budget !== null && <Stat label="budget" value={clock(budget)} />}
      </div>
    </div>
  );
}

const CUSTOM = -1;

function CaseChip({
  label,
  state,
  active,
  onClick,
}: {
  label: string;
  state?: "pass" | "fail";
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className={`tc-chip ${active ? "on" : ""} ${state ?? ""}`} onClick={onClick}>
      {state === "pass" && <PiCheck size={11} />}
      {state === "fail" && <PiX size={11} />}
      {label}
    </button>
  );
}

function Io({ label, children, tone }: { label: string; children: React.ReactNode; tone?: "ok" | "err" }) {
  return (
    <div className="tc-io">
      <span className="tc-io-label">{label}</span>
      <pre className={tone ?? ""}>{children}</pre>
    </div>
  );
}

export default function TestConsole({
  block,
  lang,
  tab,
  onTab,
  open,
  onToggle,
  run,
  submit,
  busy,
  error,
  nextLesson,
  courseId,
  custom,
  stats,
  sheet,
}: {
  block: CodeBlock;
  lang: Lang;
  tab: ConsoleTab;
  onTab: (t: ConsoleTab) => void;
  open: boolean;
  onToggle: () => void;
  run: RunResult | null;
  submit: SubmitResult | null;
  busy: "run" | "submit" | null;
  error: string;
  nextLesson: { id: string; title: string } | null;
  courseId: string;
  /** Present on an accepted submit: the stats card replaces the verdict row. */
  stats?: AcceptStats | null;
  /** Phone bottom sheet: the collapse chevron closes the sheet. */
  sheet?: boolean;
  /** Custom case plumbing (function exercises only). */
  custom?: {
    args: string;
    expected: string;
    onArgs: (v: string) => void;
    onExpected: (v: string) => void;
    result: CustomTestResult | null;
    busy: boolean;
    onRun: () => void;
  };
}) {
  const isModule = block.mode === "module";
  const result = submit ?? run;
  const [sel, setSel] = useState(0); // testcases tab selection
  const [resSel, setResSel] = useState(0); // result tab selection

  // Jump to the first failing case whenever a new result arrives.
  useEffect(() => {
    if (!result) return;
    const i = result.publicTests.findIndex((t) => !t.passed);
    setResSel(i < 0 ? 0 : i);
  }, [result]);

  const tests = block.publicTests;
  const sig = block.signature[lang];

  const passedCount = result?.publicTests.filter((t) => t.passed).length ?? 0;
  const total = result?.publicTests.length ?? 0;
  const accepted = submit?.verdict === "accepted";
  const resultState: "pass" | "fail" | undefined = !result
    ? undefined
    : submit
      ? accepted
        ? "pass"
        : "fail"
      : result.compileError || passedCount < total
        ? "fail"
        : "pass";

  const tabs: { id: ConsoleTab; label: string }[] = isModule
    ? [{ id: "result", label: "Result" }]
    : [
        { id: "tests", label: "Testcases" },
        { id: "result", label: "Result" },
      ];

  return (
    <div className={`tc ${open ? "open" : "collapsed"} ${sheet ? "as-sheet" : ""}`}>
      <div className="tc-head">
        <div className="tc-tabs" role="tablist">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              className={`tc-tab ${tab === t.id ? "on" : ""}`}
              onClick={() => {
                onTab(t.id);
                if (!open) onToggle();
              }}
            >
              {t.label}
              {t.id === "result" && busy && <span className="tc-spin" />}
              {t.id === "result" && !busy && resultState && (
                <span className={`tc-dot ${resultState}`} />
              )}
            </button>
          ))}
        </div>
        <button className="ghost small-ghost tc-toggle" onClick={onToggle} title={open ? "collapse console" : "expand console"}>
          {open ? <PiCaretDown size={14} /> : <PiCaretUp size={14} />}
        </button>
      </div>

      {open && (
        <div className="tc-body">
          {tab === "tests" && !isModule && (
            <>
              <div className="tc-chips">
                {tests.map((t, i) => (
                  <CaseChip
                    key={i}
                    label={`Case ${i + 1}`}
                    active={sel === i}
                    onClick={() => setSel(i)}
                    state={
                      result?.publicTests.find((r) => r.name === t.name)?.passed === undefined
                        ? undefined
                        : result?.publicTests.find((r) => r.name === t.name)?.passed
                          ? "pass"
                          : "fail"
                    }
                  />
                ))}
                {custom && (
                  <button
                    className={`tc-chip add ${sel === CUSTOM ? "on" : ""}`}
                    onClick={() => setSel(CUSTOM)}
                    title="try your own input"
                  >
                    <PiPlus size={11} /> custom
                  </button>
                )}
              </div>
              {sel !== CUSTOM && tests[sel] && (
                <div className="tc-case">
                  <div className="tc-case-name">{tests[sel].name}</div>
                  {(() => {
                    const names = paramNames(sig, tests[sel].args.length);
                    return tests[sel].args.map((a, j) => (
                      <Io key={j} label={names[j]}>
                        {fmt(a)}
                      </Io>
                    ));
                  })()}
                  <Io label="expected">{tests[sel].expected}</Io>
                </div>
              )}
              {sel === CUSTOM && custom && (
                <div className="tc-case">
                  <label className="tc-field">
                    <span className="tc-io-label">
                      input · JSON array of args
                    </span>
                    <textarea
                      rows={2}
                      placeholder={
                        tests[0] ? JSON.stringify(tests[0].args) : "[4, 80, 50]"
                      }
                      value={custom.args}
                      onChange={(e) => custom.onArgs(e.target.value)}
                      spellCheck={false}
                    />
                  </label>
                  <label className="tc-field">
                    <span className="tc-io-label">expected output</span>
                    <textarea
                      rows={1}
                      placeholder={tests[0]?.expected ?? "7"}
                      value={custom.expected}
                      onChange={(e) => custom.onExpected(e.target.value)}
                      spellCheck={false}
                    />
                  </label>
                  <div className="tc-custom-actions">
                    <button
                      className="ghost tc-run-case"
                      onClick={custom.onRun}
                      disabled={custom.busy || busy !== null}
                    >
                      {custom.busy ? "running…" : "run this case"}
                    </button>
                    {custom.result && (
                      <span className={`tc-custom-verdict ${custom.result.passed ? "ok" : "err"}`}>
                        {custom.result.passed
                          ? "output matches"
                          : (custom.result.error ??
                            `expected ${custom.result.expected} · got ${custom.result.actual ?? "(none)"}`)}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </>
          )}

          {tab === "result" && (
            <>
              {error && <div className="tc-banner err">{error}</div>}
              {!result && !error && !busy && (
                <div className="tc-empty">
                  <Mascot size={18} state="idle" />
                  <span>
                    run your code to see results
                    <span className="muted"> · {isModule ? "⌘↵ checks" : "⌘↵ runs visible tests, ⇧⌘↵ submits"}</span>
                  </span>
                </div>
              )}
              {busy && (
                <div className="tc-empty">
                  <Mascot size={18} state="running" />
                  <span>{busy === "submit" ? "judging against every test…" : "running visible tests…"}</span>
                </div>
              )}
              {result && !busy && (
                <ResultBody
                  block={block}
                  lang={lang}
                  result={result}
                  submit={submit}
                  sel={resSel}
                  onSel={setResSel}
                  nextLesson={nextLesson}
                  courseId={courseId}
                  stats={stats ?? null}
                />
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function ResultBody({
  block,
  lang,
  result,
  submit,
  sel,
  onSel,
  nextLesson,
  courseId,
  stats,
}: {
  stats: AcceptStats | null;
  block: CodeBlock;
  lang: Lang;
  result: RunResult | SubmitResult;
  submit: SubmitResult | null;
  sel: number;
  onSel: (i: number) => void;
  nextLesson: { id: string; title: string } | null;
  courseId: string;
}) {
  const t: TestResult | undefined = result.publicTests[sel];
  const input = block.publicTests.find((p) => p.name === t?.name);
  const names = paramNames(block.signature[lang], input?.args.length ?? 0);
  const compileError = result.compileError ?? submit?.error;
  const allPublic = result.publicTests.length > 0 && result.publicTests.every((x) => x.passed);

  let title: string;
  let tone: "ok" | "err";
  let sub = "";
  if (submit) {
    tone = submit.verdict === "accepted" ? "ok" : "err";
    title =
      submit.verdict === "accepted"
        ? "Accepted"
        : submit.verdict === "timeout"
          ? "Time limit exceeded"
          : submit.verdict === "error"
            ? "Runtime error"
            : "Wrong answer";
    if (submit.privateTotal > 0)
      sub = `${submit.privatePassed}/${submit.privateTotal} hidden tests passed`;
  } else {
    tone = !result.compileError && allPublic ? "ok" : "err";
    title = result.compileError ? "Compile error" : allPublic ? "Visible tests pass" : "Visible tests failing";
    sub = !result.compileError && allPublic ? "submit to run the hidden tests too" : "";
  }

  return (
    <div className="tc-result">
      {stats && submit ? (
        <AcceptCard stats={stats} nextLesson={nextLesson} courseId={courseId} privateTotal={submit.privateTotal} privatePassed={submit.privatePassed} />
      ) : (
      <div className="tc-verdict-row">
        <Mascot state={tone === "ok" ? "correct" : "wrong"} size={16} className={tone === "ok" ? "mascot-ok" : ""} />
        <span className={`tc-verdict ${tone}`}>{title}</span>
        {sub && <span className="tc-verdict-sub">{sub}</span>}
        {submit?.verdict === "accepted" && nextLesson && (
          <Link to={`/course/${courseId}/lessons/${nextLesson.id}`} className="tc-next" title={nextLesson.title}>
            next lesson <PiArrowRight size={13} />
          </Link>
        )}
      </div>
      )}

      {submit?.verdict === "timeout" && (
        <div className="tc-banner err">
          too slow for the hidden tests — look for a faster approach (memoize, or build the answer
          bottom-up).
        </div>
      )}
      {compileError && <pre className="tc-error">{compileError}</pre>}

      {result.publicTests.length > 0 && (
        <div className="tc-chips">
          {result.publicTests.map((x, i) => (
            <CaseChip
              key={i}
              label={block.mode === "module" ? x.name : `Case ${i + 1}`}
              active={sel === i}
              onClick={() => onSel(i)}
              state={x.passed ? "pass" : "fail"}
            />
          ))}
        </div>
      )}

      {t && block.mode !== "module" && (
        <div className="tc-case">
          <div className="tc-case-name">
            {t.name}
            {t.ms !== undefined && <span className="tc-case-ms">{fmtMs(t.ms)}</span>}
          </div>
          {input &&
            input.args.map((a, j) => (
              <Io key={j} label={names[j]}>
                {fmt(a)}
              </Io>
            ))}
          {t.error ? (
            <pre className="tc-error">{t.error}</pre>
          ) : (
            <>
              <Io label="expected">{t.expected ?? input?.expected ?? ""}</Io>
              <Io label="output" tone={t.passed ? "ok" : "err"}>
                {t.actual ?? (t.passed ? (t.expected ?? "") : "(none)")}
              </Io>
            </>
          )}
        </div>
      )}
      {t && block.mode === "module" && t.error && <pre className="tc-error">{t.error}</pre>}

      {block.mode === "module" && (
        <ModulePreview block={block} output={result.output} unlocked={allPublic} />
      )}
    </div>
  );
}

function ModulePreview({
  block,
  output,
  unlocked,
}: {
  block: CodeBlock;
  output?: string;
  unlocked: boolean;
}) {
  return (
    <>
      {output && <Io label="output">{output}</Io>}
      {unlocked ? (
        <Io label="preview · all tests passed" tone="ok">
          {output?.trim() ? output : (block.module?.preview ?? "(no output)")}
        </Io>
      ) : (
        <div className="muted small">preview locked — fix the failing tests to unlock it</div>
      )}
    </>
  );
}
