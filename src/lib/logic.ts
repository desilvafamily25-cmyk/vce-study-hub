import type {
  AppData,
  Attempt,
  AttemptResult,
  CollectionKey,
  Question,
  Resource,
  Settings,
  StudyTask,
  SubjectId,
} from '../types';
import { addDays, daysBetween, nowIso, pct, today, uid } from './util';
import { SUBJECTS, subjectName } from '../data/seed';

/* ------------------------------------------------------------------ */
/* Question scoring & spaced revision                                  */
/* ------------------------------------------------------------------ */

export const RESULT_SCORE: Record<AttemptResult, number> = { correct: 1, partial: 0.5, incorrect: 0 };

/** Interval ladder (days) for consecutive correct answers. */
export const CORRECT_LADDER = [3, 7, 14, 30, 60];

export function sortedAttempts(q: Pick<Question, 'attempts'>): Attempt[] {
  return [...q.attempts].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Suggest the next revision date from attempt history.
 * - incorrect → tomorrow
 * - partial → in 3 days
 * - n consecutive correct → ladder[n-1] days
 */
export function suggestNextRevision(attempts: Attempt[]): string {
  if (attempts.length === 0) return '';
  const sorted = [...attempts].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted[sorted.length - 1];
  if (last.result === 'incorrect') return addDays(last.date, 1);
  if (last.result === 'partial') return addDays(last.date, 3);
  let streak = 0;
  for (let i = sorted.length - 1; i >= 0 && sorted[i].result === 'correct'; i--) streak++;
  const interval = CORRECT_LADDER[Math.min(streak, CORRECT_LADDER.length) - 1];
  return addDays(last.date, interval);
}

export function lastResult(q: Question): AttemptResult | null {
  const s = sortedAttempts(q);
  return s.length ? s[s.length - 1].result : null;
}

/** Recency-weighted mastery 0..1 (latest attempts count more). null = never attempted. */
export function mastery(attempts: Attempt[]): number | null {
  if (!attempts.length) return null;
  const s = [...attempts].sort((a, b) => a.date.localeCompare(b.date));
  let num = 0;
  let den = 0;
  s.forEach((a, i) => {
    const w = i + 1;
    num += RESULT_SCORE[a.result] * w;
    den += w;
  });
  return num / den;
}

export function isDue(q: Question, on = today()): boolean {
  return !!q.nextRevision && q.nextRevision <= on;
}

/* ------------------------------------------------------------------ */
/* Topic performance & weak topics                                     */
/* ------------------------------------------------------------------ */

export interface TopicPerf {
  subject: SubjectId;
  topic: string;
  questions: number;
  attempts: number;
  mastery: number | null; // 0..1
  confidence: number | null; // 0..100 from Topic record
  covered: boolean;
  weakness: number; // 0..100, higher = weaker
  reasons: string[];
}

const norm = (s: string) => s.trim().toLowerCase();

export function topicPerformance(data: AppData): TopicPerf[] {
  const map = new Map<string, TopicPerf & { _attempts: Attempt[] }>();
  const key = (s: SubjectId, t: string) => s + '::' + norm(t);

  for (const t of data.topics) {
    map.set(key(t.subject, t.name), {
      subject: t.subject,
      topic: t.name,
      questions: 0,
      attempts: 0,
      mastery: null,
      confidence: t.confidence,
      covered: t.covered,
      weakness: 0,
      reasons: [],
      _attempts: [],
    });
  }
  for (const q of data.questions) {
    if (!q.topic.trim()) continue;
    const k = key(q.subject, q.topic);
    let p = map.get(k);
    if (!p) {
      p = {
        subject: q.subject,
        topic: q.topic.trim(),
        questions: 0,
        attempts: 0,
        mastery: null,
        confidence: null,
        covered: true,
        weakness: 0,
        reasons: [],
        _attempts: [],
      };
      map.set(k, p);
    }
    p.questions++;
    p.attempts += q.attempts.length;
    p._attempts.push(...q.attempts);
  }

  return Array.from(map.values()).map(({ _attempts, ...p }) => {
    const m = mastery(_attempts);
    const reasons: string[] = [];
    // Blend measured performance (if any) with self-rated confidence.
    const parts: { v: number; w: number }[] = [];
    if (m !== null) {
      parts.push({ v: 1 - m, w: Math.min(_attempts.length, 5) });
      if (m < 0.6 && _attempts.length >= 2) reasons.push(`${Math.round(m * 100)}% recent accuracy`);
    }
    if (p.confidence !== null) {
      parts.push({ v: 1 - p.confidence / 100, w: 1.5 });
      if (p.confidence < 40 && p.covered) reasons.push(`self-rated ${p.confidence}%`);
    }
    if (!p.covered && _attempts.length === 0) reasons.push('not yet covered');
    const wsum = parts.reduce((a, b) => a + b.w, 0);
    const weakness = wsum ? Math.round((parts.reduce((a, b) => a + b.v * b.w, 0) / wsum) * 100) : 100;
    return { ...p, mastery: m, weakness, reasons };
  });
}

/** Topics that need attention: covered (or attempted) and weak. */
export function weakTopics(data: AppData, limit = 8): TopicPerf[] {
  return topicPerformance(data)
    .filter((p) => (p.covered || p.attempts > 0) && p.weakness >= 50)
    .sort((a, b) => b.weakness - a.weakness)
    .slice(0, limit);
}

export function subjectProgress(data: AppData, subject: SubjectId) {
  const topics = data.topics.filter((t) => t.subject === subject);
  const covered = topics.filter((t) => t.covered).length;
  const avgConf = topics.length ? Math.round(topics.reduce((a, t) => a + t.confidence, 0) / topics.length) : 0;
  const qs = data.questions.filter((q) => q.subject === subject);
  const allAttempts = qs.flatMap((q) => q.attempts);
  const m = mastery(allAttempts);
  const res = data.resources.filter((r) => r.subject === subject);
  return {
    topics: topics.length,
    covered,
    coveragePct: pct(covered, topics.length),
    avgConfidence: avgConf,
    questions: qs.length,
    attempts: allAttempts.length,
    accuracyPct: m === null ? null : Math.round(m * 100),
    resources: res.length,
    reviewedPct: pct(res.filter((r) => r.reviewStatus === 'reviewed').length, res.length),
  };
}

/* ------------------------------------------------------------------ */
/* Resources & study-design verification                               */
/* ------------------------------------------------------------------ */

export const PRACTICE_TYPES = new Set(['exam', 'sample', 'nht']);
const PRIORITY_TYPES = new Set(['exam', 'report', 'formula', 'sample', 'nht', 'solutions']);

/**
 * A hint only – never written into designClass automatically.
 * Returns what the year suggests so the student knows what to check.
 */
export function designHint(r: Resource, settings: Settings): string {
  if (r.designClass !== 'unverified') return '';
  const sd = settings.studyDesigns.find((d) => d.subject === r.subject);
  if (!sd || r.year === null) return 'Check publication against the study design.';
  if (r.year >= sd.currentFromYear)
    return `Year ≥ ${sd.currentFromYear}: likely current design – verify before relying on it.`;
  return `Year < ${sd.currentFromYear}: likely previous design – check question-by-question.`;
}

/** Lower number = higher priority. */
export function resourcePriority(r: Resource): number {
  let p = 50;
  if (r.designClass === 'current') p -= 30;
  else if (r.designClass === 'unverified') p -= 10;
  else p += 10;
  if (PRIORITY_TYPES.has(r.type)) p -= 10;
  if (r.type === 'exam' || r.type === 'report' || r.type === 'formula') p -= 5;
  if (r.reviewStatus !== 'reviewed') p -= 3;
  if (r.year) p -= Math.min(5, Math.max(0, r.year - 2018)) / 2;
  return p;
}

export function sortResources(list: Resource[], by: 'priority' | 'year' | 'title' | 'updated'): Resource[] {
  const s = [...list];
  switch (by) {
    case 'priority':
      return s.sort((a, b) => resourcePriority(a) - resourcePriority(b) || (b.year ?? 0) - (a.year ?? 0));
    case 'year':
      return s.sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title));
    case 'title':
      return s.sort((a, b) => a.title.localeCompare(b.title));
    case 'updated':
      return s.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }
}

export function resourceCoverage(data: AppData) {
  const r = data.resources;
  const currentPractice = r.filter((x) => x.designClass === 'current' && PRACTICE_TYPES.has(x.type));
  return {
    total: r.length,
    reviewed: r.filter((x) => x.reviewStatus === 'reviewed').length,
    unreviewed: r.filter((x) => x.reviewStatus === 'unreviewed').length,
    downloaded: r.filter((x) => x.downloadStatus !== 'not-downloaded').length,
    current: r.filter((x) => x.designClass === 'current').length,
    previous: r.filter((x) => x.designClass === 'previous').length,
    unverified: r.filter((x) => x.designClass === 'unverified').length,
    currentPracticeTotal: currentPractice.length,
    currentPracticeDone: currentPractice.filter((x) => x.practiceCompleted).length,
  };
}

/** Placeholder entries for a typical VCAA set. Always created as UNVERIFIED with empty URLs. */
export function buildPlaceholderSet(subject: SubjectId, fromYear: number, toYear: number): Omit<Resource, 'id' | 'createdAt' | 'updatedAt'>[] {
  const parts = SUBJECTS.find((s) => s.id === subject)?.examParts ?? [''];
  const name = subjectName(subject);
  const out: Omit<Resource, 'id' | 'createdAt' | 'updatedAt'>[] = [];
  const base = {
    subject,
    sourceUrl: '',
    localFileRef: '',
    downloadStatus: 'not-downloaded' as const,
    reviewStatus: 'unreviewed' as const,
    topicTags: [],
    skillTags: [],
    notes: '',
    designClass: 'unverified' as const,
    sourcePublicationDate: '',
    verificationDate: '',
    verificationStatus: 'not-checked' as const,
    alignmentNotes: '',
    practiceCompleted: false,
    practiceScore: '',
  };
  for (let y = toYear; y >= fromYear; y--) {
    for (const part of parts) {
      const suffix = part ? ` ${part}` : '';
      out.push({ ...base, type: 'exam', year: y, examNumber: part, title: `${y} ${name}${suffix} examination` });
      out.push({ ...base, type: 'report', year: y, examNumber: part, title: `${y} ${name}${suffix} examination report` });
    }
  }
  if (subject === 'chemistry')
    out.push({ ...base, type: 'formula', year: null, examNumber: '', title: 'VCE Chemistry Data Book (latest edition)' });
  if (subject === 'specialist')
    out.push({ ...base, type: 'formula', year: null, examNumber: '', title: 'Specialist Mathematics formula sheet' });
  out.push({ ...base, type: 'studydesign', year: null, examNumber: '', title: `${name} study design` });
  return out;
}

/* ------------------------------------------------------------------ */
/* Planning                                                            */
/* ------------------------------------------------------------------ */

export interface NextAction {
  id: string;
  text: string;
  to: string; // route
  tone: 'urgent' | 'normal' | 'info';
}

export function dueQuestions(data: AppData, within = 0, on = today()): Question[] {
  const limit = addDays(on, within);
  return data.questions
    .filter((q) => q.nextRevision && q.nextRevision <= limit)
    .sort((a, b) => a.nextRevision.localeCompare(b.nextRevision));
}

export function nextActions(data: AppData, on = today()): NextAction[] {
  const out: NextAction[] = [];
  const overdueQ = data.questions.filter((q) => q.nextRevision && q.nextRevision < on);
  const dueToday = data.questions.filter((q) => q.nextRevision === on);
  if (overdueQ.length) out.push({ id: 'overdue', text: `Revise ${overdueQ.length} overdue question${overdueQ.length > 1 ? 's' : ''}`, to: '/questions?due=1', tone: 'urgent' });
  if (dueToday.length) out.push({ id: 'due', text: `${dueToday.length} question${dueToday.length > 1 ? 's' : ''} due for revision today`, to: '/questions?due=1', tone: 'normal' });

  const overdueTasks = data.tasks.filter((t) => !t.done && t.dueDate && t.dueDate < on);
  if (overdueTasks.length) out.push({ id: 'tasks', text: `${overdueTasks.length} overdue study task${overdueTasks.length > 1 ? 's' : ''}`, to: '/planner', tone: 'urgent' });

  const weak = weakTopics(data, 2);
  for (const w of weak) out.push({ id: 'weak-' + w.topic, text: `Strengthen ${subjectName(w.subject)}: ${w.topic}`, to: '/planner', tone: 'normal' });

  const nextExam = sortResources(
    data.resources.filter((r) => r.designClass === 'current' && PRACTICE_TYPES.has(r.type) && !r.practiceCompleted),
    'priority',
  )[0];
  if (nextExam) out.push({ id: 'exam', text: `Sit practice: ${nextExam.title}`, to: `/resources/${nextExam.id}`, tone: 'normal' });

  const unverified = data.resources.filter((r) => r.designClass === 'unverified').length;
  if (unverified) out.push({ id: 'verify', text: `Verify study-design alignment of ${unverified} resource${unverified > 1 ? 's' : ''}`, to: '/resources?design=unverified', tone: 'info' });

  const unreviewedCurrent = data.resources.filter((r) => r.designClass === 'current' && r.reviewStatus === 'unreviewed').length;
  if (unreviewedCurrent) out.push({ id: 'review', text: `Review ${unreviewedCurrent} current-design resource${unreviewedCurrent > 1 ? 's' : ''}`, to: '/resources?design=current&review=unreviewed', tone: 'info' });

  if (!out.length) out.push({ id: 'start', text: 'Add your first resource or practice question', to: '/resources', tone: 'info' });
  return out.slice(0, 8);
}

/**
 * Build suggested tasks for a day. Does not save them – the UI lets the student accept.
 */
export function suggestDailyPlan(data: AppData, on = today()): Omit<StudyTask, 'id' | 'createdAt' | 'updatedAt'>[] {
  const base = { done: false, completedAt: '', dueDate: on, kind: 'daily' as const };
  const out: Omit<StudyTask, 'id' | 'createdAt' | 'updatedAt'>[] = [];
  const due = dueQuestions(data, 0, on);
  const bySubject = new Map<SubjectId, number>();
  due.forEach((q) => bySubject.set(q.subject, (bySubject.get(q.subject) ?? 0) + 1));
  bySubject.forEach((n, s) =>
    out.push({ ...base, kind: 'revision', subject: s, topic: '', title: `Re-attempt ${n} due ${subjectName(s)} question${n > 1 ? 's' : ''}`, minutes: Math.min(60, n * 8) }),
  );
  for (const w of weakTopics(data, 2)) {
    out.push({ ...base, subject: w.subject, topic: w.topic, title: `Targeted practice: ${w.topic}`, minutes: 40 });
  }
  const exam = sortResources(
    data.resources.filter((r) => r.designClass === 'current' && PRACTICE_TYPES.has(r.type) && !r.practiceCompleted),
    'priority',
  )[0];
  if (exam) out.push({ ...base, subject: exam.subject, topic: '', title: `Timed section from ${exam.title}`, minutes: 45 });
  return out;
}

export function suggestWeeklyPlan(data: AppData, weekStartYmd: string): Omit<StudyTask, 'id' | 'createdAt' | 'updatedAt'>[] {
  const out: Omit<StudyTask, 'id' | 'createdAt' | 'updatedAt'>[] = [];
  const base = { done: false, completedAt: '', kind: 'weekly' as const, dueDate: addDays(weekStartYmd, 6) };
  SUBJECTS.forEach((s, i) => {
    const perf = topicPerformance(data)
      .filter((p) => p.subject === s.id)
      .sort((a, b) => b.weakness - a.weakness)[0];
    const exam = sortResources(
      data.resources.filter((r) => r.subject === s.id && r.designClass === 'current' && PRACTICE_TYPES.has(r.type) && !r.practiceCompleted),
      'priority',
    )[0];
    out.push({
      ...base,
      subject: s.id,
      topic: perf?.topic ?? '',
      title: perf ? `${s.name}: consolidate “${perf.topic}”` : `${s.name}: review notes`,
      minutes: 90,
      dueDate: addDays(weekStartYmd, Math.min(6, i + 1)),
    });
    if (exam) out.push({ ...base, subject: s.id, topic: '', title: `${s.name}: full timed practice – ${exam.title}`, minutes: 150 });
  });
  return out;
}

export function taskStats(tasks: StudyTask[], from: string, to: string) {
  const inRange = tasks.filter((t) => t.dueDate >= from && t.dueDate <= to);
  const done = inRange.filter((t) => t.done);
  return {
    total: inRange.length,
    done: done.length,
    minutesPlanned: inRange.reduce((a, t) => a + (t.minutes ?? 0), 0),
    minutesDone: done.reduce((a, t) => a + (t.minutes ?? 0), 0),
  };
}

export function daysUntil(ymd: string, on = today()) {
  return daysBetween(on, ymd);
}

/* ------------------------------------------------------------------ */
/* Sync merge                                                          */
/* ------------------------------------------------------------------ */

const COLLECTIONS: CollectionKey[] = ['resources', 'questions', 'topics', 'tasks'];

/**
 * Merge two copies of the data. Per-record last-write-wins on updatedAt;
 * deletions win if the tombstone is newer than the record's last update.
 */
export function mergeData(a: AppData, b: AppData): AppData {
  const deleted: Record<string, string> = { ...a.deleted };
  for (const [id, t] of Object.entries(b.deleted ?? {})) if (!deleted[id] || deleted[id] < t) deleted[id] = t;

  const out: AppData = {
    schemaVersion: 1,
    resources: [],
    questions: [],
    topics: [],
    tasks: [],
    settings: a.settings.updatedAt >= b.settings.updatedAt ? a.settings : b.settings,
    deleted,
  };
  for (const key of COLLECTIONS) {
    const m = new Map<string, { updatedAt: string; id: string }>();
    for (const rec of [...(a[key] as { id: string; updatedAt: string }[]), ...(b[key] as { id: string; updatedAt: string }[])]) {
      const ex = m.get(rec.id);
      if (!ex || ex.updatedAt < rec.updatedAt) m.set(rec.id, rec);
    }
    const kept = Array.from(m.values()).filter((r) => !(deleted[r.id] && deleted[r.id] >= r.updatedAt));
    (out as unknown as Record<string, unknown[]>)[key] = kept;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Import / export                                                     */
/* ------------------------------------------------------------------ */

export function validateImport(raw: unknown): { ok: true; data: AppData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'File is not a JSON object.' };
  const o = raw as Record<string, unknown>;
  const payload = (o.data && typeof o.data === 'object' ? o.data : o) as Record<string, unknown>;
  for (const k of COLLECTIONS) {
    if (!Array.isArray(payload[k])) return { ok: false, error: `Missing “${k}” list – is this a VCE Study Hub backup?` };
    for (const r of payload[k] as unknown[]) {
      if (!r || typeof r !== 'object' || typeof (r as { id?: unknown }).id !== 'string')
        return { ok: false, error: `A record in “${k}” has no id.` };
    }
  }
  if (!payload.settings || typeof payload.settings !== 'object') return { ok: false, error: 'Missing settings.' };
  const stamp = nowIso();
  const fix = <T extends { updatedAt?: string; createdAt?: string }>(x: T) => ({ ...x, updatedAt: x.updatedAt || stamp, createdAt: x.createdAt || stamp });
  return {
    ok: true,
    data: {
      schemaVersion: 1,
      resources: (payload.resources as Resource[]).map(fix),
      questions: (payload.questions as Question[]).map((q) => ({ ...fix(q), attempts: Array.isArray(q.attempts) ? q.attempts : [] })),
      topics: (payload.topics as AppData['topics']).map(fix),
      tasks: (payload.tasks as StudyTask[]).map(fix),
      settings: { ...(payload.settings as Settings), updatedAt: (payload.settings as Settings).updatedAt || stamp },
      deleted: (payload.deleted as Record<string, string>) ?? {},
    },
  };
}

export function exportPayload(data: AppData) {
  return { app: 'vce-study-hub', exportedAt: nowIso(), data };
}

export function newAttempt(partial: Partial<Attempt> = {}): Attempt {
  return { id: uid(), date: today(), result: 'correct', errorCategories: [], minutes: null, note: '', ...partial };
}
