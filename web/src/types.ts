export type Lang = "java" | "javascript" | "python" | "cpp";
export type Difficulty = "beginner" | "easy" | "medium" | "hard";

export interface CourseSummary {
  id: string;
  title: string;
  description: string;
  difficultyLevels: string[];
  lessonCount: number;
  solved: number;
  /** First unsolved lesson (by order). */
  nextLesson: { id: string; title: string } | null;
  body: string;
  /** Folder id this course belongs to, or null when it sits in the index
   *  root. Folders are metadata only — see FolderSummary. */
  folder: string | null;
}

/** A folder groups courses on the index (courses set `folder: <id>` in their
 *  course.mdx). Counters are computed server-side from the courses the user
 *  can actually see. */
export interface FolderSummary {
  id: string;
  title: string;
  description: string;
  order: number;
  courseCount: number;
  lessonCount: number;
  solved: number;
}

/** A folder as it arrives on the course detail — enough for a breadcrumb. */
export interface FolderRef {
  id: string;
  title: string;
}

/** "Continue where you left off" — most recently active course, first
 *  unsolved lesson at/after the last visited one. Null when nothing to do. */
export interface ContinueTarget {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
  difficulty: Difficulty | null;
  lessonIndex: number | null;
  lessonCount: number;
  hasExercise: boolean;
  attemptCount: number;
  /** The learner has saved code for this lesson. */
  hasCode: boolean;
  lastVerdict: "accepted" | "wrong" | "error" | "timeout" | null;
  publicPassed: number | null;
  publicTotal: number | null;
}

export interface LessonMeta {
  id: string;
  title: string;
  difficulty: Difficulty;
  order: number;
  tags: string[];
  hasExercise: boolean;
  solved: boolean;
  attemptCount: number;
  /** ISO timestamp of the last run/submit, or null if never attempted. */
  lastAttemptAt: string | null;
}

export interface CourseDetail {
  id: string;
  title: string;
  description: string;
  difficultyLevels: string[];
  body: string;
  lessons: LessonMeta[];
  /** Folder id this course belongs to, or null for a root-level course. */
  folder: string | null;
  /** Display title of that folder (null when the course is in the root). */
  folderTitle: string | null;
}

export interface PublicTestCase {
  name: string;
  args: unknown[];
  expected: string;
}

export interface CodeBlock {
  type: "code";
  task: string;
  languages: Lang[];
  signature: Partial<Record<Lang, string>>;
  starterCode: Partial<Record<Lang, string>>;
  publicTests: PublicTestCase[];
  timeLimitMs: number;
  hints: string[];
  /** "function" (default) | "module" — module exercises run a real backend
   *  file against a visible node:test suite. */
  mode?: "function" | "module";
  /** Present when mode === "module". */
  module?: {
    entry: string;
    language: "javascript" | "typescript";
    testsFile: string;
    /** Canned preview text shown when all tests pass (fallback to output). */
    preview?: string;
  };
}

export interface MarkdownBlock {
  type: "markdown";
  content: string;
}

export interface McqBlock {
  type: "mcq";
  prompt: string;
  options: string[];
  explanation: string;
}

export interface MscqBlock {
  type: "mscq";
  prompt: string;
  options: string[];
  explanation: string;
}

export interface ImageBlock {
  type: "image";
  src: string;
  alt: string;
  caption?: string;
}

export interface FlowEdge {
  from: number;
  to: number;
  label?: string;
}
export interface FlowchartBlock {
  type: "flowchart";
  title?: string;
  nodes: string[];
  edges: FlowEdge[];
}

export type QuizBlock = McqBlock | MscqBlock;
export type Block =
  | CodeBlock
  | MarkdownBlock
  | McqBlock
  | MscqBlock
  | ImageBlock
  | FlowchartBlock;

export interface Lesson {
  id: string;
  courseId: string;
  title: string;
  difficulty: Difficulty;
  order: number;
  tags: string[];
  hasExercise: boolean;
  blocks: Block[];
  /** Indices of quiz blocks the user has already answered correctly. */
  solvedBlocks: number[];
  progress: { solved: boolean; attemptCount: number };
  lastCode: string | null;
  lastLanguage: Lang | null;
  prevLesson: { id: string; title: string } | null;
  nextLesson: { id: string; title: string } | null;
  lessonIndex: number;
  lessonCount: number;
}

export interface TestResult {
  name: string;
  passed: boolean;
  /** solve() wall time for this case in ms (driver-measured). */
  ms?: number;
  expected?: string;
  actual?: string;
  error?: string;
}

export interface RunResult {
  publicTests: TestResult[];
  slowestMs?: number;
  compileError?: string;
  /** Module exercises: the test suite's stdout (output preview). */
  output?: string;
}

export interface CustomTestResult {
  passed: boolean;
  /** Compact-JSON-normalized expected value the code was compared against. */
  expected?: string;
  /** The value solve() actually returned (compact JSON). */
  actual?: string;
  error?: string;
}

export interface SubmitResult {
  verdict: "accepted" | "wrong" | "error" | "timeout";
  slowestMs?: number;
  publicTests: TestResult[];
  privatePassed: number;
  privateTotal: number;
  compileError?: string;
  /** Module exercises: the test suite's stdout (output preview). */
  output?: string;
  error?: string;
}

export interface AnswerResult {
  correct: boolean;
  explanation: string;
  lessonSolved: boolean;
}

export interface User {
  id: number;
  username: string;
  /** True for the owner account (seeded from OWNER_USERNAME) — unlocks /admin. */
  isOwner?: boolean;
}

// ---- attempt history ----
export interface SubmissionSummary {
  id: number;
  verdict: "accepted" | "wrong" | "error" | "timeout";
  language: string;
  code: string;
  publicPassed: number;
  publicTotal: number;
  privatePassed: number;
  privateTotal: number;
  createdAt: string;
}

// ---- sticky notes ----
export interface StickyNote {
  id: number;
  x: number;
  y: number;
  /** 'auto' resolves to a theme-derived pastel; otherwise a palette id. */
  color: string;
  text: string;
  updatedAt: string;
}

// ---- content search (command palette) ----
export interface SearchEntry {
  courseId: string;
  /** Course title, so palette results can be grouped by course. */
  courseTitle: string;
  /** Folder id the course belongs to (null for root courses). */
  folder: string | null;
  lessonId: string;
  title: string;
  words: string[];
}

// ---- admin stats ----
export interface AdminStats {
  users: { id: number; username: string; created_at: string }[];
  courses: {
    id: string;
    title: string;
    lessons: {
      id: string;
      title: string;
      hasExercise: boolean;
      solvedUsers: number;
      submissions: number;
    }[];
  }[];
  totals: { users: number; submissions: number; attempts: number };
  loadErrors: Record<string, string>;
}

// ---- admin course visibility ----
/** One user's row in the access matrix (every course, default visible). */
export interface AdminUserVisibility {
  id: number;
  username: string;
  isOwner: boolean;
  courses: { courseId: string; visible: boolean }[];
}
