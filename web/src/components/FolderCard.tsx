import { Link } from "react-router-dom";
import { PiArrowRight, PiCheck } from "react-icons/pi";
import type { CourseSummary, FolderSummary } from "../types";

/** One segment per course, as wide as the course is long, filled by how much
 *  of it is solved. Shows WHERE the progress is, which a single bar cannot. */
export function SegmentBar({ courses, label }: { courses: CourseSummary[]; label: string }) {
  return (
    <span className="seg-bar" role="img" aria-label={label}>
      {courses.map((c) => {
        const pct = c.lessonCount ? (c.solved / c.lessonCount) * 100 : 0;
        return (
          <span
            key={c.id}
            className={`seg ${pct >= 100 ? "full" : ""}`}
            style={{ flexGrow: Math.max(c.lessonCount, 4) }}
            title={`${c.title}: ${c.solved}/${c.lessonCount}`}
          >
            <span style={{ width: `${pct}%` }} />
          </span>
        );
      })}
    </span>
  );
}

/** A dossier: a real folder tab, loose sheets behind the front panel, the
 *  courses it holds, and a direct resume link. The whole card opens the folder;
 *  the resume link sits above the card's hit area so it can go straight to the
 *  next lesson. Hover fans the sheets out. */
export default function FolderCard({
  folder,
  courses,
  index,
}: {
  folder: FolderSummary;
  courses: CourseSummary[];
  index: number;
}) {
  const pct = folder.lessonCount ? Math.round((folder.solved / folder.lessonCount) * 100) : 0;
  const complete = folder.lessonCount > 0 && folder.solved >= folder.lessonCount;
  const started = folder.solved > 0;
  // resume: the course you are partway through, else the first with something left
  const target =
    courses.find((c) => c.solved > 0 && c.nextLesson) ?? courses.find((c) => c.nextLesson);
  const shown = courses.slice(0, 3);
  const more = courses.length - shown.length;

  return (
    <article className={`dossier ${complete ? "is-complete" : ""} ${started ? "is-started" : ""}`}>
      <span className="dossier-sheet s2" aria-hidden="true" />
      <span className="dossier-sheet s1" aria-hidden="true" />
      <div className="dossier-fold">
      <span className="dossier-tab">
        <span className="dossier-no">{String(index + 1).padStart(2, "0")}</span>
        {folder.courseCount} {folder.courseCount === 1 ? "course" : "courses"}
      </span>
      <div className="dossier-front">
        <Link to={`/folder/${folder.id}`} className="dossier-hit" aria-label={`open ${folder.title}`} />
        <h3 className="dossier-title">{folder.title}</h3>
        <p className="dossier-desc">{folder.description}</p>

        <ul className="dossier-list">
          {shown.map((c) => (
            <li key={c.id}>
              <span className="dossier-list-title">{c.title}</span>
              <span className="dossier-list-n">
                {c.solved >= c.lessonCount && c.lessonCount > 0 ? <PiCheck size={12} /> : `${c.solved}/${c.lessonCount}`}
              </span>
            </li>
          ))}
          {more > 0 && <li className="dossier-more">+ {more} more</li>}
        </ul>

        <div className="dossier-foot">
          <SegmentBar courses={courses} label={`${folder.title}: ${pct}% done`} />
          <div className="dossier-foot-row">
            <span className="dossier-stat">
              <b>{pct}%</b> · {folder.solved}/{folder.lessonCount} lessons
            </span>
            {target?.nextLesson ? (
              <Link to={`/course/${target.id}/lessons/${target.nextLesson.id}`} className="dossier-go" title={`${target.title}: ${target.nextLesson.title}`}>
                {started ? "resume" : "start"} <PiArrowRight size={13} />
              </Link>
            ) : (
              <span className="dossier-done">
                <PiCheck size={13} /> complete
              </span>
            )}
          </div>
        </div>
      </div>
      </div>
    </article>
  );
}
