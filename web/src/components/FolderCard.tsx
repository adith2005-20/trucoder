import { Link } from "react-router-dom";
import { PiArrowRight } from "react-icons/pi";
import type { FolderSummary } from "../types";

const paperColors = ["pink", "yellow", "blue", "purple", "green", "orange"] as const;

function colorForFolder(id: string) {
  let hash = 0;
  for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return paperColors[Math.abs(hash) % paperColors.length];
}

/** A compact file folder. The back sheet forms the raised tab; the front
 *  sheet overlaps it to make one clear silhouette. Pastel stock matches the
 *  sticky notes. High-contrast text keeps the folder readable on every theme. */
export default function FolderCard({ folder }: { folder: FolderSummary }) {
  const pct = folder.lessonCount
    ? Math.round((folder.solved / folder.lessonCount) * 100)
    : 0;

  return (
    <Link
      to={`/folder/${folder.id}`}
      className="folder-card"
      data-color={colorForFolder(folder.id)}
    >
      <span className="folder-back" aria-hidden="true">
        <span className="folder-tab-label">
          {folder.courseCount} {folder.courseCount === 1 ? "course" : "courses"}
        </span>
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
