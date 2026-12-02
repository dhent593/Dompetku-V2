import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = params.id;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid wishlist ID' }, { status: 400 });
    }

    const updates = await req.json();
    const payload: Record<string, any> = {};
    if (updates.title !== undefined) payload.title = updates.title;
    if (updates.estimatedPrice !== undefined) payload.estimated_price = Number(updates.estimatedPrice);
    if (updates.savedAmount !== undefined) payload.saved_amount = Number(updates.savedAmount);
    if (updates.targetDate !== undefined) payload.target_date = updates.targetDate || null;
    if (updates.priority !== undefined) payload.priority = updates.priority;
    if (updates.status !== undefined) payload.status = updates.status;
    if (updates.note !== undefined) payload.note = updates.note;
    if (updates.pocketId !== undefined) {
      payload.pocket_id = updates.pocketId && UUID_REGEX.test(updates.pocketId) ? updates.pocketId : null;
    }

    const { error } = await client
      .from('wishlists')
      .update(payload)
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Update wishlist API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = params.id;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid wishlist ID' }, { status: 400 });
    }

    const { error } = await client
      .from('wishlists')
      .delete()
      .eq('id', id)
      .eq('user_id', user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Delete wishlist API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
