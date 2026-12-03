import { useRef, useState } from 'react';
import { useStore } from '../store/store';
import { Badge, Card, Field } from '../components/ui';
import { DEFAULT_ERROR_CATEGORIES, emptyData, subjectName } from '../data/seed';
import { exportPayload, mergeData, validateImport } from '../lib/logic';
import { formatDate, isSafeUrl, today } from '../lib/util';
import * as sync from '../lib/sync';
import type { StudyDesignInfo } from '../types';

const REPO_DOCS = 'https://github.com/desilvafamily25-cmyk/vce-study-hub/blob/main/docs/CLOUD_SYNC.md';

export default function SettingsPage() {
  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>Settings & data</h1>
      </div>
      <CloudCard />
      <BackupCard />
      <ProfileCard />
      <StudyDesignCard />
      <ErrorCatsCard />
    </div>
  );
}

function ProfileCard() {
  const { data, updateSettings } = useStore();
  const s = data.settings;
  return (
    <Card title="Profile">
      <div className="form-grid">
        <Field label="Your name">
          <input value={s.studentName} onChange={(e) => updateSettings({ studentName: e.target.value })} />
        </Field>
        <Field label="Exam year">
          <input type="number" inputMode="numeric" value={s.examYear} onChange={(e) => updateSettings({ examYear: Number(e.target.value) })} />
        </Field>
        <Field label="Daily study target (minutes)">
          <input type="number" inputMode="numeric" value={s.dailyMinutesTarget} onChange={(e) => updateSettings({ dailyMinutesTarget: Number(e.target.value) })} />
        </Field>
      </div>
    </Card>
  );
}

function StudyDesignCard() {
  const { data, updateSettings } = useStore();
  const designs = data.settings.studyDesigns;
  const patch = (i: number, p: Partial<StudyDesignInfo>) => updateSettings({ studyDesigns: designs.map((d, j) => (j === i ? { ...d, ...p } : d)) });
  return (
    <Card title="Study designs (reference)">
      <p className="muted small">
        Starting values only – confirm each against the VCAA study page and edit as needed. These are used to show <i>hints</i> on unverified resources; they never
        change a resource’s classification automatically.
      </p>
      {designs.map((d, i) => (
        <div key={d.subject} className="sd-block">
          <div className="row-between">
            <strong>{subjectName(d.subject)}</strong>
            {d.verifiedOn ? <Badge tone="good">Confirmed {formatDate(d.verifiedOn)}</Badge> : <Badge tone="warn">Not confirmed</Badge>}
          </div>
          <div className="form-grid">
            <Field label="Description" wide>
              <input value={d.label} onChange={(e) => patch(i, { label: e.target.value })} />
            </Field>
            <Field label="First exam year under current design">
              <input type="number" inputMode="numeric" value={d.currentFromYear} onChange={(e) => patch(i, { currentFromYear: Number(e.target.value) })} />
            </Field>
            <Field label="Confirmed on">
              <div className="inline">
                <input type="date" value={d.verifiedOn} onChange={(e) => patch(i, { verifiedOn: e.target.value })} />
                <button className="btn ghost sm" onClick={() => patch(i, { verifiedOn: today() })}>Today</button>
              </div>
            </Field>
            <Field label="VCAA study page" wide>
              <input type="url" value={d.sourceUrl} onChange={(e) => patch(i, { sourceUrl: e.target.value })} />
            </Field>
            {d.sourceUrl && isSafeUrl(d.sourceUrl) && (
              <a className="link wide" href={d.sourceUrl} target="_blank" rel="noopener noreferrer">Open study page ↗</a>
            )}
            <Field label="Notes" wide>
              <textarea rows={2} value={d.notes} onChange={(e) => patch(i, { notes: e.target.value })} />
            </Field>
          </div>
        </div>
      ))}
    </Card>
  );
}

function ErrorCatsCard() {
  const { data, updateSettings } = useStore();
  const [text, setText] = useState(data.settings.errorCategories.join('\n'));
  return (
    <Card title="Error categories">
      <Field label="One per line" wide>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
      <div className="btn-row">
        <button className="btn" onClick={() => updateSettings({ errorCategories: Array.from(new Set(text.split('\n').map((s) => s.trim()).filter(Boolean))) })}>
          Save categories
        </button>
        <button className="btn ghost" onClick={() => setText(DEFAULT_ERROR_CATEGORIES.join('\n'))}>Reset to defaults</button>
      </div>
    </Card>
  );
}

function BackupCard() {
  const { data, replaceAll } = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const fileName = `vce-study-hub-backup-${today()}.json`;

  const exportJson = async () => {
    const json = JSON.stringify(exportPayload(data), null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const file = new File([blob], fileName, { type: 'application/json' });
    // On Android, the share sheet lets you save straight to Drive/Files.
    const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
    if (nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title: 'VCE Study Hub backup' });
        setMsg('Backup shared.');
        return;
      } catch {
        /* user cancelled – fall back to download */
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMsg('Backup downloaded.');
  };

  const onFile = async (f: File | undefined, mode: 'merge' | 'replace') => {
    if (!f) return;
    try {
      const v = validateImport(JSON.parse(await f.text()));
      if (!v.ok) return setMsg('Import failed: ' + v.error);
      if (mode === 'replace' && !window.confirm('Replace ALL current data with this backup?')) return;
      replaceAll(mode === 'merge' ? mergeData(data, v.data) : v.data);
      setMsg(`Imported ${v.data.resources.length} resources, ${v.data.questions.length} questions, ${v.data.tasks.length} tasks (${mode}).`);
    } catch (e) {
      setMsg('Import failed: ' + (e as Error).message);
    }
  };

  const [mode, setMode] = useState<'merge' | 'replace'>('merge');

  return (
    <Card title="Backup & restore">
      <p className="muted small">
        Data is saved in this browser automatically. Export a JSON backup regularly, especially before clearing browser data.
      </p>
      <div className="kv"><span>Resources</span><strong>{data.resources.length}</strong></div>
      <div className="kv"><span>Questions</span><strong>{data.questions.length}</strong></div>
      <div className="kv"><span>Tasks</span><strong>{data.tasks.length}</strong></div>
      <div className="kv"><span>Topics</span><strong>{data.topics.length}</strong></div>
      <div className="btn-row">
        <button className="btn primary" onClick={exportJson}>Export JSON backup</button>
        <button className="btn" onClick={() => { setMode('merge'); fileRef.current?.click(); }}>Import (merge)</button>
        <button className="btn ghost" onClick={() => { setMode('replace'); fileRef.current?.click(); }}>Import (replace)</button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          void onFile(e.target.files?.[0], mode);
          e.target.value = '';
        }}
      />
      {msg && <p className="notice">{msg}</p>}
      <details className="danger-zone">
        <summary>Reset all data</summary>
        <p className="small">Erases everything on this device. If cloud sync is on, deletions will sync to your other devices.</p>
        <button
          className="btn danger"
          onClick={() => {
            if (window.confirm('Erase ALL data on this device? Export a backup first if unsure.')) {
              const fresh = emptyData();
              const tomb: Record<string, string> = { ...data.deleted };
              const t = new Date().toISOString();
              [...data.resources, ...data.questions, ...data.tasks, ...data.topics].forEach((r) => (tomb[r.id] = t));
              replaceAll({ ...fresh, deleted: tomb });
              setMsg('All data reset.');
            }
          }}
        >
          Erase everything
        </button>
      </details>
    </Card>
  );
}

function CloudCard() {
  const { syncState, syncNow, refreshSyncState, userEmail } = useStore();
  const cfg = sync.getCloudConfig();
  const fromBuild = sync.isConfigFromBuild();
  const [url, setUrl] = useState(cfg?.url ?? '');
  const [key, setKey] = useState(cfg?.anonKey ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg('');
    try {
      await fn();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const statusBadge = {
    off: <Badge>Not set up</Badge>,
    'signed-out': <Badge tone="warn">Signed out</Badge>,
    syncing: <Badge tone="info">Syncing…</Badge>,
    ok: <Badge tone="good">Synced</Badge>,
    error: <Badge tone="bad">Error</Badge>,
  }[syncState.status];

  return (
    <Card title="Cloud sync (phone ↔ computer)" action={statusBadge}>
      {!cfg && (
        <>
          <p className="small">
            Sync uses a free <b>Supabase</b> project that you own. Enter its Project URL and <b>publishable / anon</b> key. Never paste the secret or service_role key.{' '}
            <a className="link" href={REPO_DOCS} target="_blank" rel="noopener noreferrer">Setup guide ↗</a>
          </p>
          <div className="form-grid">
            <Field label="Project URL" wide>
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://xxxx.supabase.co" autoComplete="off" />
            </Field>
            <Field label="Publishable (anon) key" wide>
              <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="sb_publishable_… or eyJ…" autoComplete="off" spellCheck={false} />
            </Field>
          </div>
          <button
            className="btn primary"
            onClick={() => {
              const err = sync.checkConfig({ url, anonKey: key });
              if (err) return setMsg(err);
              sync.saveCloudConfig({ url, anonKey: key });
              setMsg('Saved. Now create an account or sign in.');
              void refreshSyncState();
            }}
          >
            Save connection
          </button>
        </>
      )}

      {cfg && !userEmail && (
        <>
          <p className="small muted">Connected to {new URL(cfg.url).host}. Use the same email and password on every device.</p>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              void run(async () => {
                await sync.signIn(email, password);
                await refreshSyncState();
                await syncNow();
                setMsg('Signed in.');
              });
            }}
          >
            <Field label="Email" wide>
              <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Password" wide>
              <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
            </Field>
            <div className="btn-row wide">
              <button className="btn primary" type="submit" disabled={busy}>Sign in</button>
              <button
                className="btn"
                type="button"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    const r = await sync.signUp(email, password);
                    if (r.needsConfirmation) setMsg('Account created. Check your email to confirm, then sign in here.');
                    else {
                      await refreshSyncState();
                      await syncNow();
                      setMsg('Account created and signed in.');
                    }
                  })
                }
              >
                Create account
              </button>
            </div>
          </form>
        </>
      )}

      {cfg && userEmail && (
        <>
          <div className="kv"><span>Signed in as</span><strong>{userEmail}</strong></div>
          {syncState.status === 'ok' && <div className="kv"><span>Last sync</span><span>{new Date(syncState.at).toLocaleTimeString('en-AU')}</span></div>}
          {syncState.status === 'error' && <p className="notice bad">{syncState.message}</p>}
          <p className="muted small">Changes sync automatically a few seconds after you edit, and whenever you return to the app.</p>
          <div className="btn-row">
            <button className="btn primary" disabled={busy} onClick={() => void run(syncNow)}>Sync now</button>
            <button className="btn ghost" disabled={busy} onClick={() => void run(async () => { await sync.signOut(); await refreshSyncState(); })}>Sign out</button>
          </div>
        </>
      )}

      {cfg && !fromBuild && (
        <button
          className="btn ghost sm"
          onClick={() => {
            if (!window.confirm('Disconnect cloud sync on this device? Your local data stays.')) return;
            void sync.signOut().finally(() => {
              sync.saveCloudConfig(null);
              void refreshSyncState();
            });
          }}
        >
          Disconnect project
        </button>
      )}
      {msg && <p className="notice">{msg}</p>}
    </Card>
  );
}
