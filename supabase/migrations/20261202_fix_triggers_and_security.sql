-- ========================================================
-- Migration: Fix Transaction Sync Trigger & Security Hardening
-- Date: 2026-12-02
-- ========================================================

-- 1. Allow optional/flexible tenor on debts (remove forced DEFAULT 12)
ALTER TABLE public.debts
    ALTER COLUMN installment_count DROP DEFAULT;

-- 2. Harden handle_updated_at search_path
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = timezone('utc'::text, now());
    RETURN NEW;
END;
$$;

-- 3. Harden handle_new_user search_path
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, name, avatar_url)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', split_part(NEW.email, '@', 1)),
        COALESCE(NEW.raw_user_meta_data->>'avatar_url', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80')
    );

    RETURN NEW;
END;
$$;

-- 4. Fix pocket balance trigger:
--    - Supports bidirectional transfer (pocket_id + recipient)
--    - Uses exact arithmetic across OLD and NEW before final GREATEST(0, balance)
--    - Hardens SECURITY DEFINER with SET search_path = public
CREATE OR REPLACE FUNCTION public.sync_pocket_balance_on_transaction()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    uuid_pattern CONSTANT TEXT := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-5][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$';
    old_dest_uuid UUID := NULL;
    new_dest_uuid UUID := NULL;
    pid UUID;
    affected_ids UUID[] := ARRAY[]::UUID[];
BEGIN
    IF (TG_OP = 'DELETE' OR TG_OP = 'UPDATE') THEN
        IF OLD.category = 'transfer' AND OLD.recipient IS NOT NULL AND OLD.recipient ~ uuid_pattern THEN
            old_dest_uuid := OLD.recipient::uuid;
        END IF;

        IF OLD.pocket_id IS NOT NULL THEN
            affected_ids := array_append(affected_ids, OLD.pocket_id);
            IF OLD.category = 'transfer' OR OLD.type = 'expense' THEN
                UPDATE public.pockets
                SET balance = balance + OLD.amount, updated_at = timezone('utc'::text, now())
                WHERE id = OLD.pocket_id;
            ELSIF OLD.type = 'income' THEN
                UPDATE public.pockets
                SET balance = balance - OLD.amount, updated_at = timezone('utc'::text, now())
                WHERE id = OLD.pocket_id;
            END IF;
        END IF;

        IF old_dest_uuid IS NOT NULL THEN
            affected_ids := array_append(affected_ids, old_dest_uuid);
            UPDATE public.pockets
            SET balance = balance - OLD.amount, updated_at = timezone('utc'::text, now())
            WHERE id = old_dest_uuid;
        END IF;
    END IF;

    IF (TG_OP = 'INSERT' OR TG_OP = 'UPDATE') THEN
        IF NEW.category = 'transfer' AND NEW.recipient IS NOT NULL AND NEW.recipient ~ uuid_pattern THEN
            new_dest_uuid := NEW.recipient::uuid;
        END IF;

        IF NEW.pocket_id IS NOT NULL THEN
            affected_ids := array_append(affected_ids, NEW.pocket_id);
            IF NEW.category = 'transfer' OR NEW.type = 'expense' THEN
                UPDATE public.pockets
                SET balance = balance - NEW.amount, updated_at = timezone('utc'::text, now())
                WHERE id = NEW.pocket_id;
            ELSIF NEW.type = 'income' THEN
                UPDATE public.pockets
                SET balance = balance + NEW.amount, updated_at = timezone('utc'::text, now())
                WHERE id = NEW.pocket_id;
            END IF;
        END IF;

        IF new_dest_uuid IS NOT NULL THEN
            affected_ids := array_append(affected_ids, new_dest_uuid);
            UPDATE public.pockets
            SET balance = balance + NEW.amount, updated_at = timezone('utc'::text, now())
            WHERE id = new_dest_uuid;
        END IF;
    END IF;

    FOREACH pid IN ARRAY affected_ids LOOP
        UPDATE public.pockets
        SET balance = GREATEST(0, balance)
        WHERE id = pid AND balance < 0;
    END LOOP;

    RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS on_transaction_balance_sync ON public.transactions;
CREATE TRIGGER on_transaction_balance_sync
    AFTER INSERT OR UPDATE OR DELETE ON public.transactions
    FOR EACH ROW EXECUTE FUNCTION public.sync_pocket_balance_on_transaction();
