import { describe, expect, it } from 'vitest';
import {
  buildPlaceholderSet,
  designHint,
  mastery,
  mergeData,
  nextActions,
  resourceCoverage,
  suggestDailyPlan,
  suggestNextRevision,
  validateImport,
  weakTopics,
} from './logic';
import { emptyData } from '../data/seed';
import { blankResource } from '../pages/ResourceEdit';
import { addDays, weekStart } from './util';
import type { AppData, Attempt, Question } from '../types';

const att = (date: string, result: Attempt['result']): Attempt => ({ id: date + result + Math.random(), date, result, errorCategories: [], minutes: null, note: '' });

function q(p: Partial<Question>): Question {
  return {
    id: Math.random().toString(36),
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    subject: 'chemistry',
    topic: 'Equilibrium and Le Chatelier’s principle',
    source: 'VCAA',
    year: 2024,
    questionNumber: '1',
    resourceId: '',
    difficulty: 3,
    marks: null,
    attempts: [],
    correctiveNotes: '',
    nextRevision: '',
    ...p,
  };
}

describe('util dates', () => {
  it('adds days across month boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('finds Monday as week start', () => {
    expect(weekStart('2026-12-03')).toBe('2026-11-30'); // Thursday → Monday
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30'); // Sunday
  });
});

describe('spaced revision', () => {
  it('incorrect → next day, partial → 3 days', () => {
    expect(suggestNextRevision([att('2026-05-01', 'incorrect')])).toBe('2026-05-02');
    expect(suggestNextRevision([att('2026-05-01', 'partial')])).toBe('2026-05-04');
  });
  it('correct streak climbs the ladder', () => {
    expect(suggestNextRevision([att('2026-05-01', 'correct')])).toBe('2026-05-04');
    expect(suggestNextRevision([att('2026-05-01', 'correct'), att('2026-05-04', 'correct')])).toBe('2026-05-11');
    expect(suggestNextRevision([att('2026-05-01', 'incorrect'), att('2026-05-02', 'correct')])).toBe('2026-05-05');
  });
  it('uses the latest attempt even if logged out of order', () => {
    expect(suggestNextRevision([att('2026-05-10', 'incorrect'), att('2026-05-01', 'correct')])).toBe('2026-05-11');
  });
  it('empty history has no date', () => expect(suggestNextRevision([])).toBe(''));
});

describe('mastery & weak topics', () => {
  it('weights recent attempts more', () => {
    const improving = mastery([att('2026-01-01', 'incorrect'), att('2026-01-02', 'correct')])!;
    const declining = mastery([att('2026-01-01', 'correct'), att('2026-01-02', 'incorrect')])!;
    expect(improving).toBeGreaterThan(declining);
  });
  it('flags a covered low-confidence topic and a poorly-answered topic', () => {
    const d = emptyData();
    const t0 = d.topics.find((t) => t.subject === 'specialist')!;
    t0.covered = true;
    t0.confidence = 20;
    d.questions.push(q({ topic: 'Galvanic cells', attempts: [att('2026-01-01', 'incorrect'), att('2026-01-02', 'incorrect')] }));
    const weak = weakTopics(d).map((w) => w.topic);
    expect(weak).toContain(t0.name);
    expect(weak).toContain('Galvanic cells');
  });
  it('does not flag uncovered, unattempted topics', () => {
    expect(weakTopics(emptyData())).toHaveLength(0);
  });
});

describe('study-design safety', () => {
  it('placeholder sets are always unverified with no URL', () => {
    const set = buildPlaceholderSet('specialist', 2023, 2025);
    expect(set.length).toBe(3 * 2 * 2 + 2); // 3 yrs × 2 exams × (exam+report) + formula + study design
    expect(set.every((r) => r.designClass === 'unverified' && r.sourceUrl === '' && r.verificationStatus === 'not-checked')).toBe(true);
  });
  it('hints but never classifies', () => {
    const d = emptyData();
    const r = { ...blankResource('chemistry'), year: 2025 };
    expect(designHint(r, d.settings)).toMatch(/likely current/);
    expect(r.designClass).toBe('unverified');
    expect(designHint({ ...r, year: 2019 }, d.settings)).toMatch(/likely previous/);
    expect(designHint({ ...r, designClass: 'current' }, d.settings)).toBe('');
  });
  it('counts current-design practice coverage', () => {
    const d = emptyData();
    d.resources.push({ ...blankResource(), designClass: 'current', type: 'exam', practiceCompleted: true });
    d.resources.push({ ...blankResource(), designClass: 'current', type: 'sample' });
    d.resources.push({ ...blankResource(), designClass: 'previous', type: 'exam', practiceCompleted: true });
    const c = resourceCoverage(d);
    expect(c.currentPracticeTotal).toBe(2);
    expect(c.currentPracticeDone).toBe(1);
  });
});

describe('planning', () => {
  it('suggests due revision and next current exam', () => {
    const d = emptyData();
    d.questions.push(q({ nextRevision: '2026-05-01' }));
    d.resources.push({ ...blankResource(), designClass: 'current', type: 'exam', title: '2025 Chem exam' });
    const plan = suggestDailyPlan(d, '2026-05-01');
    expect(plan.some((p) => p.kind === 'revision')).toBe(true);
    expect(plan.some((p) => p.title.includes('2025 Chem exam'))).toBe(true);
    const actions = nextActions(d, '2026-05-01').map((a) => a.id);
    expect(actions).toContain('due');
    expect(actions).toContain('exam');
  });
});

describe('sync merge', () => {
  const base = (): AppData => ({ ...emptyData(), topics: [] });
  it('keeps newest version of each record and unions the rest', () => {
    const a = base();
    const b = base();
    const r = blankResource();
    a.resources.push({ ...r, title: 'old', updatedAt: '2026-01-01T00:00:00Z' });
    b.resources.push({ ...r, title: 'new', updatedAt: '2026-01-02T00:00:00Z' });
    b.resources.push({ ...blankResource(), title: 'only-b' });
    const m = mergeData(a, b);
    expect(m.resources).toHaveLength(2);
    expect(m.resources.find((x) => x.id === r.id)!.title).toBe('new');
  });
  it('honours deletions newer than the record', () => {
    const a = base();
    const b = base();
    const r = { ...blankResource(), updatedAt: '2026-01-01T00:00:00Z' };
    b.resources.push(r);
    a.deleted[r.id] = '2026-01-05T00:00:00Z';
    expect(mergeData(a, b).resources).toHaveLength(0);
    expect(mergeData(b, a).resources).toHaveLength(0);
  });
  it('an edit after deletion resurrects the record', () => {
    const a = base();
    const b = base();
    const r = { ...blankResource(), updatedAt: '2026-01-09T00:00:00Z' };
    b.resources.push(r);
    a.deleted[r.id] = '2026-01-05T00:00:00Z';
    expect(mergeData(a, b).resources).toHaveLength(1);
  });
  it('is idempotent', () => {
    const a = emptyData();
    a.resources.push(blankResource());
    expect(mergeData(a, a)).toEqual(mergeData(mergeData(a, a), a));
  });
});

describe('import validation', () => {
  it('accepts an export payload and a bare data object', () => {
    const d = emptyData();
    expect(validateImport({ app: 'vce-study-hub', data: d }).ok).toBe(true);
    expect(validateImport(d).ok).toBe(true);
  });
  it('rejects junk', () => {
    expect(validateImport(null).ok).toBe(false);
    expect(validateImport({ resources: [] }).ok).toBe(false);
    expect(validateImport({ ...emptyData(), resources: [{ title: 'no id' }] }).ok).toBe(false);
  });
});
