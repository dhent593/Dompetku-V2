import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { category, monthlyLimit } = await req.json();
    const limit = Number(monthlyLimit);
    if (!category || isNaN(limit) || limit < 0) {
      return NextResponse.json({ error: 'Invalid budget payload' }, { status: 400 });
    }

    const { error } = await client
      .from('category_budgets')
      .upsert(
        {
          user_id: user.id,
          category,
          monthly_limit: limit,
        },
        { onConflict: 'user_id, category' }
      );

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Save budget API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const category = req.nextUrl.searchParams.get('category');
    if (!category) {
      return NextResponse.json({ error: 'Category is required' }, { status: 400 });
    }

    const { error } = await client
      .from('category_budgets')
      .delete()
      .eq('category', category)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Delete budget API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
