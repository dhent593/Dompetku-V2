import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';
import { mapWishlistRow } from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const wish = await req.json();
    const { data, error } = await client
      .from('wishlists')
      .insert({
        user_id: user.id,
        title: wish.title,
        estimated_price: Number(wish.estimatedPrice),
        saved_amount: Number(wish.savedAmount || 0),
        target_date: wish.targetDate || null,
        priority: wish.priority || 'medium',
        status: wish.status || 'planned',
        note: wish.note || null,
        pocket_id: wish.pocketId && UUID_REGEX.test(wish.pocketId) ? wish.pocketId : null,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 400 });
    }

    const res = NextResponse.json({ wishlist: mapWishlistRow(data) });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create wishlist API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
