import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
} from '@/lib/server/supabaseServer';
import { mapAssetRow } from '@/lib/server/financeMappers';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const asset = await req.json();
    const { data, error } = await client
      .from('assets')
      .insert({
        user_id: user.id,
        name: asset.name,
        category: asset.category,
        current_value: Number(asset.currentValue),
        purchase_price: Number(asset.purchasePrice),
        purchase_date: asset.purchaseDate,
        notes: asset.notes,
      })
      .select('*')
      .single();

    if (error || !data) {
      return NextResponse.json({ error: error?.message || 'Insert failed' }, { status: 400 });
    }

    const res = NextResponse.json({ asset: mapAssetRow(data) });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Create asset API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
