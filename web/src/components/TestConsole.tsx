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
    <div className={`tc ${open ? "open" : "collapsed"}`}>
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
}: {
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
          <div className="tc-case-name">{t.name}</div>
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
