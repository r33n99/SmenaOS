-- Stable keyset pagination, including receipts recorded in the same microsecond.
create index sales_shift_history_idx on public.sales(business_id,shift_id,created_at desc,id desc);
create index expenses_shift_history_idx on public.expenses(business_id,shift_id,created_at desc,id desc);
