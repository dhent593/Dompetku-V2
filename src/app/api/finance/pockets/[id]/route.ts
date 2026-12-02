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
      return NextResponse.json({ error: 'Invalid pocket ID' }, { status: 400 });
    }

    const updates = await req.json();
    const payload: Record<string, any> = {};
    if (updates.name !== undefined) payload.name = updates.name;
    if (updates.balance !== undefined) payload.balance = Number(updates.balance);
    if (updates.targetAmount !== undefined) payload.target_amount = Number(updates.targetAmount);
    if (updates.color !== undefined) payload.color = updates.color;
    if (updates.iconName !== undefined) payload.icon_name = updates.iconName;
    if (updates.isAsset !== undefined) payload.is_asset = Boolean(updates.isAsset);

    let { error } = await client
      .from('pockets')
      .update(payload)
      .eq('id', id)
      .eq('user_id', user.id);

    if (error && (error.message?.includes('is_asset') || error.code === '42703') && payload.is_asset !== undefined) {
      delete payload.is_asset;
      const retry = await client
        .from('pockets')
        .update(payload)
        .eq('id', id)
        .eq('user_id', user.id);
      error = retry.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Update pocket API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const id = params.id;
    const nameParam = req.nextUrl.searchParams.get('name');

    if (UUID_REGEX.test(id)) {
      await client.from('pockets').delete().eq('id', id).eq('user_id', user.id);
    } else if (nameParam) {
      await client.from('pockets').delete().eq('name', nameParam).eq('user_id', user.id);
    } else {
      await client.from('pockets').delete().eq('name', id).eq('user_id', user.id);
    }

    const res = NextResponse.json({ ok: true });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err) {
    console.error('Delete pocket API error:', err);
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
