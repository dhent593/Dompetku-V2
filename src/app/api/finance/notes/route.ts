import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';
import { mapNoteRow } from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const note = await req.json();
    const { data, error } = await client
      .from('notes')
      .insert({
        user_id: user.id,
        title: note.title,
        content: note.content,
        date: note.date,
        is_pinned: note.isPinned || false,
        tag: note.tag || 'Umum',
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 400 });
    }

    const res = NextResponse.json({ note: mapNoteRow(data) });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create note API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
