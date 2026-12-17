import { createClient, type AuthChangeEvent, type Session, type User } from '@supabase/supabase-js';

const runtimeConfig = (
  globalThis as {
    __SOLVEX_CONFIG__?: {
      SUPABASE_URL?: string;
      SUPABASE_PUBLISHABLE_KEY?: string;
    };
  }
).__SOLVEX_CONFIG__;

export const supabaseUrl = (
  runtimeConfig?.SUPABASE_URL ||
  (typeof process !== 'undefined' ? process.env?.SUPABASE_URL : '') ||
  ''
).trim();
export const supabasePublishableKey = (
  runtimeConfig?.SUPABASE_PUBLISHABLE_KEY ||
  (typeof process !== 'undefined' ? process.env?.SUPABASE_PUBLISHABLE_KEY : '') ||
  ''
).trim();

if (!supabaseUrl || !supabasePublishableKey) {
  console.warn(
    'Supabase não configurado: defina SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY no arquivo .env.'
  );
}

const authLockQueues = new Map<string, Promise<unknown>>();

async function safeAuthLock<R>(
  name: string,
  _acquireTimeout: number,
  fn: () => Promise<R>
): Promise<R> {
  const prev = authLockQueues.get(name) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(() => fn());
  authLockQueues.set(name, next);
  try {
    return await next;
  } finally {
    if (authLockQueues.get(name) === next) {
      authLockQueues.delete(name);
    }
  }
}

export const supabase = createClient(
  supabaseUrl || 'https://placeholder.supabase.co',
  supabasePublishableKey || 'placeholder-key',
  {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
      lock: safeAuthLock,
    },
  }
);

export type SupabaseUser = User;
export type SupabaseSession = Session;
export type SupabaseAuthEvent = AuthChangeEvent;

export interface SupabaseAuthProviderSettings {
  email: boolean;
  google: boolean;
  mailerAutoconfirm: boolean;
}

export async function fetchSupabaseAuthProviders(): Promise<SupabaseAuthProviderSettings> {
  if (!supabaseUrl || !supabasePublishableKey) {
    return { email: true, google: false, mailerAutoconfirm: false };
  }
  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: {
        apikey: supabasePublishableKey,
      },
    });
    if (!res.ok) {
      return { email: true, google: false, mailerAutoconfirm: false };
    }
    const data = (await res.json()) as {
      external?: { email?: boolean; google?: boolean };
      mailer_autoconfirm?: boolean;
    };
    return {
      email: data.external?.email !== false,
      google: Boolean(data.external?.google),
      mailerAutoconfirm: Boolean(data.mailer_autoconfirm),
    };
  } catch {
    return { email: true, google: false, mailerAutoconfirm: false };
  }
}

export async function getActiveAuthHeaderValue(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    throw new Error('Sessão expirada. Faça login novamente para continuar.');
  }
  const token = data.session?.access_token;
  if (token) {
    return `Bearer ${token}`;
  }
  throw new Error('Faça login para continuar.');
}

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const authorization = await getActiveAuthHeaderValue();
  const headers = new Headers(init.headers);
  headers.set('Authorization', authorization);
  headers.set('X-Requested-With', 'SolvexSPA');
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, credentials: 'include' });
}

export async function signInWithSupabaseGoogle(): Promise<void> {
  const redirectTo = `${window.location.origin}/home`;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo },
  });
  if (error) {
    throw error;
  }
}

export async function signOutSupabase(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw error;
  }
}
