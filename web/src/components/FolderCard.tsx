import { Link } from "react-router-dom";
import { PiArrowRight } from "react-icons/pi";
import type { FolderSummary } from "../types";

/** Theme-native folder card. A thin folder outline and a small accent label
 *  hint at a dossier; the card itself uses the active theme surfaces. */
export default function FolderCard({ folder }: { folder: FolderSummary }) {
  const pct = folder.lessonCount
    ? Math.round((folder.solved / folder.lessonCount) * 100)
    : 0;

  return (
    <Link to={`/folder/${folder.id}`} className="folder-card">
      <svg className="folder-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path className="folder-outline-base" d="M1 19 H64 L73 2 H99 V99 H1 Z" />
        <path className="folder-outline-accent" d="M64 19 L73 2 H99" />
      </svg>
      <span className="folder-label">
        {folder.courseCount} {folder.courseCount === 1 ? "course" : "courses"}
      </span>
      <span className="folder-body">
        <span className="folder-title">{folder.title}</span>
        <span className="folder-desc">{folder.description}</span>
        <span className="folder-foot">
          <span
            className="folder-progress"
            role="progressbar"
            aria-label={`${folder.title} progress`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={pct}
          >
            <span style={{ width: `${pct}%` }} />
          </span>
          <span className="folder-meta">
            <span>{folder.solved}/{folder.lessonCount} lessons · {pct}%</span>
            <PiArrowRight size={15} aria-hidden="true" />
          </span>
        </span>
      </span>
    </Link>
  );
}
