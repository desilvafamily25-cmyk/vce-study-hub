import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { Badge, Card, Empty, Field, Progress, Segmented, Select, SubjectDot, confirmDelete } from '../components/ui';
import { SUBJECTS, TASK_KIND_LABELS, subjectName } from '../data/seed';
import { dueQuestions, suggestDailyPlan, suggestWeeklyPlan, taskStats, topicPerformance } from '../lib/logic';
import { addDays, formatDate, nowIso, pct, today, uid, weekStart } from '../lib/util';
import type { StudyTask, SubjectId, TaskKind, Topic } from '../types';

type Tab = 'today' | 'week' | 'topics' | 'checklist';

export default function Planner() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'today';
  return (
    <div className="page">
      <div className="page-head no-print">
        <h1>Study planner</h1>
      </div>
      <div className="no-print">
        <Segmented<Tab>
          value={tab}
          onChange={(v) => setParams({ tab: v }, { replace: true })}
          options={[
            ['today', 'Day'],
            ['week', 'Week'],
            ['topics', 'Topics'],
            ['checklist', 'Checklist'],
          ]}
        />
      </div>
      {tab === 'today' && <DayView />}
      {tab === 'week' && <WeekView />}
      {tab === 'topics' && <TopicsView />}
      {tab === 'checklist' && <ChecklistView />}
    </div>
  );
}

function newTask(p: Partial<StudyTask>): StudyTask {
  const t = nowIso();
  return { id: uid(), createdAt: t, updatedAt: t, title: '', subject: '', topic: '', kind: 'daily', dueDate: today(), minutes: 30, done: false, completedAt: '', ...p };
}

function TaskRow({ t, showDate }: { t: StudyTask; showDate?: boolean }) {
  const { upsert, remove } = useStore();
  const overdue = !t.done && t.dueDate < today();
  return (
    <li className={'task' + (t.done ? ' done' : '')}>
      <label className="task-check">
        <input type="checkbox" checked={t.done} onChange={(e) => upsert('tasks', { ...t, done: e.target.checked, completedAt: e.target.checked ? nowIso() : '' })} />
        <span>
          <SubjectDot subject={t.subject} /> {t.title}
          <span className="muted small block">
            {t.subject ? subjectName(t.subject) : 'General'} · {TASK_KIND_LABELS[t.kind]}
            {t.minutes ? ` · ${t.minutes} min` : ''}
            {showDate && <span className={overdue ? ' overdue' : ''}> · {formatDate(t.dueDate)}</span>}
          </span>
        </span>
      </label>
      <button className="icon-btn no-print" aria-label="Delete task" onClick={() => confirmDelete('this task') && remove('tasks', t.id)}>
        ✕
      </button>
    </li>
  );
}

function AddTask({ date, kind }: { date: string; kind: TaskKind }) {
  const { upsert } = useStore();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<SubjectId | ''>('');
  const [minutes, setMinutes] = useState(30);
  const [due, setDue] = useState(date);
  const [k, setK] = useState<TaskKind>(kind);
  return (
    <form
      className="add-task no-print"
      onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim()) return;
        upsert('tasks', newTask({ title: title.trim(), subject, minutes, dueDate: due || date, kind: k }));
        setTitle('');
      }}
    >
      <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a study task…" aria-label="Task title" />
      <div className="add-task-row">
        <Select<SubjectId | ''> ariaLabel="Subject" value={subject} onChange={setSubject} options={[['', 'General'], ...SUBJECTS.map((s) => [s.id, s.short] as [SubjectId, string])]} />
        <Select<TaskKind> ariaLabel="Kind" value={k} onChange={setK} options={Object.entries(TASK_KIND_LABELS) as [TaskKind, string][]} />
        <input type="number" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label="Minutes" className="w-num" />
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} aria-label="Due date" />
        <button className="btn primary" type="submit">
          Add
        </button>
      </div>
    </form>
  );
}

function Suggestions({ items, onAccept }: { items: Omit<StudyTask, 'id' | 'createdAt' | 'updatedAt'>[]; onAccept: (i: Omit<StudyTask, 'id' | 'createdAt' | 'updatedAt'>[]) => void }) {
  const [picked, setPicked] = useState<Set<number>>(() => new Set(items.map((_, i) => i)));
  if (!items.length)
    return <Empty title="No suggestions yet">Add resources, rate topics or log question attempts so the planner has something to work with.</Empty>;
  return (
    <div>
      <ul className="plain-list">
        {items.map((s, i) => (
          <li key={i}>
            <label className="task-check">
              <input
                type="checkbox"
                checked={picked.has(i)}
                onChange={() => {
                  const n = new Set(picked);
                  if (n.has(i)) n.delete(i);
                  else n.add(i);
                  setPicked(n);
                }}
              />
              <span>
                <SubjectDot subject={s.subject} /> {s.title} <span className="muted small">· {s.minutes} min · {formatDate(s.dueDate)}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      <button className="btn primary" onClick={() => onAccept(items.filter((_, i) => picked.has(i)))} disabled={!picked.size}>
        Add {picked.size} to plan
      </button>
    </div>
  );
}

function DayView() {
  const { data, upsertMany } = useStore();
  const settings = data.settings;
  const [date, setDate] = useState(today());
  const [suggest, setSuggest] = useState(false);
  const tasks = data.tasks.filter((t) => t.dueDate === date).sort((a, b) => Number(a.done) - Number(b.done));
  const overdue = date === today() ? data.tasks.filter((t) => !t.done && t.dueDate < date) : [];
  const due = date === today() ? dueQuestions(data, 0, date) : data.questions.filter((q) => q.nextRevision === date);
  const st = taskStats(data.tasks, date, date);
  const suggestions = useMemo(() => (suggest ? suggestDailyPlan(data, date) : []), [suggest, data, date]);

  return (
    <>
      <div className="day-nav no-print">
        <button className="btn ghost" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day">‹</button>
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Plan date" />
        <button className="btn ghost" onClick={() => setDate(addDays(date, 1))} aria-label="Next day">›</button>
        {date !== today() && <button className="btn ghost" onClick={() => setDate(today())}>Today</button>}
      </div>
      <Card title={`Plan for ${formatDate(date)}`} action={<span className="muted small">{st.minutesPlanned}/{settings.dailyMinutesTarget} min planned</span>}>
        <Progress value={pct(st.done, st.total)} label="Day progress" />
        {tasks.length === 0 ? <Empty title="No tasks for this day" /> : <ul className="task-list">{tasks.map((t) => <TaskRow key={t.id} t={t} />)}</ul>}
        <AddTask date={date} kind="daily" />
      </Card>
      {overdue.length > 0 && (
        <Card title={`Overdue (${overdue.length})`}>
          <ul className="task-list">{overdue.map((t) => <TaskRow key={t.id} t={t} showDate />)}</ul>
        </Card>
      )}
      <Card title={`Questions due for revision (${due.length})`} action={<Link className="link" to="/questions?due=1">Open</Link>}>
        {due.length === 0 ? (
          <Empty title="Nothing due" />
        ) : (
          <ul className="plain-list">
            {due.slice(0, 10).map((q) => (
              <li key={q.id}>
                <SubjectDot subject={q.subject} /> <Link to={`/questions/${q.id}`}>{q.topic || 'Question'} – {q.source} {q.year ?? ''} Q{q.questionNumber}</Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Suggested independent study" action={!suggest && <button className="btn ghost sm" onClick={() => setSuggest(true)}>Suggest</button>}>
        {suggest ? (
          <Suggestions
            key={date}
            items={suggestions}
            onAccept={(items) => {
              const t = nowIso();
              upsertMany('tasks', items.map((i) => ({ ...i, id: uid(), createdAt: t, updatedAt: t })));
              setSuggest(false);
            }}
          />
        ) : (
          <p className="muted small">Builds a plan from due revisions, your weakest topics and the next current-design exam you haven’t practised.</p>
        )}
      </Card>
    </>
  );
}

function WeekView() {
  const { data, upsertMany } = useStore();
  const [ws, setWs] = useState(weekStart(today()));
  const [suggest, setSuggest] = useState(false);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const st = taskStats(data.tasks, ws, addDays(ws, 6));
  const suggestions = useMemo(() => (suggest ? suggestWeeklyPlan(data, ws) : []), [suggest, data, ws]);
  return (
    <>
      <div className="day-nav no-print">
        <button className="btn ghost" onClick={() => setWs(addDays(ws, -7))} aria-label="Previous week">‹</button>
        <strong>Week of {formatDate(ws)}</strong>
        <button className="btn ghost" onClick={() => setWs(addDays(ws, 7))} aria-label="Next week">›</button>
      </div>
      <Card title="Week summary">
        <div className="row-between">
          <span>
            {st.done}/{st.total} tasks · {Math.round(st.minutesDone / 6) / 10}h / {Math.round(st.minutesPlanned / 6) / 10}h
          </span>
          <strong>{pct(st.done, st.total)}%</strong>
        </div>
        <Progress value={pct(st.done, st.total)} label="Week progress" />
        <div className="subject-mini">
          {SUBJECTS.map((s) => {
            const sub = data.tasks.filter((t) => t.subject === s.id && t.dueDate >= ws && t.dueDate <= addDays(ws, 6));
            const mins = sub.reduce((a, t) => a + (t.minutes ?? 0), 0);
            return (
              <div key={s.id}>
                <SubjectDot subject={s.id} /> {s.short}: {sub.filter((t) => t.done).length}/{sub.length} · {Math.round(mins / 6) / 10}h
              </div>
            );
          })}
        </div>
      </Card>
      {days.map((d) => {
        const ts = data.tasks.filter((t) => t.dueDate === d);
        return (
          <Card key={d} title={new Date(d + 'T00:00').toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'short' }) + (d === today() ? ' · Today' : '')} className="day-card">
            {ts.length === 0 ? <p className="muted small">No tasks</p> : <ul className="task-list">{ts.map((t) => <TaskRow key={t.id} t={t} />)}</ul>}
          </Card>
        );
      })}
      <Card title="Add weekly task">
        <AddTask date={addDays(ws, 6)} kind="weekly" />
      </Card>
      <Card title="Suggested weekly plan" action={!suggest && <button className="btn ghost sm" onClick={() => setSuggest(true)}>Suggest</button>}>
        {suggest ? (
          <Suggestions
            key={ws}
            items={suggestions}
            onAccept={(items) => {
              const t = nowIso();
              upsertMany('tasks', items.map((i) => ({ ...i, id: uid(), createdAt: t, updatedAt: t })));
              setSuggest(false);
            }}
          />
        ) : (
          <p className="muted small">One consolidation session per subject on its weakest topic, plus a full timed current-design paper where available.</p>
        )}
      </Card>
    </>
  );
}

function TopicsView() {
  const { data, upsert, remove } = useStore();
  const [subject, setSubject] = useState<SubjectId>('chemistry');
  const [onlyWeak, setOnlyWeak] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('');
  const perf = useMemo(() => new Map(topicPerformance(data).map((p) => [p.subject + '::' + p.topic.toLowerCase(), p])), [data]);
  const topics = data.topics
    .filter((t) => t.subject === subject)
    .filter((t) => !onlyWeak || (perf.get(t.subject + '::' + t.name.toLowerCase())?.weakness ?? 0) >= 50)
    .sort((a, b) => a.unit.localeCompare(b.unit) || a.name.localeCompare(b.name));
  const all = data.topics.filter((t) => t.subject === subject);
  const color = SUBJECTS.find((s) => s.id === subject)!.color;
  const groups = Array.from(new Set(topics.map((t) => t.unit)));

  const setTopic = (t: Topic, p: Partial<Topic>) => upsert('topics', { ...t, ...p });

  return (
    <>
      <div className="filter-bar no-print">
        <Select<SubjectId> ariaLabel="Subject" value={subject} onChange={setSubject} options={SUBJECTS.map((s) => [s.id, s.name])} />
        <label className="check">
          <input type="checkbox" checked={onlyWeak} onChange={(e) => setOnlyWeak(e.target.checked)} /> Weak only
        </label>
      </div>
      <Card title={`${subjectName(subject)} topics`} action={<span className="muted small">{all.filter((t) => t.covered).length}/{all.length} covered</span>}>
        <Progress value={pct(all.filter((t) => t.covered).length, all.length)} color={color} label="Topics covered" />
        {groups.map((g) => (
          <div key={g} className="topic-group">
            <h3 className="mini-head">{g || 'Other'}</h3>
            <ul className="topic-list">
              {topics
                .filter((t) => t.unit === g)
                .map((t) => {
                  const p = perf.get(t.subject + '::' + t.name.toLowerCase());
                  return (
                    <li key={t.id}>
                      <div className="row-between">
                        <label className="task-check">
                          <input type="checkbox" checked={t.covered} onChange={(e) => setTopic(t, { covered: e.target.checked })} />
                          <span>{t.name}</span>
                        </label>
                        <span className="row-gap">
                          {p && p.attempts > 0 && <span className="muted small">{p.mastery !== null ? Math.round(p.mastery * 100) + '%' : ''} · {p.attempts} att.</span>}
                          {p && (t.covered || p.attempts > 0) && p.weakness >= 50 && <Badge tone={p.weakness >= 75 ? 'bad' : 'warn'}>weak</Badge>}
                          <button className="icon-btn" aria-label={`Delete topic ${t.name}`} onClick={() => confirmDelete(`topic “${t.name}”`) && remove('topics', t.id)}>
                            ✕
                          </button>
                        </span>
                      </div>
                      <div className="conf-row">
                        <span className="small muted">Confidence</span>
                        <input type="range" min={0} max={100} step={10} value={t.confidence} onChange={(e) => setTopic(t, { confidence: Number(e.target.value) })} aria-label={`Confidence in ${t.name}`} style={{ accentColor: color }} />
                        <span className="small w-num">{t.confidence}%</span>
                      </div>
                    </li>
                  );
                })}
            </ul>
          </div>
        ))}
        <form
          className="add-task"
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            const ts = nowIso();
            upsert('topics', { id: uid(), createdAt: ts, updatedAt: ts, subject, unit: newUnit.trim(), name: newName.trim(), confidence: 0, covered: false });
            setNewName('');
          }}
        >
          <div className="add-task-row">
            <input value={newUnit} onChange={(e) => setNewUnit(e.target.value)} placeholder="Unit / AOS" aria-label="Unit" />
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New topic name" aria-label="Topic name" />
            <button className="btn" type="submit">Add topic</button>
          </div>
        </form>
      </Card>
    </>
  );
}

function ChecklistView() {
  const { data } = useStore();
  const [scope, setScope] = useState<'today' | 'week' | 'outstanding' | 'completed'>('week');
  const [subject, setSubject] = useState<SubjectId | ''>('');
  const t = today();
  const ws = weekStart(t);
  const list = data.tasks
    .filter((x) => !subject || x.subject === subject)
    .filter((x) => {
      if (scope === 'today') return x.dueDate === t;
      if (scope === 'week') return x.dueDate >= ws && x.dueDate <= addDays(ws, 6);
      if (scope === 'outstanding') return !x.done;
      return x.done;
    })
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const due = dueQuestions(data, scope === 'today' ? 0 : 6).filter((q) => !subject || q.subject === subject);
  const titles = { today: `Checklist – ${formatDate(t)}`, week: `Week of ${formatDate(ws)}`, outstanding: 'Outstanding tasks', completed: 'Completed tasks' };

  return (
    <>
      <div className="filter-bar no-print">
        <Select ariaLabel="Scope" value={scope} onChange={setScope} options={[['today', 'Today'], ['week', 'This week'], ['outstanding', 'All outstanding'], ['completed', 'Completed']]} />
        <Select<SubjectId | ''> ariaLabel="Subject" value={subject} onChange={setSubject} options={[['', 'All subjects'], ...SUBJECTS.map((s) => [s.id, s.name] as [SubjectId, string])]} />
        <button className="btn primary" onClick={() => window.print()}>Print</button>
      </div>
      <div className="printable card">
        <h2>{titles[scope]}{subject ? ` · ${subjectName(subject)}` : ''}</h2>
        <p className="muted small">VCE Study Hub{data.settings.studentName ? ` · ${data.settings.studentName}` : ''} · printed {formatDate(t)}</p>
        {list.length === 0 && <p className="muted">No tasks in this view.</p>}
        <ul className="print-list">
          {list.map((x) => (
            <li key={x.id}>
              <span className="box">{x.done ? '✓' : ''}</span>
              <span>
                {x.title}
                <span className="muted small"> — {x.subject ? subjectName(x.subject) : 'General'}{x.minutes ? `, ${x.minutes} min` : ''}, {formatDate(x.dueDate)}</span>
              </span>
            </li>
          ))}
        </ul>
        {scope !== 'completed' && due.length > 0 && (
          <>
            <h3 className="mini-head">Question revision</h3>
            <ul className="print-list">
              {due.map((q) => (
                <li key={q.id}>
                  <span className="box" />
                  <span>
                    {subjectName(q.subject)}: {q.source} {q.year ?? ''} Q{q.questionNumber} – {q.topic}
                    <span className="muted small"> (due {formatDate(q.nextRevision)})</span>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <Field label="Notes" wide>
          <div className="print-lines" />
        </Field>
      </div>
    </>
  );
}
