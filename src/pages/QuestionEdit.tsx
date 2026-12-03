import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { Badge, Card, Field, Select, confirmDelete } from '../components/ui';
import { SUBJECTS } from '../data/seed';
import { newAttempt, sortedAttempts, suggestNextRevision } from '../lib/logic';
import { formatDate, nowIso, uid } from '../lib/util';
import type { Attempt, AttemptResult, Question, SubjectId } from '../types';

const resultTone = { correct: 'good', partial: 'warn', incorrect: 'bad' } as const;

export default function QuestionEdit() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { data, upsert, remove } = useStore();
  const nav = useNavigate();
  const existing = data.questions.find((q) => q.id === id);
  const fromRes = data.resources.find((r) => r.id === params.get('resource'));

  const [q, setQ] = useState<Question>(() => {
    if (existing) return existing;
    const t = nowIso();
    return {
      id: uid(),
      createdAt: t,
      updatedAt: t,
      subject: fromRes?.subject ?? 'chemistry',
      topic: fromRes?.topicTags[0] ?? '',
      source: fromRes ? (fromRes.type === 'exam' || fromRes.type === 'nht' || fromRes.type === 'sample' ? 'VCAA' : fromRes.title) : '',
      year: fromRes?.year ?? null,
      questionNumber: '',
      resourceId: fromRes?.id ?? '',
      difficulty: 3,
      marks: null,
      attempts: [],
      correctiveNotes: '',
      nextRevision: '',
    };
  });
  const [draft, setDraft] = useState<Attempt>(() => newAttempt({ result: 'incorrect' }));
  const [manualRevision, setManualRevision] = useState(false);

  const topicOptions = useMemo(() => {
    const s = new Set<string>();
    data.topics.filter((t) => t.subject === q.subject).forEach((t) => s.add(t.name));
    data.questions.filter((x) => x.subject === q.subject).forEach((x) => x.topic && s.add(x.topic));
    return Array.from(s).sort();
  }, [data.topics, data.questions, q.subject]);

  if (id !== 'new' && !existing) {
    return (
      <div className="page">
        <Card>
          <p>Question not found.</p>
          <Link to="/questions" className="btn">Back</Link>
        </Card>
      </div>
    );
  }

  const patch = (p: Partial<Question>) => setQ((x) => ({ ...x, ...p }));
  const addAttempt = () => {
    const attempts = [...q.attempts, { ...draft, id: uid() }];
    patch({ attempts, nextRevision: manualRevision ? q.nextRevision : suggestNextRevision(attempts) });
    setDraft(newAttempt({ result: 'incorrect' }));
  };
  const removeAttempt = (aid: string) => {
    const attempts = q.attempts.filter((a) => a.id !== aid);
    patch({ attempts, nextRevision: manualRevision ? q.nextRevision : suggestNextRevision(attempts) });
  };
  const save = () => {
    upsert('questions', { ...q, topic: q.topic.trim(), source: q.source.trim() });
    nav('/questions');
  };
  const resourcesForSubject = data.resources.filter((r) => r.subject === q.subject);

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <Link to="/questions" className="link">← Question bank</Link>
          <h1>{existing ? 'Edit question' : 'Add question'}</h1>
        </div>
      </div>

      <Card title="Question">
        <div className="form-grid">
          <Field label="Subject">
            <Select<SubjectId> value={q.subject} onChange={(v) => patch({ subject: v })} options={SUBJECTS.map((s) => [s.id, s.name])} />
          </Field>
          <Field label="Topic">
            <input list="topic-options" value={q.topic} onChange={(e) => patch({ topic: e.target.value })} placeholder="Pick or type" />
            <datalist id="topic-options">
              {topicOptions.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </Field>
          <Field label="Source" hint="e.g. VCAA, Checkpoints, school SAC, textbook">
            <input value={q.source} onChange={(e) => patch({ source: e.target.value })} />
          </Field>
          <Field label="Year">
            <input type="number" inputMode="numeric" value={q.year ?? ''} onChange={(e) => patch({ year: e.target.value ? Number(e.target.value) : null })} />
          </Field>
          <Field label="Question number">
            <input value={q.questionNumber} onChange={(e) => patch({ questionNumber: e.target.value })} placeholder="e.g. 5b or MCQ 12" />
          </Field>
          <Field label="Marks">
            <input type="number" inputMode="numeric" value={q.marks ?? ''} onChange={(e) => patch({ marks: e.target.value ? Number(e.target.value) : null })} />
          </Field>
          <Field label={`Difficulty: ${q.difficulty}/5`}>
            <input type="range" min={1} max={5} value={q.difficulty} onChange={(e) => patch({ difficulty: Number(e.target.value) as Question['difficulty'] })} />
          </Field>
          <Field label="Linked resource">
            <select value={q.resourceId} onChange={(e) => patch({ resourceId: e.target.value })}>
              <option value="">None</option>
              {resourcesForSubject.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </Card>

      <Card title={`Attempt history (${q.attempts.length})`}>
        {q.attempts.length > 0 && (
          <ul className="attempts">
            {sortedAttempts(q)
              .reverse()
              .map((a) => (
                <li key={a.id}>
                  <div className="row-between">
                    <span>
                      <Badge tone={resultTone[a.result]}>{a.result}</Badge> {formatDate(a.date)}
                      {a.minutes ? ` · ${a.minutes} min` : ''}
                    </span>
                    <button className="icon-btn" onClick={() => removeAttempt(a.id)} aria-label="Remove attempt">
                      ✕
                    </button>
                  </div>
                  {a.errorCategories.length > 0 && <div className="small muted">Errors: {a.errorCategories.join(', ')}</div>}
                  {a.note && <div className="small">{a.note}</div>}
                </li>
              ))}
          </ul>
        )}
        <div className="attempt-form">
          <h3 className="mini-head">Log an attempt</h3>
          <div className="segmented" role="radiogroup" aria-label="Result">
            {(['correct', 'partial', 'incorrect'] as AttemptResult[]).map((r) => (
              <button key={r} role="radio" aria-checked={draft.result === r} className={draft.result === r ? 'on ' + resultTone[r] : ''} onClick={() => setDraft({ ...draft, result: r })}>
                {r}
              </button>
            ))}
          </div>
          <div className="form-grid">
            <Field label="Date">
              <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            </Field>
            <Field label="Minutes">
              <input type="number" inputMode="numeric" value={draft.minutes ?? ''} onChange={(e) => setDraft({ ...draft, minutes: e.target.value ? Number(e.target.value) : null })} />
            </Field>
          </div>
          {draft.result !== 'correct' && (
            <>
              <span className="field-label">Error categories</span>
              <div className="chips">
                {data.settings.errorCategories.map((e) => {
                  const on = draft.errorCategories.includes(e);
                  return (
                    <button
                      key={e}
                      className={'chip' + (on ? ' on' : '')}
                      aria-pressed={on}
                      onClick={() => setDraft({ ...draft, errorCategories: on ? draft.errorCategories.filter((x) => x !== e) : [...draft.errorCategories, e] })}
                    >
                      {e}
                    </button>
                  );
                })}
              </div>
            </>
          )}
          <Field label="Attempt note" wide>
            <input value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="What happened?" />
          </Field>
          <button className="btn" onClick={addAttempt}>
            Add attempt
          </button>
        </div>
      </Card>

      <Card title="Learning & revision">
        <div className="form-grid">
          <Field label="Corrective learning notes" wide hint="The rule, method or insight to remember next time.">
            <textarea rows={5} value={q.correctiveNotes} onChange={(e) => patch({ correctiveNotes: e.target.value })} />
          </Field>
          <Field label="Next revision date" hint={manualRevision ? 'Set manually' : 'Auto: wrong → 1 day, partial → 3 days, correct streak → 3/7/14/30/60 days'}>
            <input
              type="date"
              value={q.nextRevision}
              onChange={(e) => {
                setManualRevision(true);
                patch({ nextRevision: e.target.value });
              }}
            />
          </Field>
        </div>
      </Card>

      <div className="sticky-actions">
        {existing && (
          <button
            className="btn danger"
            onClick={() => {
              if (confirmDelete('this question and its attempt history')) {
                remove('questions', q.id);
                nav('/questions');
              }
            }}
          >
            Delete
          </button>
        )}
        <span className="spacer" />
        <button className="btn ghost" onClick={() => nav(-1)}>
          Cancel
        </button>
        <button className="btn primary" onClick={save}>
          Save
        </button>
      </div>
    </div>
  );
}
