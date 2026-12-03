import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../store/store';
import { Badge, Card, Empty, Field, Select, Sheet, SubjectTag, TagList } from '../components/ui';
import {
  DESIGN_CLASS_LABELS,
  DOWNLOAD_LABELS,
  RESOURCE_TYPE_LABELS,
  REVIEW_LABELS,
  SUBJECTS,
  VERIFICATION_LABELS,
} from '../data/seed';
import { buildPlaceholderSet, designHint, sortResources } from '../lib/logic';
import { isSafeUrl, nowIso, uid } from '../lib/util';
import { RESOURCE_TYPES, type Resource, type SubjectId } from '../types';

const designTone = { current: 'good', previous: 'neutral', unverified: 'warn' } as const;
const reviewTone = { unreviewed: 'warn', 'in-progress': 'info', reviewed: 'good' } as const;

export default function Resources() {
  const { data, upsertMany } = useStore();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const [genOpen, setGenOpen] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const f = {
    q: params.get('q') ?? '',
    subject: params.get('subject') ?? '',
    type: params.get('type') ?? '',
    year: params.get('year') ?? '',
    design: params.get('design') ?? '',
    review: params.get('review') ?? '',
    download: params.get('download') ?? '',
    sort: (params.get('sort') ?? 'priority') as 'priority' | 'year' | 'title' | 'updated',
  };
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    setParams(p, { replace: true });
  };

  const years = useMemo(
    () => Array.from(new Set(data.resources.map((r) => r.year).filter((y): y is number => y !== null))).sort((a, b) => b - a),
    [data.resources],
  );

  const list = useMemo(() => {
    const q = f.q.toLowerCase();
    const filtered = data.resources.filter(
      (r) =>
        (!f.subject || r.subject === f.subject) &&
        (!f.type || r.type === f.type) &&
        (!f.year || String(r.year ?? '') === f.year) &&
        (!f.design || r.designClass === f.design) &&
        (!f.review || r.reviewStatus === f.review) &&
        (!f.download || r.downloadStatus === f.download) &&
        (!q ||
          [r.title, r.notes, r.alignmentNotes, r.localFileRef, r.examNumber, ...r.topicTags, ...r.skillTags]
            .join(' ')
            .toLowerCase()
            .includes(q)),
    );
    return sortResources(filtered, f.sort);
  }, [data.resources, f.q, f.subject, f.type, f.year, f.design, f.review, f.download, f.sort]);

  const activeFilters = ['subject', 'type', 'year', 'design', 'review', 'download'].filter((k) => params.get(k)).length;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Resource library</h1>
          <p className="muted">
            {list.length} of {data.resources.length} resources
          </p>
        </div>
        <div className="btn-row">
          <button className="btn ghost" onClick={() => setGenOpen(true)}>
            + Expected set
          </button>
          <button className="btn primary" onClick={() => nav('/resources/new')}>
            + Add
          </button>
        </div>
      </div>

      <div className="filter-bar">
        <input type="search" placeholder="Search title, tags, notes…" value={f.q} onChange={(e) => set('q', e.target.value)} aria-label="Search resources" />
        <button className={'btn ghost' + (activeFilters ? ' active' : '')} onClick={() => setShowFilters((s) => !s)}>
          Filters{activeFilters ? ` (${activeFilters})` : ''}
        </button>
      </div>
      {showFilters && (
        <div className="filters">
          <Select ariaLabel="Subject" value={f.subject} onChange={(v) => set('subject', v)} options={[['', 'All subjects'], ...SUBJECTS.map((s) => [s.id, s.name] as [string, string])]} />
          <Select ariaLabel="Type" value={f.type} onChange={(v) => set('type', v)} options={[['', 'All types'], ...RESOURCE_TYPES.map((t) => [t, RESOURCE_TYPE_LABELS[t]] as [string, string])]} />
          <Select ariaLabel="Year" value={f.year} onChange={(v) => set('year', v)} options={[['', 'All years'], ...years.map((y) => [String(y), String(y)] as [string, string])]} />
          <Select ariaLabel="Study design" value={f.design} onChange={(v) => set('design', v)} options={[['', 'Any design'], ...Object.entries(DESIGN_CLASS_LABELS)] as [string, string][]} />
          <Select ariaLabel="Review" value={f.review} onChange={(v) => set('review', v)} options={[['', 'Any review'], ...Object.entries(REVIEW_LABELS)] as [string, string][]} />
          <Select ariaLabel="Download" value={f.download} onChange={(v) => set('download', v)} options={[['', 'Any download'], ...Object.entries(DOWNLOAD_LABELS)] as [string, string][]} />
          <Select
            ariaLabel="Sort"
            value={f.sort}
            onChange={(v) => set('sort', v)}
            options={[
              ['priority', 'Sort: priority'],
              ['year', 'Sort: year'],
              ['title', 'Sort: title'],
              ['updated', 'Sort: recently edited'],
            ]}
          />
          {activeFilters > 0 && (
            <button className="btn ghost" onClick={() => setParams(f.q ? { q: f.q } : {}, { replace: true })}>
              Clear
            </button>
          )}
        </div>
      )}

      {list.length === 0 ? (
        <Card>
          <Empty title={data.resources.length ? 'No resources match these filters' : 'Your library is empty'}>
            {!data.resources.length && (
              <>
                Add resources one at a time, or tap <b>+ Expected set</b> to create unverified placeholders for a subject’s exams and reports, then paste in the VCAA links.
              </>
            )}
          </Empty>
        </Card>
      ) : (
        <ul className="res-list">
          {list.map((r) => (
            <ResourceRow key={r.id} r={r} hint={designHint(r, data.settings)} />
          ))}
        </ul>
      )}

      <GenerateSheet
        open={genOpen}
        onClose={() => setGenOpen(false)}
        existing={data.resources}
        onCreate={(recs) => {
          upsertMany('resources', recs);
          setGenOpen(false);
        }}
      />
    </div>
  );
}

function ResourceRow({ r, hint }: { r: Resource; hint: string }) {
  return (
    <li className="res-item">
      <Link to={`/resources/${r.id}`} className="res-main">
        <div className="res-title">
          <SubjectTag subject={r.subject} /> <strong>{r.title || '(untitled)'}</strong>
        </div>
        <div className="res-meta">
          <span>{RESOURCE_TYPE_LABELS[r.type]}</span>
          {r.year && <span>{r.year}</span>}
          <Badge tone={designTone[r.designClass]}>{DESIGN_CLASS_LABELS[r.designClass]}</Badge>
          <Badge tone={reviewTone[r.reviewStatus]}>{REVIEW_LABELS[r.reviewStatus]}</Badge>
          {r.downloadStatus !== 'not-downloaded' && <Badge tone="info">{DOWNLOAD_LABELS[r.downloadStatus]}</Badge>}
          {r.verificationStatus !== 'not-checked' && <Badge>{VERIFICATION_LABELS[r.verificationStatus]}</Badge>}
          {r.practiceCompleted && <Badge tone="good">Practised{r.practiceScore ? ` · ${r.practiceScore}` : ''}</Badge>}
        </div>
        {hint && <div className="hint">⚠ {hint}</div>}
        <TagList tags={[...r.topicTags]} />
        <TagList tags={[...r.skillTags]} tone="skill" />
      </Link>
      {r.sourceUrl && isSafeUrl(r.sourceUrl) && (
        <a className="res-link" href={r.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label="Open source URL">
          ↗
        </a>
      )}
    </li>
  );
}

function GenerateSheet({
  open,
  onClose,
  onCreate,
  existing,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (r: Resource[]) => void;
  existing: Resource[];
}) {
  const now = new Date().getFullYear();
  const [subject, setSubject] = useState<SubjectId>('chemistry');
  const [from, setFrom] = useState(now - 3);
  const [to, setTo] = useState(now - 1);
  const preview = buildPlaceholderSet(subject, Math.min(from, to), Math.max(from, to));
  const exists = (t: string) => existing.some((e) => e.subject === subject && e.title.toLowerCase() === t.toLowerCase());
  const fresh = preview.filter((p) => !exists(p.title));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Create expected resource set"
      footer={
        <>
          <button className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn primary"
            disabled={!fresh.length}
            onClick={() => {
              const t = nowIso();
              onCreate(fresh.map((p) => ({ ...p, id: uid(), createdAt: t, updatedAt: t })));
            }}
          >
            Create {fresh.length}
          </button>
        </>
      }
    >
      <p className="muted">
        Creates <b>placeholder</b> entries (exam + report per year, plus data book / formula sheet and study design). Nothing is downloaded. Every entry starts as{' '}
        <b>Unverified</b> with no URL – paste the VCAA link and confirm the study-design classification yourself.
      </p>
      <div className="form-grid">
        <Field label="Subject">
          <Select value={subject} onChange={setSubject} options={SUBJECTS.map((s) => [s.id, s.name])} />
        </Field>
        <Field label="From year">
          <input type="number" inputMode="numeric" value={from} onChange={(e) => setFrom(Number(e.target.value))} />
        </Field>
        <Field label="To year">
          <input type="number" inputMode="numeric" value={to} onChange={(e) => setTo(Number(e.target.value))} />
        </Field>
      </div>
      <ul className="plain-list small">
        {preview.map((p) => (
          <li key={p.title} className={exists(p.title) ? 'muted strike' : ''}>
            {p.title} {exists(p.title) && '(already in library)'}
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
