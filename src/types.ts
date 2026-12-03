export type SubjectId = 'chemistry' | 'specialist' | 'latin' | 'english';

export const RESOURCE_TYPES = [
  'exam',
  'report',
  'solutions',
  'formula',
  'sample',
  'nht',
  'studydesign',
] as const;
export type ResourceType = (typeof RESOURCE_TYPES)[number];

export type DesignClass = 'current' | 'previous' | 'unverified';
export type VerificationStatus = 'not-checked' | 'verified' | 'partial' | 'needs-recheck';
export type DownloadStatus = 'not-downloaded' | 'downloaded' | 'printed';
export type ReviewStatus = 'unreviewed' | 'in-progress' | 'reviewed';

interface Base {
  id: string;
  createdAt: string; // ISO
  updatedAt: string; // ISO – used for sync merging
}

export interface Resource extends Base {
  subject: SubjectId;
  type: ResourceType;
  title: string;
  year: number | null;
  examNumber: string; // e.g. "Exam 1", "Exam 2", "" (free text)
  sourceUrl: string;
  localFileRef: string;
  downloadStatus: DownloadStatus;
  reviewStatus: ReviewStatus;
  topicTags: string[];
  skillTags: string[];
  notes: string;
  // Study-design verification
  designClass: DesignClass;
  sourcePublicationDate: string; // YYYY-MM-DD or ''
  verificationDate: string; // YYYY-MM-DD or ''
  verificationStatus: VerificationStatus;
  alignmentNotes: string;
  practiceCompleted: boolean;
  practiceScore: string; // free text e.g. "62/80"
}

export type AttemptResult = 'correct' | 'partial' | 'incorrect';

export interface Attempt {
  id: string;
  date: string; // YYYY-MM-DD
  result: AttemptResult;
  errorCategories: string[];
  minutes: number | null;
  note: string;
}

export interface Question extends Base {
  subject: SubjectId;
  topic: string;
  source: string;
  year: number | null;
  questionNumber: string;
  resourceId: string; // optional link to a Resource ('' if none)
  difficulty: 1 | 2 | 3 | 4 | 5;
  marks: number | null;
  attempts: Attempt[];
  correctiveNotes: string;
  nextRevision: string; // YYYY-MM-DD or ''
}

export interface Topic extends Base {
  subject: SubjectId;
  unit: string; // e.g. "Unit 3 AOS 1"
  name: string;
  confidence: number; // 0..100 self-rated
  covered: boolean; // taught / learnt at least once
}

export type TaskKind = 'daily' | 'weekly' | 'revision' | 'other';

export interface StudyTask extends Base {
  title: string;
  subject: SubjectId | '';
  topic: string;
  kind: TaskKind;
  dueDate: string; // YYYY-MM-DD
  minutes: number | null;
  done: boolean;
  completedAt: string;
}

export interface StudyDesignInfo {
  subject: SubjectId;
  label: string; // e.g. "Units 3 & 4 from 2024"
  currentFromYear: number; // first exam year under current design
  notes: string;
  sourceUrl: string;
  verifiedOn: string;
}

export interface Settings {
  studentName: string;
  examYear: number;
  dailyMinutesTarget: number;
  errorCategories: string[];
  studyDesigns: StudyDesignInfo[];
  updatedAt: string;
}

export type CollectionKey = 'resources' | 'questions' | 'topics' | 'tasks';

export interface AppData {
  schemaVersion: 1;
  resources: Resource[];
  questions: Question[];
  topics: Topic[];
  tasks: StudyTask[];
  settings: Settings;
  /** Tombstones: id -> ISO deletion time, so deletions survive sync merges. */
  deleted: Record<string, string>;
}
