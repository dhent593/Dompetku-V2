-- Composite index for fast monthly, yearly, and reverse-chronological transaction queries
CREATE INDEX IF NOT EXISTS idx_transactions_user_date_desc
ON public.transactions (user_id, date DESC, created_at DESC);
