import { NextRequest, NextResponse } from 'next/server';
import {
  createAnonServerClient,
  isSupabaseServerConfigured,
  applySessionCookies,
  sanitizeProfileRow,
} from '@/lib/server/supabaseServer';
import { createClient } from '@supabase/supabase-js';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!name || !email || !password) {
      return NextResponse.json(
        { success: false, error: 'Mohon lengkapi semua kolom pendaftaran.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, error: 'Kata sandi minimal 6 karakter.' },
        { status: 400 }
      );
    }

    if (!isSupabaseServerConfigured()) {
      return NextResponse.json(
        { success: false, error: 'Layanan pendaftaran server belum dikonfigurasi.' },
        { status: 503 }
      );
    }

    const client = createAnonServerClient();
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: name,
          name,
        },
      },
    });

    if (error) {
      if (error.message.toLowerCase().includes('already registered')) {
        return NextResponse.json(
          { success: false, error: 'Email ini sudah terdaftar. Silakan langsung Masuk.' },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { success: false, error: error.message || 'Pendaftaran gagal.' },
        { status: 400 }
      );
    }

    if (!data.user) {
      return NextResponse.json(
        { success: false, error: 'Pendaftaran gagal. Silakan coba lagi.' },
        { status: 400 }
      );
    }

    if (data.session) {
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

      const profile = sanitizeProfileRow(profileData, data.user);
      const res = NextResponse.json({ success: true, user: profile });
      applySessionCookies(res, data.session);
      return res;
    }

    // Email confirmation required or no immediate session
    return NextResponse.json({
      success: true,
      requiresConfirmation: true,
      user: sanitizeProfileRow(null, data.user),
    });
  } catch (err: any) {
    console.error('Register API error:', err);
    return NextResponse.json(
      { success: false, error: 'Terjadi kesalahan saat mendaftar.' },
      { status: 500 }
    );
  }
}
