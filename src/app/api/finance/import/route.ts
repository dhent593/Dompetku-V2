import { NextRequest, NextResponse } from 'next/server';
import {
  getAuthenticatedSupabase,
  applySessionCookies,
  UUID_REGEX,
} from '@/lib/server/supabaseServer';
import {
  fetchUserPockets,
  mapPocketRow,
  mapTransactionRow,
  reconcilePocketBalances,
} from '@/lib/server/financeMappers';
import { computeTxDateGroup, getCategoryIconName } from '@/lib/utils';
import type { BatchImportRequest, Pocket } from '@/types';

export async function POST(req: NextRequest) {
  try {
    const { client, user, refreshedSession } = await getAuthenticatedSupabase();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = (await req.json()) as BatchImportRequest;
    const newPocketsInput = Array.isArray(body?.newPockets) ? body.newPockets : [];
    const txInputs = Array.isArray(body?.transactions) ? body.transactions : [];
    const adjustPocketBalances = Boolean(body?.adjustPocketBalances);

    if (txInputs.length === 0) {
      return NextResponse.json({ error: 'Tidak ada transaksi yang valid untuk diimpor.' }, { status: 400 });
    }
    if (txInputs.length > 2000) {
      return NextResponse.json({ error: 'Maksimal 2.000 baris transaksi per sekali import.' }, { status: 400 });
    }

    const existingPockets = await fetchUserPockets(client, user.id);
    const pocketsById = new Map<string, Pocket>(existingPockets.map((p) => [p.id, p]));
    const pocketsByLowerName = new Map<string, Pocket>(
      existingPockets.map((p) => [p.name.trim().toLowerCase(), p])
    );

    // Track expected balances in memory BEFORE committing inserts
    const expected = new Map<string, number>();
    for (const p of existingPockets) {
      expected.set(p.id, p.balance);
    }

    // Track virtual new pockets before creating them so we can validate negative balances first
    const virtualNewPockets = new Map<
      string,
      { name: string; initialBalance: number; balance: number; color: string; iconName: string; isAsset: boolean }
    >();

    for (const np of newPocketsInput) {
      const cleanName = String(np.name || '').trim();
      if (!cleanName) continue;

      const existing = pocketsByLowerName.get(cleanName.toLowerCase());
      if (existing) {
        // Already exists on server; map virtual ref to existing pocket
        virtualNewPockets.set(np.tempKey, {
          name: existing.name,
          initialBalance: existing.balance,
          balance: existing.balance,
          color: existing.color,
          iconName: existing.iconName,
          isAsset: Boolean(existing.isAsset),
        });
        continue;
      }

      const initBal = Math.max(0, Math.round(Number(np.initialBalance) || 0));
      virtualNewPockets.set(np.tempKey, {
        name: cleanName,
        initialBalance: initBal,
        balance: initBal,
        color: np.color || '#635BFF',
        iconName: np.iconName || 'Wallet',
        isAsset: Boolean(np.isAsset),
      });
    }

    // Pre-validate all transactions and compute net delta on existing & virtual new pockets
    for (let i = 0; i < txInputs.length; i++) {
      const tx = txInputs[i];
      const amount = Math.round(Number(tx.amount) || 0);
      if (!tx.date || amount <= 0 || isNaN(amount)) {
        return NextResponse.json(
          { error: `Baris #${i + 1} memiliki tanggal atau nominal tidak valid.` },
          { status: 400 }
        );
      }

      if (adjustPocketBalances) {
        const applyDelta = (ref: string | undefined, delta: number) => {
          if (!ref) return;
          if (ref.startsWith('id:')) {
            const id = ref.slice(3);
            if (UUID_REGEX.test(id) && expected.has(id)) {
              expected.set(id, (expected.get(id) ?? 0) + delta);
            }
          } else if (ref.startsWith('new:')) {
            const key = ref.slice(4);
            const virt = virtualNewPockets.get(key);
            if (virt) {
              const existing = pocketsByLowerName.get(virt.name.toLowerCase());
              if (existing) {
                expected.set(existing.id, (expected.get(existing.id) ?? 0) + delta);
              } else {
                virt.balance += delta;
              }
            }
          }
        };

        const hasBothRefs = Boolean(tx.isInternalTransfer && tx.pocketRef && tx.recipientRef && tx.pocketRef !== tx.recipientRef);
        if (hasBothRefs) {
          applyDelta(tx.pocketRef, -amount);
          applyDelta(tx.recipientRef, amount);
        } else {
          applyDelta(tx.pocketRef, tx.type === 'income' ? amount : -amount);
        }
      }
    }

    // Verify no negative resulting balance when adjustPocketBalances is enabled
    if (adjustPocketBalances) {
      for (const [pid, bal] of Array.from(expected.entries())) {
        const orig = pocketsById.get(pid)?.balance ?? 0;
        if (bal < 0 && bal < orig) {
          const name = pocketsById.get(pid)?.name || 'Kantong';
          return NextResponse.json(
            {
              error: `Saldo akhir kantong "${name}" menjadi minus (${bal.toLocaleString('id-ID')}). Tambahkan Saldo Awal atau pilih mode Hanya Impor Riwayat.`,
            },
            { status: 400 }
          );
        }
      }
      for (const virt of Array.from(virtualNewPockets.values())) {
        if (!pocketsByLowerName.has(virt.name.toLowerCase()) && virt.balance < 0) {
          return NextResponse.json(
            {
              error: `Saldo akhir kantong baru "${virt.name}" menjadi minus (${virt.balance.toLocaleString('id-ID')}). Tambahkan Saldo Awal atau pilih mode Hanya Impor Riwayat.`,
            },
            { status: 400 }
          );
        }
      }
    }

    // 1. Create new pockets on Supabase
    const tempKeyToServerPocket = new Map<string, Pocket>();
    let createdPocketsCount = 0;

    for (const np of newPocketsInput) {
      const cleanName = String(np.name || '').trim();
      if (!cleanName) continue;

      const existing = pocketsByLowerName.get(cleanName.toLowerCase());
      if (existing) {
        tempKeyToServerPocket.set(np.tempKey, existing);
        continue;
      }

      const virt = virtualNewPockets.get(np.tempKey);
      const safeInitial = virt ? virt.initialBalance : Math.max(0, Math.round(Number(np.initialBalance) || 0));
      const finalBal = virt ? virt.balance : safeInitial;

      const basePayload = {
        user_id: user.id,
        name: cleanName,
        balance: safeInitial,
        target_amount: Math.max(finalBal, safeInitial, 1000000),
        color: np.color || '#635BFF',
        icon_name: np.iconName || 'Wallet',
      };

      let insertRes = await client
        .from('pockets')
        .insert({ ...basePayload, is_asset: Boolean(np.isAsset) })
        .select('*')
        .single();

      if (insertRes.error && (insertRes.error.message?.includes('is_asset') || insertRes.error.code === '42703')) {
        insertRes = await client.from('pockets').insert(basePayload).select('*').single();
      }

      if (insertRes.error || !insertRes.data) {
        return NextResponse.json(
          { error: insertRes.error?.message || `Gagal membuat kantong "${cleanName}".` },
          { status: 400 }
        );
      }

      const mapped = mapPocketRow(insertRes.data);
      pocketsById.set(mapped.id, mapped);
      pocketsByLowerName.set(mapped.name.toLowerCase(), mapped);
      tempKeyToServerPocket.set(np.tempKey, mapped);
      expected.set(mapped.id, Math.max(0, finalBal));
      createdPocketsCount++;
    }

    const resolveServerPocket = (ref?: string): Pocket | undefined => {
      if (!ref) return undefined;
      if (ref.startsWith('id:')) {
        return pocketsById.get(ref.slice(3));
      }
      if (ref.startsWith('new:')) {
        return tempKeyToServerPocket.get(ref.slice(4));
      }
      return undefined;
    };

    // 2. Build bulk transaction rows (sorted chronologically to play cleanly with DB triggers)
    const nowMs = Date.now();
    const indexedTxs = txInputs.map((tx, idx) => ({ tx, idx })).sort((a, b) => a.tx.date.localeCompare(b.tx.date));

    const insertRows = indexedTxs.map(({ tx, idx }) => {
      const srcPocket = resolveServerPocket(tx.pocketRef);
      const dstPocket = resolveServerPocket(tx.recipientRef);
      const isInternal = Boolean(
        tx.isInternalTransfer && srcPocket && dstPocket && srcPocket.id !== dstPocket.id
      );
      const finalType: 'income' | 'expense' = isInternal ? 'expense' : tx.type;
      const finalCategory = isInternal ? 'transfer' : tx.category;
      const amount = Math.round(Number(tx.amount));

      const parts = tx.date.split('-');
      const noonDate = new Date(
        parseInt(parts[0], 10),
        parseInt(parts[1], 10) - 1,
        parseInt(parts[2], 10),
        12,
        0,
        0,
        0
      );
      const ts = (!isNaN(noonDate.getTime()) ? noonDate.getTime() : nowMs) + idx * 1000;

      return {
        user_id: user.id,
        title: String(tx.title || '').trim() || (finalType === 'income' ? 'Pemasukan' : 'Pengeluaran'),
        category: finalCategory,
        amount,
        type: finalType,
        date: tx.date,
        date_group: computeTxDateGroup(tx.date),
        time: '12:00 PM',
        timestamp: ts,
        icon_name: getCategoryIconName(finalCategory, finalType),
        recipient: isInternal && dstPocket ? dstPocket.id : null,
        note: tx.note?.trim() || '',
        pocket_id: srcPocket ? srcPocket.id : null,
        pocket_name: srcPocket ? srcPocket.name : 'Pembayaran Manual',
      };
    });

    // Chunk insert (200 rows per batch)
    const CHUNK_SIZE = 200;
    for (let i = 0; i < insertRows.length; i += CHUNK_SIZE) {
      const chunk = insertRows.slice(i, i + CHUNK_SIZE);
      const { error: txErr } = await client.from('transactions').insert(chunk);
      if (txErr) {
        return NextResponse.json(
          { error: txErr.message || 'Gagal menyimpan baris transaksi ke server.' },
          { status: 400 }
        );
      }
    }

    // 3. Reconcile pocket balances once so final balances match exact expected values
    const finalPockets = await reconcilePocketBalances(client, user.id, expected);

    const { data: allTxRows } = await client
      .from('transactions')
      .select('*')
      .eq('user_id', user.id)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false });

    const res = NextResponse.json({
      ok: true,
      importedCount: insertRows.length,
      createdPocketsCount,
      pockets: finalPockets,
      transactions: (allTxRows || []).map(mapTransactionRow),
    });
    applySessionCookies(res, refreshedSession);
    return res;
  } catch (err: any) {
    console.error('Batch import API error:', err);
    return NextResponse.json({ error: err?.message || 'Server error saat import' }, { status: 500 });
  }
}
