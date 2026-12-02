import { createClient, SupabaseClient, Session, User } from '@supabase/supabase-js';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import type { UserProfile } from '@/types';

export const ACCESS_TOKEN_COOKIE = 'mypocket_sb_at';
export const REFRESH_TOKEN_COOKIE = 'mypocket_sb_rt';

function getSupabaseEnv() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
  const configured = Boolean(
    url &&
      anonKey &&
      url !== 'https://your-project.supabase.co' &&
      url !== 'https://your-project-id.supabase.co' &&
      anonKey !== 'your-anon-key'
  );
  return { url, anonKey, configured };
}

export function isSupabaseServerConfigured(): boolean {
  return getSupabaseEnv().configured;
}

export function createAnonServerClient(): SupabaseClient {
  const { url, anonKey, configured } = getSupabaseEnv();
  return createClient(
    configured ? url : 'https://placeholder.supabase.co',
    configured ? anonKey : 'placeholder-anon-key',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}

export interface AuthServerContext {
  client: SupabaseClient;
  user: User | null;
  refreshedSession: Session | null;
}

export async function getAuthenticatedSupabase(): Promise<AuthServerContext> {
  const client = createAnonServerClient();
  if (!isSupabaseServerConfigured()) {
    return { client, user: null, refreshedSession: null };
  }

  const cookieStore = cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!accessToken && !refreshToken) {
    return { client, user: null, refreshedSession: null };
  }

  if (accessToken) {
    const { data: userData, error: userError } = await client.auth.getUser(accessToken);
    if (!userError && userData.user) {
      // Create an authenticated client bound to the verified JWT
      const { url, anonKey } = getSupabaseEnv();
      const authedClient = createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
        },
      });
      return { client: authedClient, user: userData.user, refreshedSession: null };
    }
  }

  if (refreshToken) {
    const { data: refreshData, error: refreshError } = await client.auth.refreshSession({
      refresh_token: refreshToken,
    });
    if (!refreshError && refreshData.session && refreshData.user) {
      const { url, anonKey } = getSupabaseEnv();
      const authedClient = createClient(url, anonKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${refreshData.session.access_token}`,
          },
        },
      });
      return {
        client: authedClient,
        user: refreshData.user,
        refreshedSession: refreshData.session,
      };
    }
  }

  return { client, user: null, refreshedSession: null };
}

export function applySessionCookies(response: NextResponse, session: Session | null): void {
  if (!session) return;
  const isProd = process.env.NODE_ENV === 'production';

  response.cookies.set(ACCESS_TOKEN_COOKIE, session.access_token, {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });

  if (session.refresh_token) {
    response.cookies.set(REFRESH_TOKEN_COOKIE, session.refresh_token, {
      httpOnly: true,
      secure: isProd,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30, // 30 days
    });
  }
}

export function clearSessionCookies(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production';
  response.cookies.set(ACCESS_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  response.cookies.set(REFRESH_TOKEN_COOKIE, '', {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
}

export function hashPinServer(pin: string, userId: string): string {
  const pepper = process.env.PIN_PEPPER || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'mypocket_pin_pepper';
  const salt = crypto.randomBytes(16).toString('hex');
  const digest = crypto
    .createHmac('sha256', pepper)
    .update(`${userId}:${salt}:${pin}`)
    .digest('hex');
  return `sha256:${salt}:${digest}`;
}

export function verifyPinHashServer(pin: string, storedHash: string | null | undefined, userId: string): {
  valid: boolean;
  needsRehash: boolean;
} {
  if (!storedHash || typeof storedHash !== 'string') {
    return { valid: false, needsRehash: false };
  }

  if (storedHash.startsWith('sha256:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return { valid: false, needsRehash: false };
    const [, salt, expectedDigest] = parts;
    const pepper = process.env.PIN_PEPPER || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'mypocket_pin_pepper';
    const actualDigest = crypto
      .createHmac('sha256', pepper)
      .update(`${userId}:${salt}:${pin}`)
      .digest('hex');
    const a = Buffer.from(actualDigest, 'hex');
    const b = Buffer.from(expectedDigest, 'hex');
    if (a.length !== b.length) return { valid: false, needsRehash: false };
    return { valid: crypto.timingSafeEqual(a, b), needsRehash: false };
  }

  // Legacy plaintext 4-digit PIN upgrade check
  if (/^\d{4}$/.test(storedHash)) {
    const a = Buffer.from(pin, 'utf8');
    const b = Buffer.from(storedHash, 'utf8');
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    return { valid, needsRehash: valid };
  }

  return { valid: false, needsRehash: false };
}

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function sanitizeProfileRow(data: Record<string, any> | null, fallbackUser?: User): UserProfile | null {
  if (!data && !fallbackUser) return null;
  const email = data?.email || fallbackUser?.email || '';
  const isDemo = email === 'smith@example.com';
  const hasExplicitPin =
    isDemo || Boolean(data?.pin_created || (data?.mpin_hash && data.mpin_hash !== '1234'));

  return {
    id: data?.id || fallbackUser?.id || '',
    name:
      data?.name ||
      fallbackUser?.user_metadata?.full_name ||
      fallbackUser?.user_metadata?.name ||
      email.split('@')[0] ||
      'User',
    email,
    avatarUrl:
      data?.avatar_url ||
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
    cardNumberMask: data?.card_number_mask || '.... 3245',
    cardExpiry: data?.card_expiry || '08/30',
    balance: Number(data?.balance || 0),
    totalBalance: Number(data?.total_balance || 0),
    isOnline: Boolean(data?.is_online ?? true),
    biometricEnabled: Boolean(data?.biometric_enabled ?? false),
    pinEnabled: isDemo
      ? Boolean(data?.pin_enabled ?? true)
      : Boolean(data?.pin_enabled && hasExplicitPin),
    pinCreated: hasExplicitPin,
    // NEVER send actual PIN or hash back to frontend!
    mPinHash: '',
  };
}
