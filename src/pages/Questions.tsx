import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { Badge, Card, Empty, Select, SubjectTag } from '../components/ui';
import { SUBJECTS } from '../data/seed';
import { lastResult, mastery, newAttempt, suggestNextRevision } from '../lib/logic';
import { formatDate, today } from '../lib/util';
import type { AttemptResult, Question } from '../types';

const resultTone = { correct: 'good', partial: 'warn', incorrect: 'bad' } as const;

export default function Questions() {
  const { data, upsert } = useStore();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [showFilters, setShowFilters] = useState(false);
  const f = {
    q: params.get('q') ?? '',
    subject: params.get('subject') ?? '',
    topic: params.get('topic') ?? '',
    result: params.get('result') ?? '',
    due: params.get('due') ?? '',
    err: params.get('err') ?? '',
  };
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  const topics = useMemo(
    () => Array.from(new Set(data.questions.filter((q) => !f.subject || q.subject === f.subject).map((q) => q.topic).filter(Boolean))).sort(),
    [data.questions, f.subject],
  );

  const list = useMemo(() => {
    const t = today();
    const s = f.q.toLowerCase();
    return data.questions
      .filter((q) => {
        const lr = lastResult(q);
        return (
          (!f.subject || q.subject === f.subject) &&
          (!f.topic || q.topic === f.topic) &&
          (!f.result || (f.result === 'none' ? lr === null : lr === f.result)) &&
          (!f.due || (q.nextRevision && q.nextRevision <= t)) &&
          (!f.err || q.attempts.some((a) => a.errorCategories.includes(f.err))) &&
          (!s || [q.topic, q.source, q.questionNumber, q.correctiveNotes, String(q.year ?? '')].join(' ').toLowerCase().includes(s))
        );
      })
      .sort((a, b) => (a.nextRevision || '9999').localeCompare(b.nextRevision || '9999'));
  }, [data.questions, f.q, f.subject, f.topic, f.result, f.due, f.err]);

  const quickLog = (q: Question, result: AttemptResult) => {
    const attempts = [...q.attempts, newAttempt({ result })];
    upsert('questions', { ...q, attempts, nextRevision: suggestNextRevision(attempts) });
  };

  const errCounts = useMemo(() => {
    const m = new Map<string, number>();
    data.questions.forEach((q) => q.attempts.forEach((a) => a.errorCategories.forEach((e) => m.set(e, (m.get(e) ?? 0) + 1))));
    return Array.from(m.entries()).sort((a, b) => b[1] - a[1]);
  }, [data.questions]);

  const active = ['subject', 'topic', 'result', 'due', 'err'].filter((k) => params.get(k)).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Question bank</h1>
          <p className="muted">
            {list.length} of {data.questions.length} questions
          </p>
        </div>
        <button className="btn primary" onClick={() => nav('/questions/new')}>
          + Add
        </button>
      </div>

      <div className="filter-bar">
        <input type="search" placeholder="Search topic, source, notes…" value={f.q} onChange={(e) => set('q', e.target.value)} aria-label="Search questions" />
        <button className={'btn ghost' + (f.due ? ' active' : '')} onClick={() => set('due', f.due ? '' : '1')}>
          Due
        </button>
        <button className={'btn ghost' + (active ? ' active' : '')} onClick={() => setShowFilters((s) => !s)}>
          Filters{active ? ` (${active})` : ''}
        </button>
      </div>
      {showFilters && (
        <div className="filters">
          <Select ariaLabel="Subject" value={f.subject} onChange={(v) => set('subject', v)} options={[['', 'All subjects'], ...SUBJECTS.map((s) => [s.id, s.name] as [string, string])]} />
          <Select ariaLabel="Topic" value={f.topic} onChange={(v) => set('topic', v)} options={[['', 'All topics'], ...topics.map((t) => [t, t] as [string, string])]} />
          <Select
            ariaLabel="Last result"
            value={f.result}
            onChange={(v) => set('result', v)}
            options={[
              ['', 'Any result'],
              ['incorrect', 'Last: incorrect'],
              ['partial', 'Last: partial'],
              ['correct', 'Last: correct'],
              ['none', 'Not attempted'],
            ]}
          />
          <Select ariaLabel="Error category" value={f.err} onChange={(v) => set('err', v)} options={[['', 'Any error type'], ...data.settings.errorCategories.map((e) => [e, e] as [string, string])]} />
        </div>
      )}

      {errCounts.length > 0 && (
        <Card title="Most common errors">
          <div className="chips">
            {errCounts.slice(0, 6).map(([e, n]) => (
              <button key={e} className={'chip' + (f.err === e ? ' on' : '')} onClick={() => set('err', f.err === e ? '' : e)}>
                {e} <b>{n}</b>
              </button>
            ))}
          </div>
        </Card>
      )}

      {list.length === 0 ? (
        <Card>
          <Empty title={data.questions.length ? 'No questions match' : 'No questions yet'}>
            {!data.questions.length && 'Log questions you’ve compiled from exams and textbooks, then record each attempt.'}
          </Empty>
        </Card>
      ) : (
        <ul className="res-list">
          {list.map((q) => {
            const lr = lastResult(q);
            const m = mastery(q.attempts);
            const overdue = q.nextRevision && q.nextRevision < today();
            return (
              <li key={q.id} className="res-item q-item">
                <Link to={`/questions/${q.id}`} className="res-main">
                  <div className="res-title">
                    <SubjectTag subject={q.subject} /> <strong>{q.topic || 'No topic'}</strong>
                  </div>
                  <div className="res-meta">
                    <span>
                      {q.source} {q.year ?? ''} {q.questionNumber && `Q${q.questionNumber}`}
                    </span>
                    <span>{'●'.repeat(q.difficulty)}{'○'.repeat(5 - q.difficulty)}</span>
                    {lr && <Badge tone={resultTone[lr]}>{lr}</Badge>}
                    <span className="muted">{q.attempts.length} attempt{q.attempts.length === 1 ? '' : 's'}{m !== null ? ` · ${Math.round(m * 100)}%` : ''}</span>
                    {q.nextRevision && <span className={overdue ? 'overdue' : 'muted'}>Revise {formatDate(q.nextRevision)}</span>}
                  </div>
                </Link>
                <div className="quick-log" aria-label="Log attempt today">
                  <button title="Correct" className="ql good" onClick={() => quickLog(q, 'correct')}>✓</button>
                  <button title="Partial" className="ql warn" onClick={() => quickLog(q, 'partial')}>½</button>
                  <button title="Incorrect" className="ql bad" onClick={() => quickLog(q, 'incorrect')}>✗</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
