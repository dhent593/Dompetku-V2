import { NextRequest, NextResponse } from 'next/server';
import {
  createAnonServerClient,
  isSupabaseServerConfigured,
  applySessionCookies,
  sanitizeProfileRow,
} from '@/lib/server/supabaseServer';
import { createClient } from '@supabase/supabase-js';
import { INITIAL_USER } from '@/lib/dummyData';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!email || !password) {
      return NextResponse.json(
        { success: false, error: 'Email dan kata sandi wajib diisi.' },
        { status: 400 }
      );
    }

    // Demo account login
    if (email.toLowerCase() === 'smith@example.com' && password === 'password123') {
      return NextResponse.json({
        success: true,
        isDemo: true,
        user: { ...INITIAL_USER, mPinHash: '' },
      });
    }

    if (!isSupabaseServerConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Layanan autentikasi server belum dikonfigurasi.' },
        { status: 503 }
      );
    }

    const client = createAnonServerClient();
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user || !data.session) {
      const msg = error?.message?.toLowerCase() || '';
      if (msg.includes('email not confirmed')) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Email belum dikonfirmasi. Silakan matikan "Confirm email" di dashboard Supabase atau periksa kotak masuk email Anda.',
          },
          { status: 401 }
        );
      }
      if (msg.includes('invalid login credentials')) {
        return NextResponse.json(
          { success: false, error: 'Email atau kata sandi salah. Silakan periksa kembali.' },
          { status: 401 }
        );
      }
      return NextResponse.json(
        { success: false, error: error?.message || 'Gagal masuk. Silakan coba lagi.' },
        { status: 401 }
      );
    }

    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';
    const authedClient = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${data.session.access_token}` } },
    });

    const { data: profileData } = await authedClient
      .from('profiles')
      .select('*')
      .eq('id', data.user.id)
      .single();

    const userProfile = sanitizeProfileRow(profileData, data.user);
    const res = NextResponse.json({ success: true, user: userProfile });
    applySessionCookies(res, data.session);
    return res;
  } catch (err: any) {
    console.error('Login API error:', err);
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan pada server saat masuk.' },
      { status: 500 }
    );
  }
}
