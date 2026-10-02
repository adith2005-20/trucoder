import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import confetti from "canvas-confetti";
import { Panel, PanelGroup, PanelResizeHandle, type ImperativePanelHandle } from "react-resizable-panels";
import { PiArrowCounterClockwise, PiBookOpen, PiCaretUp, PiCode, PiPlay, PiTimer, PiUploadSimple } from "react-icons/pi";
import { provideLessonCtx } from "../lessonContext";
import { api, ApiError } from "../api";
import { diffLines } from "../diff";
import type { CodeBlock, CustomTestResult, Lang, RunResult, SubmissionSummary, SubmitResult } from "../types";
import AttemptsTab from "./AttemptsTab";
import CodeEditor from "./CodeEditor";
import Mascot from "./Mascot";
import { HintsTab, LockedTab, PaneTabs, ProblemTab, SolutionTab, type PaneTab, type PaneTabDef, type ProblemMeta } from "./ProblemPane";
import TestConsole, { type AcceptStats, type ConsoleTab } from "./TestConsole";

/** A quiet, tasteful celebration: theme-colored confetti from the bottom.
 *  Respects prefers-reduced-motion — no confetti there. */
function celebrate() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const css = getComputedStyle(document.documentElement);
  const colors = [css.getPropertyValue("--accent"), css.getPropertyValue("--ok"), css.getPropertyValue("--ink")].map((c) => c.trim());
  const base = { colors, disableForReducedMotion: true, zIndex: 120 };
  confetti({ ...base, particleCount: 70, spread: 75, origin: { x: 0.2, y: 0.75 }, startVelocity: 42, ticks: 160, scalar: 0.9 });
  confetti({ ...base, particleCount: 70, spread: 75, origin: { x: 0.8, y: 0.75 }, startVelocity: 42, ticks: 160, scalar: 0.9 });
  setTimeout(() => confetti({ ...base, particleCount: 40, spread: 100, startVelocity: 28, ticks: 140, scalar: 0.8 }), 250);
}

const LANGS: { id: Lang; label: string }[] = [
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
  { id: "cpp", label: "C++" },
];

function storageKey(courseId: string, lessonId: string, lang: string) {
  return `tc:${courseId}:${lessonId}:${lang}`;
}

/** Below the desktop breakpoint the page scrolls as a document (see styles.css),
 *  so resizable panels give way to a plain stack. */
function useNarrow() {
  const q = "(max-width: 860px)";
  const [narrow, setNarrow] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const m = window.matchMedia(q);
    const on = () => setNarrow(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return narrow;
}

const INTERVIEW_MIN: Record<string, number> = { beginner: 15, easy: 20, medium: 35, hard: 45 };

const lsGet = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const lsSet = (k: string, v: string | null) => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    /* storage unavailable — the feature just does not persist */
  }
};

export const fmtClock = (total: number) => {
  const t = Math.abs(Math.round(total));
  const m = Math.floor(t / 60);
  const sec = t % 60;
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
};

const isMac = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform);
const MOD = isMac ? "⌘" : "Ctrl";

export default function CodeWorkbench({
  courseId,
  lessonId,
  block,
  lastLanguage,
  onAccepted,
  lessonSlot,
  navSlot,
  hasLesson,
  nextLesson,
  solved,
  hasAttempted,
  zen,
  meta,
}: {
  courseId: string;
  lessonId: string;
  block: CodeBlock;
  lastLanguage: Lang | null;
  onAccepted: () => void;
  /** The lesson's reading material + nav, rendered in the Lesson tab. */
  lessonSlot: ReactNode;
  /** Previous / next lesson row. */
  navSlot: ReactNode;
  hasLesson: boolean;
  nextLesson: { id: string; title: string } | null;
  solved: boolean;
  hasAttempted: boolean;
  /** Zen: the problem pane folds away and the editor takes the page. */
  zen: boolean;
  meta: ProblemMeta;
}) {
  const isModule = block.mode === "module";
  const moduleLang = block.module?.language ?? "javascript";
  const [lang, setLang] = useState<Lang>("java");
  const [code, setCode] = useState("");
  const [run, setRun] = useState<RunResult | null>(null);
  const [submit, setSubmit] = useState<SubmitResult | null>(null);
  const [busy, setBusy] = useState<"run" | "submit" | null>(null);
  const [error, setError] = useState("");
  const [solutionOpen, setSolutionOpen] = useState(false);
  const [solution, setSolution] = useState("");
  const [solutionLoading, setSolutionLoading] = useState(false);
  const [history, setHistory] = useState<SubmissionSummary[] | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [selectedAttempt, setSelectedAttempt] = useState<number | null>(null);
  const [customArgs, setCustomArgs] = useState("");
  const [customExpected, setCustomExpected] = useState("");
  const [customResult, setCustomResult] = useState<CustomTestResult | null>(null);
  const [customBusy, setCustomBusy] = useState(false);
  // Problem-first: that is what you open this page to do. A first-timer is one
  // click from the lesson, and the problem tab says so.
  const [paneTab, setPaneTab] = useState<PaneTab>("problem");
  const [consoleTab, setConsoleTab] = useState<ConsoleTab>(isModule ? "result" : "tests");
  const [consoleOpen, setConsoleOpen] = useState(true);
  // Zen: the problem is a strip above the editor; a tab click unfolds it.
  const [zenHelp, setZenHelp] = useState<PaneTab | null>(null);
  const consolePanel = useRef<ImperativePanelHandle>(null);
  // Phone layout: read the problem OR write code; results ride in a bottom sheet.
  const [mView, setMView] = useState<"read" | "code">("read");
  const [sheetOpen, setSheetOpen] = useState(false);

  // ---- solve clock + interview mode ----
  const timerKey = `tc:timer:${courseId}:${lessonId}`;
  const [sec, setSec] = useState(0);
  const secRef = useRef(0);
  const [clockStopped, setClockStopped] = useState(false);
  const [interview, setInterview] = useState(() => lsGet("tc:interview") === "1");
  const [hintsShown, setHintsShown] = useState(0);
  const peeked = useRef(false);
  const [stats, setStats] = useState<AcceptStats | null>(null);
  const limitSec = (INTERVIEW_MIN[meta.difficulty] ?? 30) * 60;
  const narrow = useNarrow();
  const byLang = useRef<Partial<Record<string, string>>>({});

  // ---- debounced localStorage saves ----
  // A synchronous setItem per keystroke janks low-end machines; the save is
  // flushed on unmount and before any operation that reads the stored value.
  const pendingSave = useRef<{ key: string; value: string } | null>(null);
  const saveTimer = useRef<number>(0);
  const flushSave = () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = 0;
    }
    const p = pendingSave.current;
    if (!p) return;
    pendingSave.current = null;
    try {
      localStorage.setItem(p.key, p.value);
    } catch {
      /* storage full/unavailable — the code still lives in state */
    }
  };
  const scheduleSave = (key: string, value: string) => {
    pendingSave.current = { key, value };
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(flushSave, 300);
  };
  useEffect(() => () => flushSave(), []);

  const activeLang = (isModule ? moduleLang : lang) as Lang;
  const starterFor = (l: string) =>
    (block.starterCode as Record<string, string>)[l] ?? "";

  // ---- attempt history (loaded the first time the tab is opened) ----
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const r = await api.submissions(courseId, lessonId);
      setHistory(r.submissions);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "history unavailable");
    } finally {
      setHistoryLoading(false);
    }
  }, [courseId, lessonId]);

  useEffect(() => {
    if (paneTab === "attempts" && history === null && !historyLoading) loadHistory();
  }, [paneTab, history, historyLoading, loadHistory]);

  const selectedSubmission = history?.find((s) => s.id === selectedAttempt) ?? null;
  const diff =
    selectedSubmission && history
      ? diffLines(
          history[history.indexOf(selectedSubmission) + 1]?.code ??
            (block.starterCode as Record<string, string>)[selectedSubmission.language] ??
            "",
          selectedSubmission.code
        )
      : null;

  useEffect(() => {
    const saved = parseInt(lsGet(timerKey) ?? "0", 10) || 0;
    setSec(saved);
    secRef.current = saved;
    setClockStopped(false);
    setHintsShown(0);
    peeked.current = false;
    setStats(null);
    setMView("read");
    setSheetOpen(false);
  }, [timerKey]);

  // The clock ticks while this page is visible and stops once you are accepted.
  useEffect(() => {
    if (clockStopped) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      secRef.current += 1;
      setSec(secRef.current);
      if (secRef.current % 5 === 0) lsSet(timerKey, String(secRef.current));
    }, 1000);
    return () => {
      clearInterval(id);
      lsSet(timerKey, String(secRef.current));
    };
  }, [timerKey, clockStopped]);

  function toggleInterview() {
    setInterview((on) => {
      const next = !on;
      lsSet("tc:interview", next ? "1" : "0");
      if (next) {
        // a clean clock for a mock: restart it, close the locked tabs
        secRef.current = 0;
        setSec(0);
        lsSet(timerKey, "0");
        setClockStopped(false);
        setPaneTab((t) => (t === "hints" || t === "solution" ? "problem" : t));
        setZenHelp(null);
      }
      return next;
    });
  }

  useEffect(() => {
    setPaneTab("problem");
    setConsoleTab(isModule ? "result" : "tests");
    setSolutionOpen(false);
    setSolution("");
    if (isModule) {
      const k = storageKey(courseId, lessonId, moduleLang);
      byLang.current = {};
      byLang.current[moduleLang] =
        localStorage.getItem(k) ?? starterFor(moduleLang);
      setCode(byLang.current[moduleLang] ?? "");
      setRun(null);
      setSubmit(null);
      setError("");
      setHistory(null);
      setSelectedAttempt(null);
      return;
    }
    const langs: Lang[] = block.languages.length ? block.languages : ["java"];
    const savedLang: Lang =
      lastLanguage && langs.includes(lastLanguage) ? lastLanguage : langs[0];
    byLang.current = {};
    for (const lg of langs) {
      const k = storageKey(courseId, lessonId, lg);
      byLang.current[lg] = localStorage.getItem(k) ?? block.starterCode[lg] ?? "";
    }
    setLang(savedLang);
    setCode(byLang.current[savedLang] ?? "");
    setRun(null);
    setSubmit(null);
    setError("");
    setHistory(null);
    setSelectedAttempt(null);
    setCustomArgs("");
    setCustomExpected("");
    setCustomResult(null);
  }, [courseId, lessonId, block, lastLanguage, isModule, moduleLang]);

  function clearResults() {
    setRun(null);
    setSubmit(null);
    setSelectedAttempt(null);
    setCustomResult(null);
  }

  function switchLang(l: Lang) {
    if (l === lang || isModule) return;
    flushSave();
    byLang.current[lang] = code;
    setCode(byLang.current[l] ?? block.starterCode[l] ?? "");
    setLang(l);
    setSolution("");
    setSolutionOpen(false);
    clearResults();
  }

  function onCodeChange(v: string) {
    setCode(v);
    byLang.current[activeLang] = v;
    scheduleSave(storageKey(courseId, lessonId, activeLang), v);
    // The displayed result no longer matches the code — drop it so the user
    // doesn't read a stale "all tests passed" for code they just changed.
    clearResults();
  }

  function resetCode() {
    if (code !== starterFor(activeLang) && !window.confirm("Reset to the starter code? Your current code for this language is replaced.")) return;
    flushSave();
    const starter = starterFor(activeLang);
    byLang.current[activeLang] = starter;
    setCode(starter);
    localStorage.setItem(storageKey(courseId, lessonId, activeLang), starter);
    clearResults();
  }

  /** Make sure the console is visible and on `tab` — results must never be
   *  something you scroll to find. */
  function showConsole(tab: ConsoleTab) {
    setConsoleTab(tab);
    setConsoleOpen(true);
    setSheetOpen(true);
    consolePanel.current?.expand();
  }

  async function doRun() {
    if (busy) return;
    setBusy("run");
    clearResults();
    setError("");
    showConsole("result");
    try {
      setRun(await api.run(courseId, lessonId, activeLang, code));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "run failed");
    } finally {
      setBusy(null);
    }
  }

  async function doSubmit() {
    if (busy) return;
    setBusy("submit");
    clearResults();
    setError("");
    showConsole("result");
    try {
      const res = await api.submit(courseId, lessonId, activeLang, code);
      if (res.verdict === "accepted") {
        const timeSec = secRef.current;
        setClockStopped(true);
        lsSet(timerKey, null);
        // attempts = submissions since the previous accepted one, this one included
        let attempts = 1;
        try {
          const r = await api.submissions(courseId, lessonId);
          setHistory(r.submissions);
          attempts = 0;
          for (let i = 0; i < r.submissions.length; i++) {
            if (i > 0 && r.submissions[i].verdict === "accepted") break;
            attempts++;
          }
          attempts = Math.max(attempts, 1);
        } catch {
          setHistory(null);
        }
        const bestKey = `tc:best:${courseId}:${lessonId}`;
        let prevBest: number | null = null;
        try {
          prevBest = JSON.parse(lsGet(bestKey) ?? "null")?.sec ?? null;
        } catch {
          prevBest = null;
        }
        const isBest = prevBest === null || timeSec < prevBest;
        if (isBest) lsSet(bestKey, JSON.stringify({ sec: timeSec }));
        setStats({
          timeSec,
          attempts,
          hints: hintsShown,
          hintTotal: block.hints.length,
          peeked: peeked.current,
          ms: res.slowestMs,
          prevBest,
          isBest,
          limitSec: interview ? limitSec : null,
        });
        setSubmit(res);
        onAccepted();
        celebrate();
      } else {
        setSubmit(res);
        setHistory(null); // the attempts tab refetches with the new row
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "submit failed");
    } finally {
      setBusy(null);
    }
  }

  async function doCustomTest() {
    setCustomBusy(true);
    setCustomResult(null);
    setError("");
    try {
      setCustomResult(
        await api.customTest(courseId, lessonId, activeLang, code, customArgs, customExpected)
      );
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "custom test failed");
    } finally {
      setCustomBusy(false);
    }
  }

  async function revealSolution() {
    peeked.current = true;
    setSolutionOpen(true);
    if (solution) return;
    setSolutionLoading(true);
    try {
      const res = await api.solution(courseId, lessonId, activeLang);
      setSolution(res.solution);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "solution unavailable");
      setSolutionOpen(false);
    } finally {
      setSolutionLoading(false);
    }
  }

  // Ctrl/Cmd+Enter = run, Ctrl/Cmd+Shift+Enter = submit (module: check).
  // Re-registered every render so the handlers always see the latest code.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key !== "Enter") return;
      e.preventDefault();
      if (isModule) doSubmit();
      else if (e.shiftKey) doSubmit();
      else doRun();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // ---- left pane ----
  const tabs: PaneTabDef[] = [
    { id: "problem", label: "Problem" },
    ...(hasLesson ? [{ id: "lesson" as const, label: "Lesson" }] : []),
    ...(block.hints.length ? [{ id: "hints" as const, label: "Hints", badge: String(block.hints.length), locked: interview }] : []),
    { id: "solution", label: "Solution", locked: interview },
    ...(!isModule ? [{ id: "attempts" as const, label: "Attempts", badge: history?.length ? String(history.length) : undefined }] : []),
  ];

  const leftBody = (() => {
    switch (paneTab) {
      case "lesson":
        return (
          <>
            {lessonSlot}
            {navSlot}
          </>
        );
      case "hints":
        return interview ? (
          <LockedTab what="hints" onLeave={toggleInterview} />
        ) : (
          <HintsTab hints={block.hints} shown={hintsShown} onShown={setHintsShown} />
        );
      case "solution":
        return interview ? (
          <LockedTab what="solutions" onLeave={toggleInterview} />
        ) : (
          <SolutionTab
            lang={activeLang}
            solution={solution}
            loading={solutionLoading}
            revealed={solutionOpen}
            onReveal={revealSolution}
            onHide={() => setSolutionOpen(false)}
          />
        );
      case "attempts":
        return (
          <AttemptsTab
            history={history}
            loading={historyLoading}
            selectedId={selectedAttempt}
            onSelect={setSelectedAttempt}
            diff={diff}
            selected={selectedSubmission}
            onUse={(c) => {
              flushSave();
              byLang.current[activeLang] = c;
              setCode(c);
              scheduleSave(storageKey(courseId, lessonId, activeLang), c);
              clearResults();
            }}
          />
        );
      default:
        return (
          <ProblemTab
            block={block}
            lang={activeLang}
            hasLesson={hasLesson}
            onGoLesson={() => setPaneTab("lesson")}
            meta={{ ...meta, solved }}
          />
        );
    }
  })();

  const left = (
    <div className="pw-left">
      <PaneTabs tabs={tabs} tab={paneTab} onTab={setPaneTab} />
      <div className="pw-pane-scroll">{leftBody}</div>
    </div>
  );

  // ---- keyboard / palette hooks (resolved by App at call time) ----
  useEffect(() =>
    provideLessonCtx({
      run: isModule ? undefined : doRun,
      submit: doSubmit,
      toggleConsole: () => {
        if (narrow) setSheetOpen((o) => !o);
        else if (consoleOpen) consolePanel.current?.collapse();
        else consolePanel.current?.expand();
        if (!narrow) setConsoleOpen(!consoleOpen);
      },
      cycleTab: () => {
        // zen shows problem + lesson inline, so only the help tabs cycle there
        const open = tabs.filter((t) => !t.locked && (!zen || t.id === "hints" || t.id === "solution" || t.id === "attempts"));
        if (!open.length) return;
        const i = open.findIndex((t) => t.id === paneTab);
        const next = open[(i + 1) % open.length].id;
        setPaneTab(next);
        if (zen) setZenHelp(next);
        setMView("read");
      },
      revealHint: () => {
        if (interview || !block.hints.length) return;
        setPaneTab("hints");
        if (zen) setZenHelp("hints");
        setMView("read");
        setHintsShown((n) => Math.min(n + 1, block.hints.length));
      },
      toggleInterview,
      interviewOn: () => interview,
    })
  );

  // ---- right pane ----
  const langs = LANGS.filter((l) => block.starterCode[l.id]);
  const remaining = limitSec - sec;
  const clock = (
    <span
      className={`pw-clock ${interview ? "interview" : ""} ${interview && remaining <= 0 ? "over" : interview && remaining < limitSec * 0.2 ? "low" : ""} ${clockStopped ? "stopped" : ""}`}
      title={interview ? `interview mode · ${limitSec / 60} min for ${meta.difficulty}` : "time on this problem"}
    >
      <PiTimer size={13} />
      {interview ? (remaining >= 0 ? fmtClock(remaining) : `+${fmtClock(remaining)}`) : fmtClock(sec)}
    </span>
  );
  const toolbar = (mobile: boolean) => (
    <div className="pw-toolbar">
      <div className="pw-langs">
        {isModule ? (
          <span className="lang active" title={`editing ${block.module?.entry}`}>
            {block.module?.entry ?? moduleLang}
            <span className="lang-tag">{moduleLang === "typescript" ? "TS" : "JS"}</span>
          </span>
        ) : (
          langs.map((l) => (
            <button
              key={l.id}
              className={`lang ${lang === l.id ? "active" : ""}`}
              onClick={() => switchLang(l.id)}
            >
              {l.label}
            </button>
          ))
        )}
      </div>
      <div className="pw-toolbar-right">
        {clock}
        <button
          className={`ghost small-ghost pw-interview ${interview ? "on" : ""}`}
          onClick={toggleInterview}
          title={interview ? "leave interview mode" : "interview mode: countdown, no hints or solution"}
          aria-pressed={interview}
        >
          interview
        </button>
        <button className="ghost small-ghost" onClick={resetCode} title="reset to starter code">
          <PiArrowCounterClockwise size={13} />
          <span className="pw-hide-narrow">reset</span>
        </button>
        {!mobile &&
          (isModule ? (
            <button className="btn submit pw-btn" onClick={doSubmit} disabled={busy !== null}>
              <Mascot size={14} state={busy === "submit" ? "running" : "idle"} />
              {busy === "submit" ? "checking…" : "check"}
              <kbd>{MOD}↵</kbd>
            </button>
          ) : (
            <>
              <button className="btn run pw-btn" onClick={doRun} disabled={busy !== null || customBusy}>
                <PiPlay size={13} />
                {busy === "run" ? "running…" : "run"}
                <kbd>{MOD}↵</kbd>
              </button>
              <button className="btn submit pw-btn" onClick={doSubmit} disabled={busy !== null || customBusy}>
                <PiUploadSimple size={14} />
                {busy === "submit" ? "submitting…" : "submit"}
                <kbd>⇧{MOD}↵</kbd>
              </button>
            </>
          ))}
      </div>
    </div>
  );

  const consoleEl = (
    <TestConsole
      block={block}
      lang={activeLang}
      tab={consoleTab}
      onTab={setConsoleTab}
      open={narrow || zen ? true : consoleOpen}
      onToggle={() => {
        if (narrow) {
          setSheetOpen(false);
          return;
        }
        if (consoleOpen) consolePanel.current?.collapse();
        else consolePanel.current?.expand();
        setConsoleOpen(!consoleOpen);
      }}
      run={run}
      submit={submit}
      busy={busy}
      error={error}
      nextLesson={nextLesson}
      courseId={courseId}
      stats={submit?.verdict === "accepted" ? stats : null}
      sheet={narrow}
      custom={
        isModule
          ? undefined
          : {
              args: customArgs,
              expected: customExpected,
              onArgs: (v) => {
                setCustomArgs(v);
                setCustomResult(null);
              },
              onExpected: (v) => {
                setCustomExpected(v);
                setCustomResult(null);
              },
              result: customResult,
              busy: customBusy,
              onRun: doCustomTest,
            }
      }
    />
  );

  const editor = (mobile: boolean) => (
    <div className="pw-editor">
      {toolbar(mobile)}
      <CodeEditor language={activeLang} value={code} onChange={onCodeChange} />
    </div>
  );

  // Solved state rides on the editor frame as a quiet accent, not a banner.
  const frameClass = `pw-right ${solved ? "is-solved" : ""} ${hasAttempted ? "" : "is-fresh"}`;

  if (narrow) {
    const swipe = { x: 0 };
    return (
      <div className={`pw-m ${frameClass}`}>
        <div className="pw-seg" role="tablist">
          <button role="tab" aria-selected={mView === "read"} className={mView === "read" ? "on" : ""} onClick={() => setMView("read")}>
            <PiBookOpen size={14} /> read
          </button>
          <button role="tab" aria-selected={mView === "code"} className={mView === "code" ? "on" : ""} onClick={() => setMView("code")}>
            <PiCode size={14} /> code
          </button>
        </div>
        {mView === "read" ? (
          <div
            onTouchStart={(e) => (swipe.x = e.touches[0].clientX)}
            onTouchEnd={(e) => {
              // a left swipe on the reading view opens the editor
              if (swipe.x - e.changedTouches[0].clientX > 80) setMView("code");
            }}
          >
            {left}
          </div>
        ) : (
          <div className="pw-m-editor">{editor(true)}</div>
        )}
        {mView === "code" && (
          <div className="pw-m-bar">
            <button className="pw-m-tests" onClick={() => setSheetOpen((o) => !o)}>
              <PiCaretUp size={14} /> tests
              {submit ? (submit.verdict === "accepted" ? <span className="tc-dot pass" /> : <span className="tc-dot fail" />) : run ? <span className={`tc-dot ${run.publicTests.every((t) => t.passed) ? "pass" : "fail"}`} /> : null}
            </button>
            {isModule ? (
              <button className="btn submit" onClick={doSubmit} disabled={busy !== null}>
                {busy ? "checking…" : "check"}
              </button>
            ) : (
              <>
                <button className="btn run" onClick={doRun} disabled={busy !== null || customBusy}>
                  <PiPlay size={13} /> {busy === "run" ? "running…" : "run"}
                </button>
                <button className="btn submit" onClick={doSubmit} disabled={busy !== null || customBusy}>
                  <PiUploadSimple size={14} /> {busy === "submit" ? "judging…" : "submit"}
                </button>
              </>
            )}
          </div>
        )}
        {mView === "code" && sheetOpen && (
          <>
            <div className="pw-sheet-scrim" onClick={() => setSheetOpen(false)} />
            <div className="pw-sheet">{consoleEl}</div>
          </>
        )}
      </div>
    );
  }

  const right = (
    <div className={frameClass}>
      <PanelGroup direction="vertical" autoSaveId="trucoder-pw-v" className="pw-vgroup">
        <Panel defaultSize={62} minSize={30} className="pw-vpanel">
          {editor(false)}
        </Panel>
        <PanelResizeHandle className="pw-vhandle" />
        <Panel
          ref={consolePanel}
          defaultSize={38}
          minSize={14}
          collapsible
          collapsedSize={6}
          onCollapse={() => setConsoleOpen(false)}
          onExpand={() => setConsoleOpen(true)}
          className="pw-vpanel"
        >
          {consoleEl}
        </Panel>
      </PanelGroup>
    </div>
  );

  if (zen) {
    const helpTabs = tabs.filter((t) => t.id === "hints" || t.id === "solution" || t.id === "attempts");
    return (
      <div className="pw-zen">
        <ProblemTab
          block={block}
          lang={activeLang}
          hasLesson={false}
          onGoLesson={() => {}}
          meta={{ ...meta, solved }}
        />
        {hasLesson && <div className="pw-zen-lesson">{lessonSlot}</div>}
        <div className={`pw-zen-code ${frameClass}`}>
          <div className="pw-zen-editor">{editor(false)}</div>
          <div className="pw-zen-console">{consoleEl}</div>
        </div>
        {helpTabs.length > 0 && (
          <div className="pw-zen-help">
            <PaneTabs
              tabs={helpTabs}
              tab={zenHelp ?? ("" as PaneTab)}
              onTab={(t) => {
                if (zenHelp === t) setZenHelp(null);
                else {
                  setPaneTab(t);
                  setZenHelp(t);
                }
              }}
            />
            {zenHelp && <div className="pw-zen-help-body">{leftBody}</div>}
          </div>
        )}
        <div className="pw-zen-nav">{navSlot}</div>
      </div>
    );
  }

  return (
    <PanelGroup direction="horizontal" autoSaveId="trucoder-pw-h" className="split-group">
      <Panel defaultSize={44} minSize={28} className="pw-hpanel">
        {left}
      </Panel>
      <PanelResizeHandle className="resize-handle" />
      <Panel defaultSize={56} minSize={40} className="pw-hpanel">
        {right}
      </Panel>
    </PanelGroup>
  );
}
