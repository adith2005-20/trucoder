import { Link } from "react-router-dom";
import { PiArrowRight } from "react-icons/pi";
import type { FolderSummary } from "../types";

/** A folder on the courses index — drawn as a CLOSED file folder, portrait
 *  like real folder stock. One silhouette, built the way layered paper is:
 *  a flat back sheet sits behind the body and peeks out as a tab on the
 *  top-right (photo reference) plus a lip below the body's bottom edge —
 *  nothing is clipped, so there are no seams. The white label window glued
 *  into the tab carries the course count, like the typed label on a real
 *  folder. The body carries the sticky-note material recipe: sheen, fiber
 *  weave, warm accent-tinted paper, the note's shadow stack.
 *
 *  Hover: the folder lifts, the label ring takes the accent, title shifts.
 *  Touch devices (hover: none) keep a faint lift so cards never read flat. */
export default function FolderCard({ folder }: { folder: FolderSummary }) {
  const pct = folder.lessonCount
    ? Math.round((folder.solved / folder.lessonCount) * 100)
    : 0;
  return (
    <Link to={`/folder/${folder.id}`} className="folder-card">
      <span className="folder-back" aria-hidden="true">
        <span className="folder-label">
          <span className="folder-label-count">
            {folder.courseCount} {folder.courseCount === 1 ? "course" : "courses"}
          </span>
        </span>
      </span>
      <span className="folder-body">
        <span className="folder-inner-label">
          <span className="folder-title">{folder.title}</span>
        </span>
        <span className="folder-desc">{folder.description}</span>
        <span className="folder-foot">
          <span className="progress-track-sm">
            <span className="progress-fill-sm" style={{ width: `${pct}%` }} />
          </span>
          <span className="course-card-meta">
            <span>
              {folder.solved}/{folder.lessonCount} lessons · {pct}%
            </span>
            <PiArrowRight size={14} />
          </span>
        </span>
      </span>
    </Link>
  );
}
