import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppData, CollectionKey, Question, Resource, Settings, StudyTask, Topic } from '../types';
import { emptyData } from '../data/seed';
import { mergeData, validateImport } from '../lib/logic';
import { nowIso } from '../lib/util';
import * as sync from '../lib/sync';

const STORAGE_KEY = 'vce-study-hub:data:v1';

type RecordOf<K extends CollectionKey> = K extends 'resources'
  ? Resource
  : K extends 'questions'
    ? Question
    : K extends 'topics'
      ? Topic
      : StudyTask;

export type SyncState =
  | { status: 'off' }
  | { status: 'signed-out' }
  | { status: 'syncing' }
  | { status: 'ok'; at: string }
  | { status: 'error'; message: string };

interface StoreApi {
  data: AppData;
  upsert<K extends CollectionKey>(key: K, rec: RecordOf<K>): void;
  upsertMany<K extends CollectionKey>(key: K, recs: RecordOf<K>[]): void;
  remove(key: CollectionKey, id: string): void;
  updateSettings(patch: Partial<Settings>): void;
  replaceAll(data: AppData): void;
  syncState: SyncState;
  syncNow(): Promise<void>;
  refreshSyncState(): Promise<void>;
  userEmail: string;
}

const Ctx = createContext<StoreApi | null>(null);

export function loadLocal(): AppData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const v = validateImport(JSON.parse(raw));
      if (v.ok) return v.data;
    }
  } catch {
    /* fall through to fresh data */
  }
  return emptyData();
}

export function StoreProvider({ children, initial }: { children: ReactNode; initial?: AppData }) {
  const [data, setData] = useState<AppData>(() => initial ?? loadLocal());
  const [syncState, setSyncState] = useState<SyncState>({ status: sync.getCloudConfig() ? 'signed-out' : 'off' });
  const [userEmail, setUserEmail] = useState('');
  const dataRef = useRef(data);
  dataRef.current = data;
  const lastSynced = useRef<string>('');
  const syncing = useRef(false);

  // Persist locally on every change.
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      /* storage full or blocked */
    }
  }, [data]);

  const mutate = useCallback((fn: (d: AppData) => AppData) => setData((d) => fn(d)), []);

  const upsert = useCallback<StoreApi['upsert']>(
    (key, rec) =>
      mutate((d) => {
        const stamped = { ...rec, updatedAt: nowIso() };
        const list = d[key] as unknown as { id: string }[];
        const idx = list.findIndex((x) => x.id === rec.id);
        const next = idx >= 0 ? list.map((x, i) => (i === idx ? stamped : x)) : [stamped, ...list];
        return { ...d, [key]: next };
      }),
    [mutate],
  );

  const upsertMany = useCallback<StoreApi['upsertMany']>(
    (key, recs) =>
      mutate((d) => {
        const t = nowIso();
        const list = [...(d[key] as unknown as { id: string }[])];
        for (const r of recs) {
          const stamped = { ...r, updatedAt: t };
          const idx = list.findIndex((x) => x.id === r.id);
          if (idx >= 0) list[idx] = stamped;
          else list.unshift(stamped);
        }
        return { ...d, [key]: list };
      }),
    [mutate],
  );

  const remove = useCallback(
    (key: CollectionKey, id: string) =>
      mutate((d) => ({
        ...d,
        [key]: (d[key] as { id: string }[]).filter((x) => x.id !== id),
        deleted: { ...d.deleted, [id]: nowIso() },
      })),
    [mutate],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => mutate((d) => ({ ...d, settings: { ...d.settings, ...patch, updatedAt: nowIso() } })),
    [mutate],
  );

  const replaceAll = useCallback((nd: AppData) => setData(nd), []);

  const refreshSyncState = useCallback(async () => {
    if (!sync.getCloudConfig()) {
      setSyncState({ status: 'off' });
      setUserEmail('');
      return;
    }
    try {
      const s = await sync.getSession();
      setUserEmail(s?.user.email ?? '');
      if (!s) setSyncState({ status: 'signed-out' });
    } catch (e) {
      setSyncState({ status: 'error', message: (e as Error).message });
    }
  }, []);

  const syncNow = useCallback(async () => {
    if (syncing.current) return;
    if (!sync.getCloudConfig()) return setSyncState({ status: 'off' });
    const s = await sync.getSession().catch(() => null);
    if (!s) return setSyncState({ status: 'signed-out' });
    syncing.current = true;
    setSyncState({ status: 'syncing' });
    try {
      const remote = await sync.pullRemote();
      let merged = dataRef.current;
      if (remote) {
        const v = validateImport(remote.data);
        if (v.ok) merged = mergeData(dataRef.current, v.data);
      }
      const json = JSON.stringify(merged);
      if (json !== JSON.stringify(dataRef.current)) setData(merged);
      if (!remote || json !== JSON.stringify(remote.data)) await sync.pushRemote(merged);
      lastSynced.current = json;
      setSyncState({ status: 'ok', at: nowIso() });
    } catch (e) {
      setSyncState({ status: 'error', message: (e as Error).message || 'Sync failed' });
    } finally {
      syncing.current = false;
    }
  }, []);

  // Initial session check + sync, and re-sync when the tab regains focus.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      await refreshSyncState();
      if (!cancelled) await syncNow();
    })();
    const onVis = () => {
      if (document.visibilityState === 'visible') void syncNow();
    };
    document.addEventListener('visibilitychange', onVis);
    let unsub: (() => void) | undefined;
    void sync.getClient().then((c) => {
      if (cancelled || !c) return;
      const sub = c.auth.onAuthStateChange(() => {
        void refreshSyncState();
      });
      unsub = () => sub.data.subscription.unsubscribe();
    });
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      unsub?.();
    };
  }, [refreshSyncState, syncNow]);

  // Debounced push after local edits.
  useEffect(() => {
    if (syncState.status === 'off' || syncState.status === 'signed-out') return;
    if (JSON.stringify(data) === lastSynced.current) return;
    const t = setTimeout(() => void syncNow(), 2500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  const api = useMemo<StoreApi>(
    () => ({ data, upsert, upsertMany, remove, updateSettings, replaceAll, syncState, syncNow, refreshSyncState, userEmail }),
    [data, upsert, upsertMany, remove, updateSettings, replaceAll, syncState, syncNow, refreshSyncState, userEmail],
  );
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useStore(): StoreApi {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore must be used inside StoreProvider');
  return v;
}
