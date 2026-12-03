alter table public.sales drop constraint sales_void_consistent;
alter table public.sales add constraint sales_void_consistent check (
  (voided_at is null and void_reason is null and voided_by is null) or
  (voided_at is not null and void_reason is not null and
   char_length(trim(void_reason)) between 2 and 500 and voided_by is not null)
);
