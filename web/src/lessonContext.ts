/** Handlers the lesson page exposes to site-wide shortcuts and the command
 *  palette. App registers the shortcuts/commands ONCE and reads this object at
 *  call time, so there are no stale closures and nothing lingers after the
 *  lesson page unmounts (every `when`/`available` checks `lessonCtx()`). */
export interface LessonCtx {
  toggleZen?: () => void;
  prevLesson?: () => void;
  nextLesson?: () => void;
  run?: () => void;
  submit?: () => void;
  toggleConsole?: () => void;
  cycleTab?: () => void;
  revealHint?: () => void;
  toggleInterview?: () => void;
  interviewOn?: () => boolean;
}

let ctx: LessonCtx | null = null;

export function lessonCtx(): LessonCtx | null {
  return ctx;
}

/** Merge handlers in; returns a disposer that removes exactly those keys. */
export function provideLessonCtx(part: LessonCtx): () => void {
  ctx = { ...(ctx ?? {}), ...part };
  const keys = Object.keys(part) as (keyof LessonCtx)[];
  return () => {
    if (!ctx) return;
    const next = { ...ctx };
    for (const k of keys) if (next[k] === part[k]) delete next[k];
    ctx = Object.keys(next).length ? next : null;
  };
}
