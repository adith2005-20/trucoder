import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { PiArrowLeft, PiBookOpen, PiCheck, PiCaretRight, PiMagnifyingGlass, PiX } from "react-icons/pi";
import { api } from "../api";
import { useDocumentTitle } from "../title";
import type { CourseDetail, Difficulty } from "../types";
import Loader from "./Loader";
import Markdown from "./Markdown";

const DIFF_LABEL: Record<Difficulty, string> = {
  beginner: "beginner",
  easy: "easy",
  medium: "medium",
  hard: "hard",
};

const ago = (iso: string | null) => {
  if (!iso) return "";
  // sqlite datetime('now') is UTC without a zone marker
  const t = new Date(iso.includes("T") ? iso : iso.replace(" ", "T") + "Z").getTime();
  const s = Math.max(1, Math.round((Date.now() - t) / 1000));
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

type Status = "all" | "todo" | "solved";

export default function CourseDashboard() {
  const { courseId = "" } = useParams();
  const [course, setCourse] = useState<CourseDetail | null>(null);
  useDocumentTitle(course?.title);
  // Filters live in the URL so the command palette (and a shared link) can
  // open this page pre-filtered.
  const [sp, setSp] = useSearchParams();
  const q = sp.get("q") ?? "";
  const status = (sp.get("status") as Status) || "all";
  const diff = sp.get("diff") ?? "";
  const sort = sp.get("sort") === "recent" ? "recent" : "order";
  const setParam = (k: string, v: string) =>
    setSp(
      (prev) => {
        const n = new URLSearchParams(prev);
        if (v && v !== "all") n.set(k, v);
        else n.delete(k);
        return n;
      },
      { replace: true }
    );

  useEffect(() => {
    api.course(courseId).then(setCourse);
  }, [courseId]);

  const shown = useMemo(() => {
    if (!course) return [];
    const needle = q.trim().toLowerCase();
    const rows = course.lessons.filter(
      (l) =>
        (status === "all" || (status === "solved") === l.solved) &&
        (!diff || l.difficulty === diff) &&
        (!needle || l.title.toLowerCase().includes(needle) || l.tags.some((t) => t.toLowerCase().includes(needle)))
    );
    if (sort === "recent")
      rows.sort((a, b) => (b.lastAttemptAt ?? "").localeCompare(a.lastAttemptAt ?? ""));
    return rows;
  }, [course, q, status, diff, sort]);

  if (!course) return <Loader />;

  const diffs = (["beginner", "easy", "medium", "hard"] as Difficulty[]).filter((d) =>
    course.lessons.some((l) => l.difficulty === d)
  );
  const nextUp = course.lessons.find((l) => !l.solved);
  const filtered = q || status !== "all" || diff;

  const done = course.lessons.filter((l) => l.solved).length;
  const pct = course.lessons.length ? Math.round((done / course.lessons.length) * 100) : 0;

  return (
    <div className="page">
      {course.folder && course.folderTitle ? (
        <nav className="crumb">
          <Link to="/" className="crumb-link">
            <PiArrowLeft size={13} /> all courses
          </Link>
          <span className="crumb-sep" aria-hidden="true">/</span>
          <Link to={`/folder/${course.folder}`} className="crumb-link">
            {course.folderTitle}
          </Link>
        </nav>
      ) : (
        <Link to="/" className="back">
          <PiArrowLeft size={14} /> all courses
        </Link>
      )}

      <header className="course-head">
        <h1>{course.title}</h1>
        <p className="muted">{course.description}</p>
      </header>

      <div className="progress">
        <div className="progress-label">
          <span>
            {done} of {course.lessons.length} lessons
          </span>
          <span className="muted">{pct}%</span>
        </div>
        <div className="progress-track">
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="plist-bar">
        <label className="plist-search">
          <PiMagnifyingGlass size={14} />
          <input
            id="plist-q"
            value={q}
            onChange={(e) => setParam("q", e.target.value)}
            placeholder="filter by title or tag"
            spellCheck={false}
          />
          {q && (
            <button className="ghost" onClick={() => setParam("q", "")} aria-label="clear filter">
              <PiX size={12} />
            </button>
          )}
        </label>
        <div className="plist-chips" role="group" aria-label="status">
          {(["all", "todo", "solved"] as Status[]).map((st) => (
            <button key={st} className={`plist-chip ${status === st ? "on" : ""}`} onClick={() => setParam("status", st)}>
              {st}
            </button>
          ))}
        </div>
        {diffs.length > 1 && (
          <div className="plist-chips" role="group" aria-label="difficulty">
            {diffs.map((d) => (
              <button key={d} className={`plist-chip d-${d} ${diff === d ? "on" : ""}`} onClick={() => setParam("diff", diff === d ? "" : d)}>
                {d}
              </button>
            ))}
          </div>
        )}
        <button
          className={`plist-chip sort ${sort === "recent" ? "on" : ""}`}
          onClick={() => setParam("sort", sort === "recent" ? "" : "recent")}
          title="sort by last attempt"
        >
          recent
        </button>
      </div>
      {filtered && (
        <div className="plist-count">
          {shown.length} of {course.lessons.length} lessons
          <button className="pw-link" onClick={() => setSp({}, { replace: true })}>
            clear filters
          </button>
        </div>
      )}

      {shown.length === 0 ? (
        <div className="empty">
          <div className="empty-title">nothing matches</div>
          <p className="muted">try a different filter, or clear them to see the whole course.</p>
        </div>
      ) : (
        <ol className="roadmap">
          {shown.map((l) => (
            <li key={l.id}>
              <Link to={`/course/${course.id}/lessons/${l.id}`} className={`lesson-row ${nextUp?.id === l.id && !filtered ? "next-up" : ""}`}>
                <span className={`lesson-state ${l.solved ? "done" : ""}`}>
                  {l.solved ? (
                    <PiCheck size={16} />
                  ) : l.hasExercise ? (
                    String(l.order).padStart(2, "0")
                  ) : (
                    <PiBookOpen size={15} />
                  )}
                </span>
                <span className="lesson-info">
                  <span className="lesson-title">{l.title}</span>
                  <span className="lesson-tags">
                    {!l.hasExercise && <span className="tag">reading</span>}
                    {l.tags.map((t) => (
                      <span key={t} className="tag">
                        {t}
                      </span>
                    ))}
                  </span>
                </span>
                <span className="lesson-activity">
                  {nextUp?.id === l.id && !filtered && <span className="next-pill">up next</span>}
                  {l.attemptCount > 0 && (
                    <span>
                      {l.attemptCount} {l.attemptCount === 1 ? "attempt" : "attempts"}
                      {l.lastAttemptAt && ` · ${ago(l.lastAttemptAt)}`}
                    </span>
                  )}
                </span>
                <span className={`diff diff-${l.difficulty}`}>{DIFF_LABEL[l.difficulty]}</span>
                <PiCaretRight size={14} className="row-arrow" />
              </Link>
            </li>
          ))}
        </ol>
      )}
      {course.body && (
        <details className="syllabus-fold">
          <summary>about this course</summary>
          <div className="syllabus">
            <Markdown>{course.body}</Markdown>
          </div>
        </details>
      )}
    </div>
  );
}
