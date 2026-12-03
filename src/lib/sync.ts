import type { SupabaseClient, Session } from '@supabase/supabase-js';
import type { AppData } from '../types';

/**
 * Cloud sync via Supabase.
 *
 * Security model:
 *  - Only the PUBLIC anon/publishable key is ever used in the browser. It is safe
 *    to expose because every row is protected by Row Level Security
 *    (see supabase/schema.sql): a signed-in user can only read/write their own row.
 *  - The service_role key must NEVER be entered here. We refuse keys that look like it.
 */

export interface CloudConfig {
  url: string;
  anonKey: string;
}

const CFG_KEY = 'vce-study-hub:cloud-config';
const TABLE = 'study_data';

export function getCloudConfig(): CloudConfig | null {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl && envKey) return { url: envUrl, anonKey: envKey };
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (!raw) return null;
    const c = JSON.parse(raw) as CloudConfig;
    return c.url && c.anonKey ? c : null;
  } catch {
    return null;
  }
}

export const isConfigFromBuild = () => !!(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY);

/** Returns an error message, or null if acceptable. */
export function checkConfig(c: CloudConfig): string | null {
  let u: URL;
  try {
    u = new URL(c.url.trim());
  } catch {
    return 'Project URL is not a valid web address.';
  }
  if (u.protocol !== 'https:') return 'Project URL must start with https://';
  const key = c.anonKey.trim();
  if (key.startsWith('sb_secret_')) return 'That is a SECRET key. Use the publishable (anon) key only.';
  if (key.split('.').length === 3) {
    try {
      const payload = JSON.parse(atob(key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      if (payload.role === 'service_role') return 'That is the service_role key. Never use it in the app – use the anon key.';
    } catch {
      /* not decodable – let Supabase validate */
    }
  } else if (!key.startsWith('sb_publishable_')) {
    return 'Key should be the anon JWT or an sb_publishable_ key.';
  }
  return null;
}

export function saveCloudConfig(c: CloudConfig | null) {
  if (c) localStorage.setItem(CFG_KEY, JSON.stringify({ url: c.url.trim(), anonKey: c.anonKey.trim() }));
  else localStorage.removeItem(CFG_KEY);
  client = null;
  clientFor = '';
}

let client: SupabaseClient | null = null;
let clientFor = '';

/** Loads the Supabase library on demand so it is not in the initial download. */
export async function getClient(): Promise<SupabaseClient | null> {
  const c = getCloudConfig();
  if (!c) return null;
  const id = c.url + '|' + c.anonKey;
  if (!client || clientFor !== id) {
    const { createClient } = await import('@supabase/supabase-js');
    client = createClient(c.url, c.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'vce-study-hub-auth' },
    });
    clientFor = id;
  }
  return client;
}

export async function getSession(): Promise<Session | null> {
  const c = await getClient();
  if (!c) return null;
  const { data } = await c.auth.getSession();
  return data.session;
}

export async function signIn(email: string, password: string) {
  const c = await getClient();
  if (!c) throw new Error('Cloud sync is not configured.');
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email: string, password: string) {
  const c = await getClient();
  if (!c) throw new Error('Cloud sync is not configured.');
  const redirect = window.location.origin + window.location.pathname;
  const { data, error } = await c.auth.signUp({ email, password, options: { emailRedirectTo: redirect } });
  if (error) throw error;
  return { needsConfirmation: !data.session };
}

export async function signOut() {
  const c = await getClient();
  if (c) await c.auth.signOut();
}

export async function pullRemote(): Promise<{ data: AppData; updatedAt: string } | null> {
  const c = await getClient();
  const s = await getSession();
  if (!c || !s) throw new Error('Not signed in.');
  const { data, error } = await c.from(TABLE).select('data, updated_at').eq('user_id', s.user.id).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { data: data.data as AppData, updatedAt: data.updated_at as string };
}

export async function pushRemote(payload: AppData): Promise<void> {
  const c = await getClient();
  const s = await getSession();
  if (!c || !s) throw new Error('Not signed in.');
  const { error } = await c
    .from(TABLE)
    .upsert({ user_id: s.user.id, data: payload, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}
