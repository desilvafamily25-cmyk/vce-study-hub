import type {
  AppData,
  DesignClass,
  ResourceType,
  Settings,
  StudyDesignInfo,
  SubjectId,
  Topic,
  VerificationStatus,
  DownloadStatus,
  ReviewStatus,
  TaskKind,
} from '../types';
import { nowIso, uid } from '../lib/util';

export const SUBJECTS: { id: SubjectId; name: string; short: string; color: string; examParts: string[] }[] = [
  { id: 'chemistry', name: 'Chemistry', short: 'Chem', color: '#0f766e', examParts: [''] },
  { id: 'specialist', name: 'Specialist Mathematics', short: 'Spec', color: '#4338ca', examParts: ['Exam 1', 'Exam 2'] },
  { id: 'latin', name: 'Latin', short: 'Latin', color: '#9a3412', examParts: [''] },
  { id: 'english', name: 'English', short: 'Eng', color: '#be185d', examParts: [''] },
];

export const subjectName = (id: SubjectId | '') => SUBJECTS.find((s) => s.id === id)?.name ?? '—';
export const subjectColor = (id: SubjectId | '') => SUBJECTS.find((s) => s.id === id)?.color ?? '#64748b';

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  exam: 'Examination paper',
  report: 'Examination report',
  solutions: 'Answers & solutions',
  formula: 'Formula sheet / data book',
  sample: 'Sample examination',
  nht: 'NHT examination',
  studydesign: 'Study design',
};

export const DESIGN_CLASS_LABELS: Record<DesignClass, string> = {
  current: 'Current design',
  previous: 'Previous design',
  unverified: 'Unverified',
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  'not-checked': 'Not checked',
  verified: 'Verified',
  partial: 'Partially aligned',
  'needs-recheck': 'Needs re-check',
};

export const DOWNLOAD_LABELS: Record<DownloadStatus, string> = {
  'not-downloaded': 'Not downloaded',
  downloaded: 'Downloaded',
  printed: 'Printed',
};

export const REVIEW_LABELS: Record<ReviewStatus, string> = {
  unreviewed: 'Unreviewed',
  'in-progress': 'In progress',
  reviewed: 'Reviewed',
};

export const TASK_KIND_LABELS: Record<TaskKind, string> = {
  daily: 'Daily',
  weekly: 'Weekly',
  revision: 'Revision',
  other: 'Other',
};

export const DEFAULT_ERROR_CATEGORIES = [
  'Conceptual misunderstanding',
  'Careless / arithmetic slip',
  'Misread the question',
  'Incomplete working or explanation',
  'Formula / data recall',
  'Units or significant figures',
  'Time pressure',
  'Vocabulary (Latin)',
  'Grammar / syntax (Latin)',
  'Structure / argument (English)',
  'Use of evidence / quotation',
];

/**
 * Starting points only. Every value here is editable in Settings and should be
 * checked against the VCAA study page before relying on it.
 */
export const DEFAULT_STUDY_DESIGNS: StudyDesignInfo[] = [
  {
    subject: 'chemistry',
    label: 'Chemistry Units 3 & 4 – accredited from 2024',
    currentFromYear: 2024,
    notes: 'Units 3 & 4 revised from 2024. Updated Chemistry Data Book issued Sept 2024 – check you are using the latest version.',
    sourceUrl: 'https://www.vcaa.vic.edu.au/curriculum/vce/vce-study-designs/chemistry',
    verifiedOn: '',
  },
  {
    subject: 'specialist',
    label: 'Specialist Mathematics – accredited from 2023',
    currentFromYear: 2023,
    notes: 'Exams from 2023 onward follow the current design. Earlier papers need question-by-question checking (e.g. logic & proof, statistics content changed).',
    sourceUrl: 'https://www.vcaa.vic.edu.au/curriculum/vce/vce-study-designs/mathematics',
    verifiedOn: '',
  },
  {
    subject: 'latin',
    label: 'Latin – accredited from 2022',
    currentFromYear: 2022,
    notes: 'Prescribed text list changes periodically (2023–2026 list). Check the prescribed text for your exam year. New answer books introduced 2024.',
    sourceUrl: 'https://www.vcaa.vic.edu.au/curriculum/vce/vce-study-designs/latin',
    verifiedOn: '',
  },
  {
    subject: 'english',
    label: 'English/EAL Units 3 & 4 – accredited from 2024',
    currentFromYear: 2024,
    notes: 'Exam structure changed from 2024 (Creating texts / frameworks of ideas). Pre-2024 papers are previous-design.',
    sourceUrl: 'https://www.vcaa.vic.edu.au/curriculum/vce/vce-study-designs/english-and-english-additional-language',
    verifiedOn: '',
  },
];

const TOPIC_SEED: Record<SubjectId, [string, string][]> = {
  chemistry: [
    ['Unit 3 AOS 1', 'Fuels: fossil fuels and biofuels'],
    ['Unit 3 AOS 1', 'Combustion, thermochemical equations and calorimetry'],
    ['Unit 3 AOS 1', 'Galvanic cells'],
    ['Unit 3 AOS 1', 'Fuel cells'],
    ['Unit 3 AOS 2', 'Rates of reaction'],
    ['Unit 3 AOS 2', 'Equilibrium and Le Chatelier’s principle'],
    ['Unit 3 AOS 2', 'Electrolysis and rechargeable cells'],
    ['Unit 3 AOS 2', 'Faraday’s laws and yield calculations'],
    ['Unit 4 AOS 1', 'Organic structure and IUPAC naming'],
    ['Unit 4 AOS 1', 'Organic reactions and synthetic pathways'],
    ['Unit 4 AOS 1', 'Atom economy, yield and green chemistry'],
    ['Unit 4 AOS 2', 'Laboratory analysis (titration, distillation, melting point)'],
    ['Unit 4 AOS 2', 'Instrumental analysis (MS, IR, NMR, HPLC)'],
    ['Unit 4 AOS 2', 'Food chemistry: carbohydrates, proteins, fats, vitamins'],
    ['Unit 4 AOS 2', 'Enzymes and medicinal chemistry'],
    ['Key science skills', 'Experimental design, error and data analysis'],
  ],
  specialist: [
    ['Discrete mathematics', 'Logic and proof'],
    ['Functions & graphs', 'Rational and reciprocal circular functions'],
    ['Algebra', 'Complex numbers (polar form, roots, regions)'],
    ['Calculus', 'Differentiation techniques and implicit differentiation'],
    ['Calculus', 'Integration techniques'],
    ['Calculus', 'Applications: volumes, arc length, surface area'],
    ['Calculus', 'Differential equations and Euler’s method'],
    ['Calculus', 'Kinematics and related rates'],
    ['Vectors', 'Vectors in 3D, lines and planes'],
    ['Vectors', 'Vector calculus and motion'],
    ['Statistics', 'Linear combinations of random variables'],
    ['Statistics', 'Sample means, confidence intervals'],
    ['Statistics', 'Hypothesis testing'],
  ],
  latin: [
    ['Language', 'Unseen translation (prose)'],
    ['Language', 'Vocabulary'],
    ['Language', 'Grammar and syntax'],
    ['Prescribed text', 'Prescribed text translation'],
    ['Prescribed text', 'Comprehension and analysis of prescribed text'],
    ['Prescribed text', 'Literary techniques and style'],
    ['Prescribed text', 'Scansion and metre'],
    ['Context', 'Historical and cultural context'],
  ],
  english: [
    ['Unit 3 AOS 1', 'Reading and responding to texts – Text 1'],
    ['Unit 4 AOS 1', 'Reading and responding to texts – Text 2'],
    ['Unit 3 AOS 2', 'Creating texts – Framework of ideas'],
    ['Unit 4 AOS 2', 'Analysing argument'],
    ['Skills', 'Analytical essay structure and use of evidence'],
    ['Skills', 'Language analysis vocabulary'],
    ['Skills', 'Timed writing and planning'],
  ],
};

export function seedTopics(): Topic[] {
  const t = nowIso();
  return (Object.keys(TOPIC_SEED) as SubjectId[]).flatMap((subject) =>
    TOPIC_SEED[subject].map(([unit, name]) => ({
      id: uid(),
      createdAt: t,
      updatedAt: t,
      subject,
      unit,
      name,
      confidence: 0,
      covered: false,
    })),
  );
}

export function defaultSettings(): Settings {
  return {
    studentName: '',
    examYear: new Date().getFullYear() + (new Date().getMonth() >= 10 ? 1 : 0),
    dailyMinutesTarget: 120,
    errorCategories: [...DEFAULT_ERROR_CATEGORIES],
    studyDesigns: DEFAULT_STUDY_DESIGNS.map((d) => ({ ...d })),
    updatedAt: nowIso(),
  };
}

export function emptyData(): AppData {
  return {
    schemaVersion: 1,
    resources: [],
    questions: [],
    topics: seedTopics(),
    tasks: [],
    settings: defaultSettings(),
    deleted: {},
  };
}
