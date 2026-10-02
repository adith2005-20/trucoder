import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { provideLessonCtx } from "../lessonContext";
import { api, ApiError, assetUrl } from "../api";
import { useDocumentTitle } from "../title";
import { PiArrowCounterClockwise, PiArrowLeft, PiArrowRight, PiArrowSquareOut, PiCheck, PiPushPin, PiRows, PiSidebarSimple } from "react-icons/pi";
import type {
  Block,
  CodeBlock,
  Lang,
  Lesson,
  QuizBlock as QuizBlockType,
} from "../types";
import CodeWorkbench from "./CodeWorkbench";
import FlowchartBlock from "./FlowchartBlock";
import Lightbox from "./Lightbox";
import Markdown from "./Markdown";
import Mascot from "./Mascot";
import LessonRail from "./LessonRail";
import QuizBlock from "./QuizBlock";
import StickyNotes from "./StickyNotes";
import Loader from "./Loader";

const LANGS: { id: Lang; label: string }[] = [
  { id: "java", label: "Java" },
  { id: "javascript", label: "JavaScript" },
  { id: "python", label: "Python" },
];

export default function LessonView() {
  const { courseId = "", lessonId = "" } = useParams();
  const navigate = useNavigate();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  useDocumentTitle(lesson?.title);
  const [error, setError] = useState("");
  const [zen, setZen] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tc:zen") === "1";
    } catch {
      return false;
    }
  });
  const [rail, setRail] = useState<boolean>(() => {
    try {
      return localStorage.getItem("tc:rail") === "1";
    } catch {
      return false;
    }
  });
  // Transient: marks the page while a rail toggle animates the yielded width.
  const [railAnim, setRailAnim] = useState(false);
  // The pinned head row retracts while the lesson is scrolled DOWN, so reading
  // keeps the full viewport height; any upward scroll brings it back (it is
  // only ever needed when you are looking for the lessons/sticky buttons).
  const [headHidden, setHeadHidden] = useState(false);
  const [solvedBlocks, setSolvedBlocks] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [stickyTick, setStickyTick] = useState(0);
  // Bumped on every read/unread change: the rail refetches so its solved
  // ticks stay current without a reload.
  const [progressTick, setProgressTick] = useState(0);
  const [lightbox, setLightbox] = useState<
    | { src: string; alt: string; caption?: string; w: number; h: number }
    | null
  >(null);
  const imgRefs = useRef<(HTMLImageElement | null)[]>([]);

  // Auto-mark content-only lessons when scrolled to the bottom (once per
  // visit). Short lessons that already fit the viewport mark immediately.
  // Graded lessons (exercise/quizzes) never auto-mark — they must be solved.
  // NOTE: these hooks MUST stay above the early returns (rules of hooks).
  const autoMarked = useRef(false);
  const pageRef = useRef<HTMLDivElement | null>(null);
  const toggleZenRef = useRef<() => void>(() => {});

  // A route change to another lesson keeps this component (and its scroll
  // containers) mounted, so the new lesson opened at the OLD scroll offset —
  // "next" dropped you into the middle of the page. The scroll lives on an
  // internal child on desktop (.lesson-page / .lesson-scroll / .zen-body) and
  // on the DOCUMENT below 860px, so reset every one of them. The read flag
  // resets too: the auto-mark below is meant once per lesson VISIT.
  useLayoutEffect(() => {
    autoMarked.current = false;
    window.scrollTo(0, 0);
    const roots = [pageRef.current, ...Array.from(
      document.querySelectorAll<HTMLElement>(".lesson-page, .lesson-scroll, .zen-body")
    )];
    for (const el of roots) {
      if (el) el.scrollTop = 0;
    }
  }, [courseId, lessonId]);

  useEffect(() => {
    const l = lesson;
    if (!l) return;
    const hasGraded = l.blocks.some(
      (b) => b.type === "code" || b.type === "mcq" || b.type === "mscq"
    );
    if (hasGraded || l.progress.solved) return;
    const el = pageRef.current;
    if (!el) return;
    const check = () => {
      if (autoMarked.current) return;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
        autoMarked.current = true;
        markRead();
      }
    };
    check(); // a lesson shorter than the viewport counts as "reached the bottom"
    el.addEventListener("scroll", check, { passive: true });
    return () => el.removeEventListener("scroll", check);
  }, [lesson, courseId, lessonId]);

  useEffect(() => {
    let active = true;
    api
      .lesson(courseId, lessonId)
      .then((l) => {
        if (!active) return;
        setLesson(l);
        setSolvedBlocks(l.solvedBlocks);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "load failed"));
    return () => {
      active = false;
    };
  }, [courseId, lessonId]);

  // Scroll direction watcher for the pinned head row (must stay above the early
  // returns — rules of hooks). Capture phase on window catches the element's own
  // scroll on desktop AND the document scroll on mobile (scroll events do not
  // bubble). Hysteresis keeps a momentum scroll from flickering the row.
  useEffect(() => {
    let lastY = 0;
    let hidden = false;
    const readY = () =>
      Math.max(pageRef.current?.scrollTop ?? 0, window.scrollY || 0);
    const onScroll = () => {
      const y = readY();
      const dy = y - lastY;
      lastY = y;
      if (y < 72) {
        if (hidden) {
          hidden = false;
          setHeadHidden(false);
        }
      } else if (dy > 3 && !hidden) {
        hidden = true;
        setHeadHidden(true);
      } else if (dy < -3 && hidden) {
        hidden = false;
        setHeadHidden(false);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => window.removeEventListener("scroll", onScroll, { capture: true });
  }, []);

  // Shortcuts/palette (see App): prev/next work for every lesson, zen only
  // where there is an editor. The nav links are read off the loaded lesson.
  useEffect(() => {
    if (!lesson) return;
    const hasCode = lesson.blocks.some((b) => b.type === "code");
    return provideLessonCtx({
      prevLesson: lesson.prevLesson ? () => navigate(`/course/${courseId}/lessons/${lesson.prevLesson!.id}`) : undefined,
      nextLesson: lesson.nextLesson ? () => navigate(`/course/${courseId}/lessons/${lesson.nextLesson!.id}`) : undefined,
      toggleZen: hasCode ? () => toggleZenRef.current() : undefined,
    });
  }, [lesson, courseId, navigate]);

  if (error) return <div className="center error">{error}</div>;
  if (!lesson) return <Loader />;
  const p = lesson;

  const codeBlock = p.blocks.find((b) => b.type === "code") as
    | CodeBlock
    | undefined;
  const hasGradedBlocks =
    codeBlock !== undefined ||
    p.blocks.some((b) => b.type === "mcq" || b.type === "mscq");

  toggleZenRef.current = toggleZen;
  function toggleZen() {
    setZen((z) => {
      const n = !z;
      try {
        localStorage.setItem("tc:zen", n ? "1" : "0");
      } catch {
        /* ignore */
      }
      return n;
    });
  }

  function setRailOpen(next: boolean) {
    setRail(next);
    // Animate the width the page yields while the rail opens/closes. Only on an
    // explicit toggle: a persisted open state must not glide in on load, and a
    // window resize stays crisp.
    setRailAnim(true);
    window.setTimeout(() => setRailAnim(false), 360);
    try {
      localStorage.setItem("tc:rail", next ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  async function markRead() {
    setBusy(true);
    setError("");
    try {
      await api.markRead(courseId, lessonId);
      setLesson((prev) =>
        prev ? { ...prev, progress: { ...prev.progress, solved: true } } : prev
      );
      setProgressTick((t) => t + 1); // the rail tick appears at once
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "failed to mark as read");
      autoMarked.current = false; // allow a later scroll to retry
    } finally {
      setBusy(false);
    }
  }

  // Undo the read mark. autoMarked latches to true, so the scroll watcher does
  // not mark the lesson read again while this page stays open — unread is a
  // deliberate act, and an instant re-mark would read as a bug.
  async function markUnread() {
    setBusy(true);
    setError("");
    try {
      await api.unmarkRead(courseId, lessonId);
      autoMarked.current = true;
      setLesson((prev) =>
        prev ? { ...prev, progress: { ...prev.progress, solved: false } } : prev
      );
      setProgressTick((t) => t + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "failed to mark as unread");
    } finally {
      setBusy(false);
    }
  }

  function onQuizSolved(blockIndex: number, lessonSolved: boolean) {
    setSolvedBlocks((prev) =>
      prev.includes(blockIndex) ? prev : [...prev, blockIndex]
    );
    if (lessonSolved) {
      setLesson((prev) =>
        prev ? { ...prev, progress: { ...prev.progress, solved: true } } : prev
      );
    }
  }

  const renderBlock = (b: Block, i: number) => {
    switch (b.type) {
      case "markdown":
        return (
          <div key={i} className="lesson-body">
            <Markdown>{b.content}</Markdown>
          </div>
        );
      case "code": {
        const sigs = LANGS.filter((l) => b.signature[l.id]);
        return (
          <div key={i} className="task">
            <span className="task-label">task</span>
            <p>{b.task}</p>
            {sigs.length > 0 && (
              <div className="sigs">
                {sigs.map((l) => (
                  <code key={l.id} className="sig">
                    {b.signature[l.id]}
                  </code>
                ))}
              </div>
            )}
            {b.hints.length > 0 && (
              <div className="hints">
                <div className="hints-head">
                  <span className="hints-title">hints</span>
                </div>
                <ul className="hint-list">
                  {b.hints.map((h, hi) => (
                    <li key={hi}>{h}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        );
      }
      case "mcq":
      case "mscq":
        return (
          <QuizBlock
            key={`${courseId}/${lessonId}/${i}`}
            courseId={courseId}
            lessonId={lessonId}
            blockId={i}
            block={b as QuizBlockType}
            solved={solvedBlocks.includes(i)}
            onSolved={(lessonSolved) => onQuizSolved(i, lessonSolved)}
          />
        );
      case "image": {
        const src = assetUrl(courseId, b.src);
        return (
          <figure key={i} className="block-image">
            <div className="block-image-wrap">
              <img
                ref={(el) => {
                  imgRefs.current[i] = el;
                }}
                src={src}
                alt={b.alt}
              />
              <button
                className="img-expand"
                onClick={() => {
                  const el = imgRefs.current[i];
                  if (!el) return;
                  setLightbox({
                    src,
                    alt: b.alt,
                    caption: b.caption,
                    w: el.naturalWidth || 0,
                    h: el.naturalHeight || 0,
                  });
                }}
                aria-label="view fullscreen"
                title="view fullscreen"
              >
                <PiArrowSquareOut size={15} />
              </button>
            </div>
            {b.caption && <figcaption>{b.caption}</figcaption>}
          </figure>
        );
      }
      case "flowchart":
        return <FlowchartBlock key={i} block={b} />;
      default:
        return null;
    }
  };

  const flow = p.blocks.filter((b) => b.type !== "code");

  const navRow = (
    <div className="lesson-nav">
      {p.prevLesson ? (
        <Link
          to={`/course/${courseId}/lessons/${p.prevLesson.id}`}
          className="ghost"
          title={p.prevLesson.title}
        >
          <PiArrowLeft size={14} /> previous
        </Link>
      ) : (
        <span className="ghost disabled" aria-disabled="true">
          <PiArrowLeft size={14} /> previous
        </span>
      )}
      <span className="nav-count">
        {p.lessonIndex + 1} / {p.lessonCount}
      </span>
      {p.nextLesson ? (
        <Link
          to={`/course/${courseId}/lessons/${p.nextLesson.id}`}
          className="ghost"
          title={p.nextLesson.title}
        >
          next <PiArrowRight size={14} />
        </Link>
      ) : (
        <span className="ghost disabled" aria-disabled="true">
          next <PiArrowRight size={14} />
        </span>
      )}
    </div>
  );

  // Only content-only lessons (no exercise, no quizzes) get the read UI —
  // graded lessons are solved by their graded blocks; the server rejects both
  // read-marking and unread-marking them.
  const readActions = !hasGradedBlocks && (
    <div className="read-actions">
      {p.progress.solved ? (
        <>
          <span className="read-done">
            <PiCheck size={14} /> read
          </span>
          <button
            className="ghost read-undo"
            onClick={markUnread}
            disabled={busy}
            title="mark this lesson as unread"
          >
            <PiArrowCounterClockwise size={13} />
            {busy ? "clearing…" : "mark as unread"}
          </button>
        </>
      ) : (
        <button className="btn submit" onClick={markRead} disabled={busy}>
          <PiCheck size={14} /> {busy ? "marking…" : "mark as read"}
        </button>
      )}
    </div>
  );

  return (
    <div
      className={`lesson-page ${codeBlock ? "lesson-page-pw" : ""} ${zen && codeBlock ? "lesson-page-zen" : ""} ${
        !codeBlock ? "lesson-page-centered" : ""
      } ${rail ? "rail-open" : ""} ${
        /* Content-only + zen centre the reading column, so the rail must not
           push it: the panel narrows to fit the page margin instead (CSS).
           Split mode keeps the one-sided reserve — the editor owns the right. */
        rail && !codeBlock ? "rail-centered" : ""
      } ${railAnim ? "rail-anim" : ""}`}
      ref={pageRef}
    >
      <StickyNotes courseId={courseId} lessonId={lessonId} addTick={stickyTick} />
      {codeBlock ? (
        <div className="pw-head">
          <Link to={`/course/${courseId}`} className="back" title="back to the course">
            <PiArrowLeft size={14} /> course
          </Link>
          <span className="pw-head-sep">/</span>
          <h1 className="pw-title" title={p.title}>
            <span className="pw-title-n">{String(p.lessonIndex + 1).padStart(2, "0")}</span>
            {p.title}
          </h1>
          <span className={`pw-diff diff-${p.difficulty}`}>{p.difficulty}</span>
          {p.progress.solved && (
            <span className="solved-badge">
              <Mascot state="correct" size={12} className="mascot-ok" />
              solved
            </span>
          )}
          <div className="pw-head-actions">
            <button
              className={`ghost rail-btn ${rail ? "on" : ""}`}
              onClick={() => setRailOpen(!rail)}
              title={rail ? "hide lesson list" : "show lesson list"}
              aria-expanded={rail}
              aria-controls="lesson-rail"
            >
              <PiSidebarSimple size={15} /> lessons
            </button>
            <button className="ghost" onClick={() => setStickyTick((t) => t + 1)} title="add sticky note">
              <PiPushPin size={15} /> sticky
            </button>
            <button className={`ghost ${zen ? "on" : ""}`} onClick={toggleZen} title={zen ? "exit zen mode" : "zen mode: just the editor"}>
              <PiRows size={15} /> {zen ? "exit" : "zen"}
            </button>
            <span className="pw-head-div" />
            {p.prevLesson ? (
              <Link to={`/course/${courseId}/lessons/${p.prevLesson.id}`} className="pw-step" title={`previous: ${p.prevLesson.title}`}>
                <PiArrowLeft size={14} />
              </Link>
            ) : (
              <span className="pw-step disabled"><PiArrowLeft size={14} /></span>
            )}
            <span className="pw-count">{p.lessonIndex + 1}/{p.lessonCount}</span>
            {p.nextLesson ? (
              <Link to={`/course/${courseId}/lessons/${p.nextLesson.id}`} className="pw-step" title={`next: ${p.nextLesson.title}`}>
                <PiArrowRight size={14} />
              </Link>
            ) : (
              <span className="pw-step disabled"><PiArrowRight size={14} /></span>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className={`lesson-head-top ${headHidden ? "head-hidden" : ""}`}>
            <Link to={`/course/${courseId}`} className="back">
              <PiArrowLeft size={14} /> course
            </Link>
            <div className="lesson-head-actions">
              <button
                className={`ghost rail-btn ${rail ? "on" : ""}`}
                onClick={() => setRailOpen(!rail)}
                title={rail ? "hide lesson list" : "show lesson list"}
                aria-expanded={rail}
                aria-controls="lesson-rail"
              >
                <PiSidebarSimple size={15} /> lessons
              </button>
              <button className="ghost" onClick={() => setStickyTick((t) => t + 1)} title="add sticky note">
                <PiPushPin size={15} /> sticky
              </button>
            </div>
          </div>
          <div className="lesson-head">
            <div className="lesson-head-title-row">
              <h1 className="lesson-head-title">{p.title}</h1>
              {p.progress.solved && (
                <span className="solved-badge">
                  <Mascot state="correct" size={12} className="mascot-ok" />
                  {hasGradedBlocks ? "completed" : "read"}
                </span>
              )}
            </div>
          </div>
        </>
      )}

      {rail && (
        <LessonRail
          courseId={courseId}
          lessonId={lessonId}
          refreshKey={progressTick}
          onClose={() => setRailOpen(false)}
        />
      )}

      {codeBlock ? (
        <CodeWorkbench
          key={`${courseId}/${lessonId}/${zen ? "zen" : "wb"}`}
          courseId={courseId}
          lessonId={lessonId}
          block={codeBlock}
          lastLanguage={p.lastLanguage}
          lessonSlot={
            <div className="pw-lesson">
              {flow.map(renderBlock)}
              {navRow}
            </div>
          }
          hasLesson={flow.length > 0}
          nextLesson={p.nextLesson}
          solved={p.progress.solved}
          hasAttempted={p.progress.attemptCount > 0}
          zen={zen}
          meta={{
            title: p.title,
            difficulty: p.difficulty,
            tags: p.tags,
            index: p.lessonIndex + 1,
            count: p.lessonCount,
            solved: p.progress.solved,
          }}
          onAccepted={() =>
            setLesson((prev) =>
              prev ? { ...prev, progress: { ...prev.progress, solved: true } } : prev
            )
          }
        />
      ) : (
        <div className="zen-body">
          <div className="zen-content">
            {p.blocks.map(renderBlock)}
            {readActions}
            {error && <div className="form-error">{error}</div>}
            {navRow}
          </div>
        </div>
      )}

      <Lightbox
        open={lightbox !== null}
        onClose={() => setLightbox(null)}
        label={lightbox?.caption ?? lightbox?.alt}
        contentW={lightbox?.w}
        contentH={lightbox?.h}
      >
        {(s) =>
          lightbox && (
            <img
              className="lightbox-img"
              src={lightbox.src}
              alt={lightbox.alt}
              width={lightbox.w * s}
              height={lightbox.h * s}
            />
          )
        }
      </Lightbox>
    </div>
  );
}
