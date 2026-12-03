import { Link } from 'react-router-dom';
import { useStore } from '../store/store';
import { Card, Empty, Progress, Stat, SubjectDot, SubjectTag, Badge } from '../components/ui';
import { SUBJECTS, subjectName } from '../data/seed';
import { dueQuestions, nextActions, resourceCoverage, subjectProgress, weakTopics, taskStats } from '../lib/logic';
import { addDays, formatDate, pct, today, weekStart } from '../lib/util';

export default function Dashboard() {
  const { data } = useStore();
  const cov = resourceCoverage(data);
  const weak = weakTopics(data, 6);
  const upcoming = dueQuestions(data, 7).slice(0, 6);
  const upcomingTasks = data.tasks
    .filter((t) => !t.done && t.dueDate <= addDays(today(), 7))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 6);
  const actions = nextActions(data);
  const ws = weekStart(today());
  const week = taskStats(data.tasks, ws, addDays(ws, 6));
  const name = data.settings.studentName;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{name ? `Hi ${name}` : 'Dashboard'}</h1>
          <p className="muted">{new Date().toLocaleDateString('en-AU', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
        </div>
      </div>

      <div className="stats-grid">
        <Stat label="Resources reviewed" value={`${pct(cov.reviewed, cov.total)}%`} sub={`${cov.reviewed} of ${cov.total}`} />
        <Stat label="Unreviewed" value={cov.unreviewed} tone={cov.unreviewed ? 'warn' : 'good'} sub="resources" />
        <Stat
          label="Current-design exams done"
          value={`${cov.currentPracticeDone}/${cov.currentPracticeTotal}`}
          tone={cov.currentPracticeTotal && cov.currentPracticeDone === cov.currentPracticeTotal ? 'good' : undefined}
          sub="exam, sample & NHT"
        />
        <Stat label="Unverified" value={cov.unverified} tone={cov.unverified ? 'warn' : 'good'} sub="study-design checks" />
      </div>

      <div className="grid-2">
        <Card title="Next study actions">
          <ul className="action-list">
            {actions.map((a) => (
              <li key={a.id} className={a.tone}>
                <Link to={a.to}>{a.text} →</Link>
              </li>
            ))}
          </ul>
        </Card>

        <Card title="This week" action={<Link to="/planner" className="link">Planner</Link>}>
          <div className="row-between">
            <span>
              {week.done}/{week.total} tasks · {Math.round(week.minutesDone / 60 * 10) / 10}h of {Math.round(week.minutesPlanned / 60 * 10) / 10}h
            </span>
            <strong>{pct(week.done, week.total)}%</strong>
          </div>
          <Progress value={pct(week.done, week.total)} label="Weekly tasks completed" />
          <h3 className="mini-head">Upcoming</h3>
          {upcomingTasks.length === 0 && upcoming.length === 0 ? (
            <Empty title="Nothing scheduled for the next 7 days">Generate a plan in the Planner.</Empty>
          ) : (
            <ul className="plain-list">
              {upcomingTasks.map((t) => (
                <li key={t.id}>
                  <SubjectDot subject={t.subject} /> {t.title}
                  <span className={'muted right' + (t.dueDate < today() ? ' overdue' : '')}>{formatDate(t.dueDate)}</span>
                </li>
              ))}
              {upcoming.map((q) => (
                <li key={q.id}>
                  <SubjectDot subject={q.subject} />{' '}
                  <Link to={`/questions/${q.id}`}>
                    Revise {q.source} {q.year ?? ''} Q{q.questionNumber}
                  </Link>
                  <span className={'muted right' + (q.nextRevision < today() ? ' overdue' : '')}>{formatDate(q.nextRevision)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Subject progress">
        <div className="subject-grid">
          {SUBJECTS.map((s) => {
            const p = subjectProgress(data, s.id);
            return (
              <div key={s.id} className="subject-card" style={{ borderTopColor: s.color }}>
                <div className="row-between">
                  <strong>{s.name}</strong>
                  <SubjectTag subject={s.id} />
                </div>
                <div className="kv">
                  <span>Topics covered</span>
                  <span>
                    {p.covered}/{p.topics}
                  </span>
                </div>
                <Progress value={p.coveragePct} color={s.color} label={`${s.name} topic coverage`} />
                <div className="kv">
                  <span>Avg confidence</span>
                  <span>{p.avgConfidence}%</span>
                </div>
                <Progress value={p.avgConfidence} color={s.color} label={`${s.name} confidence`} />
                <div className="kv small">
                  <span>{p.questions} question{p.questions === 1 ? "" : "s"} · {p.attempts} attempt{p.attempts === 1 ? "" : "s"}</span>
                  <span>{p.accuracyPct === null ? '—' : `${p.accuracyPct}% acc.`}</span>
                </div>
                <div className="kv small">
                  <span>{p.resources} resources</span>
                  <span>{p.reviewedPct}% reviewed</span>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      <div className="grid-2">
        <Card title="Weak topics">
          {weak.length === 0 ? (
            <Empty title="No weak topics flagged yet">Mark topics as covered and rate confidence in the Planner, or log question attempts.</Empty>
          ) : (
            <ul className="plain-list">
              {weak.map((w) => (
                <li key={w.subject + w.topic} className="weak-item">
                  <div>
                    <SubjectDot subject={w.subject} /> <strong>{w.topic}</strong>
                    <div className="muted small">
                      {subjectName(w.subject)} {w.reasons.length ? '· ' + w.reasons.join(', ') : ''}
                    </div>
                  </div>
                  <Badge tone={w.weakness >= 75 ? 'bad' : 'warn'}>{w.weakness}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Resource coverage" action={<Link to="/resources" className="link">Library</Link>}>
          <div className="kv"><span>Total resources</span><strong>{cov.total}</strong></div>
          <div className="kv"><span>Downloaded / printed</span><strong>{cov.downloaded}</strong></div>
          <div className="kv"><span>Current design</span><Badge tone="good">{cov.current}</Badge></div>
          <div className="kv"><span>Previous design</span><Badge>{cov.previous}</Badge></div>
          <div className="kv"><span>Unverified</span><Badge tone="warn">{cov.unverified}</Badge></div>
          <h3 className="mini-head">By subject</h3>
          {SUBJECTS.map((s) => {
            const rs = data.resources.filter((r) => r.subject === s.id);
            const rev = rs.filter((r) => r.reviewStatus === 'reviewed').length;
            return (
              <div key={s.id} className="cov-row">
                <span>{s.short}</span>
                <Progress value={pct(rev, rs.length)} color={s.color} label={`${s.name} reviewed`} />
                <span className="muted small">{rev}/{rs.length}</span>
              </div>
            );
          })}
        </Card>
      </div>
    </div>
  );
}
