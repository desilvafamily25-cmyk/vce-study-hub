import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { Card, Field, Select, confirmDelete, Badge } from '../components/ui';
import {
  DESIGN_CLASS_LABELS,
  DOWNLOAD_LABELS,
  RESOURCE_TYPE_LABELS,
  REVIEW_LABELS,
  SUBJECTS,
  VERIFICATION_LABELS,
} from '../data/seed';
import { designHint } from '../lib/logic';
import { isSafeUrl, nowIso, parseTags, today, uid, formatDate } from '../lib/util';
import { RESOURCE_TYPES, type DesignClass, type DownloadStatus, type Resource, type ResourceType, type ReviewStatus, type SubjectId, type VerificationStatus } from '../types';

export function blankResource(subject: SubjectId = 'chemistry'): Resource {
  const t = nowIso();
  return {
    id: uid(),
    createdAt: t,
    updatedAt: t,
    subject,
    type: 'exam',
    title: '',
    year: new Date().getFullYear() - 1,
    examNumber: '',
    sourceUrl: '',
    localFileRef: '',
    downloadStatus: 'not-downloaded',
    reviewStatus: 'unreviewed',
    topicTags: [],
    skillTags: [],
    notes: '',
    designClass: 'unverified',
    sourcePublicationDate: '',
    verificationDate: '',
    verificationStatus: 'not-checked',
    alignmentNotes: '',
    practiceCompleted: false,
    practiceScore: '',
  };
}

export default function ResourceEdit() {
  const { id } = useParams();
  const { data, upsert, remove } = useStore();
  const nav = useNavigate();
  const existing = data.resources.find((r) => r.id === id);
  const [r, setR] = useState<Resource>(() => existing ?? blankResource());
  const [topicText, setTopicText] = useState(r.topicTags.join(', '));
  const [skillText, setSkillText] = useState(r.skillTags.join(', '));
  const isNew = !existing;

  if (id !== 'new' && !existing) {
    return (
      <div className="page">
        <Card>
          <p>Resource not found (it may have been deleted on another device).</p>
          <Link to="/resources" className="btn">Back to library</Link>
        </Card>
      </div>
    );
  }

  const patch = (p: Partial<Resource>) => setR((x) => ({ ...x, ...p }));
  const save = () => {
    const rec = { ...r, title: r.title.trim() || autoTitle(r), topicTags: parseTags(topicText), skillTags: parseTags(skillText) };
    upsert('resources', rec);
    nav('/resources');
  };
  const linkedQs = data.questions.filter((q) => q.resourceId === r.id);
  const hint = designHint(r, data.settings);
  const sd = data.settings.studyDesigns.find((d) => d.subject === r.subject);
  const urlBad = r.sourceUrl && !isSafeUrl(r.sourceUrl);

  return (
    <div className="page narrow">
      <div className="page-head">
        <div>
          <Link to="/resources" className="link">← Library</Link>
          <h1>{isNew ? 'Add resource' : 'Edit resource'}</h1>
        </div>
      </div>

      <Card title="Details">
        <div className="form-grid">
          <Field label="Subject">
            <Select<SubjectId> value={r.subject} onChange={(v) => patch({ subject: v })} options={SUBJECTS.map((s) => [s.id, s.name])} />
          </Field>
          <Field label="Type">
            <Select<ResourceType> value={r.type} onChange={(v) => patch({ type: v })} options={RESOURCE_TYPES.map((t) => [t, RESOURCE_TYPE_LABELS[t]])} />
          </Field>
          <Field label="Year">
            <input type="number" inputMode="numeric" value={r.year ?? ''} onChange={(e) => patch({ year: e.target.value ? Number(e.target.value) : null })} />
          </Field>
          <Field label="Exam / part" hint="e.g. Exam 1, Exam 2, Section B">
            <input value={r.examNumber} onChange={(e) => patch({ examNumber: e.target.value })} />
          </Field>
          <Field label="Title" wide hint="Left blank, a title is generated from subject, year and type.">
            <input value={r.title} onChange={(e) => patch({ title: e.target.value })} placeholder={autoTitle(r)} />
          </Field>
          <Field label="Source URL" wide hint={urlBad ? 'Must start with https:// or http://' : 'Paste the VCAA page or PDF link. Nothing is downloaded automatically.'}>
            <input type="url" inputMode="url" value={r.sourceUrl} onChange={(e) => patch({ sourceUrl: e.target.value })} placeholder="https://www.vcaa.vic.edu.au/…" />
          </Field>
          {r.sourceUrl && !urlBad && (
            <a className="link wide" href={r.sourceUrl} target="_blank" rel="noopener noreferrer">
              Open source ↗
            </a>
          )}
          <Field label="Local file reference" wide hint="Where you keep it – e.g. Drive › VCE › Chem › 2024 Exam.pdf, or binder tab 3">
            <input value={r.localFileRef} onChange={(e) => patch({ localFileRef: e.target.value })} />
          </Field>
          <Field label="Download status">
            <Select<DownloadStatus> value={r.downloadStatus} onChange={(v) => patch({ downloadStatus: v })} options={Object.entries(DOWNLOAD_LABELS) as [DownloadStatus, string][]} />
          </Field>
          <Field label="Review status">
            <Select<ReviewStatus> value={r.reviewStatus} onChange={(v) => patch({ reviewStatus: v })} options={Object.entries(REVIEW_LABELS) as [ReviewStatus, string][]} />
          </Field>
          <Field label="Topic tags" wide hint="Comma separated">
            <input value={topicText} onChange={(e) => setTopicText(e.target.value)} placeholder="equilibrium, galvanic cells" />
          </Field>
          <Field label="Skill tags" wide hint="Comma separated">
            <input value={skillText} onChange={(e) => setSkillText(e.target.value)} placeholder="extended response, calculations" />
          </Field>
        </div>
      </Card>

      <Card title="Study-design verification" action={<Badge tone={r.designClass === 'current' ? 'good' : r.designClass === 'unverified' ? 'warn' : 'neutral'}>{DESIGN_CLASS_LABELS[r.designClass]}</Badge>}>
        {hint && <div className="hint block">⚠ {hint}</div>}
        {sd && (
          <p className="muted small">
            Reference: {sd.label}.{' '}
            {sd.verifiedOn ? `You last confirmed this on ${formatDate(sd.verifiedOn)}.` : 'Not yet confirmed in Settings.'}
          </p>
        )}
        <div className="form-grid">
          <Field label="Classification">
            <Select<DesignClass> value={r.designClass} onChange={(v) => patch({ designClass: v })} options={Object.entries(DESIGN_CLASS_LABELS) as [DesignClass, string][]} />
          </Field>
          <Field label="Verification status">
            <Select<VerificationStatus> value={r.verificationStatus} onChange={(v) => patch({ verificationStatus: v })} options={Object.entries(VERIFICATION_LABELS) as [VerificationStatus, string][]} />
          </Field>
          <Field label="Source publication date">
            <input type="date" value={r.sourcePublicationDate} onChange={(e) => patch({ sourcePublicationDate: e.target.value })} />
          </Field>
          <Field label="Verification date">
            <div className="inline">
              <input type="date" value={r.verificationDate} onChange={(e) => patch({ verificationDate: e.target.value })} />
              <button type="button" className="btn ghost sm" onClick={() => patch({ verificationDate: today() })}>
                Today
              </button>
            </div>
          </Field>
          <Field label="Alignment notes" wide hint="Which questions/sections are out of scope, changed content, data-book edition, etc.">
            <textarea rows={4} value={r.alignmentNotes} onChange={(e) => patch({ alignmentNotes: e.target.value })} />
          </Field>
        </div>
      </Card>

      <Card title="Practice & notes">
        <div className="form-grid">
          <label className="check wide">
            <input type="checkbox" checked={r.practiceCompleted} onChange={(e) => patch({ practiceCompleted: e.target.checked })} /> Completed as practice
          </label>
          <Field label="Score">
            <input value={r.practiceScore} onChange={(e) => patch({ practiceScore: e.target.value })} placeholder="e.g. 58/80" />
          </Field>
          <Field label="Personal notes" wide>
            <textarea rows={4} value={r.notes} onChange={(e) => patch({ notes: e.target.value })} />
          </Field>
        </div>
        {!isNew && (
          <div className="linked">
            <strong>Linked questions ({linkedQs.length})</strong>
            <ul className="plain-list small">
              {linkedQs.map((q) => (
                <li key={q.id}>
                  <Link to={`/questions/${q.id}`}>Q{q.questionNumber} – {q.topic || 'no topic'}</Link>
                </li>
              ))}
            </ul>
            <Link className="btn ghost sm" to={`/questions/new?resource=${r.id}`}>
              + Add question from this resource
            </Link>
          </div>
        )}
      </Card>

      <div className="sticky-actions">
        {!isNew && (
          <button
            className="btn danger"
            onClick={() => {
              if (confirmDelete('this resource')) {
                remove('resources', r.id);
                nav('/resources');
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
        <button className="btn primary" onClick={save} disabled={!!urlBad}>
          Save
        </button>
      </div>
    </div>
  );
}

function autoTitle(r: Resource) {
  const s = SUBJECTS.find((x) => x.id === r.subject)?.name ?? '';
  return [r.year, s, r.examNumber, RESOURCE_TYPE_LABELS[r.type].toLowerCase()].filter(Boolean).join(' ');
}
