-- Application fees on a competition ("ค่าใช้จ่ายในการสมัคร"): a JSON array of
-- { "label", "amount", "note" } in display order. label is the heading students
-- see ("ค่าสมัครต่อทีม"), amount is whole baht (0 = free, null = no single price),
-- note is a short detail ("ภายใน 15 ม.ค."). Adds a column only: existing rows get
-- an empty list and nothing else changes.
alter table public.competitions
  add column if not exists fee_items jsonb not null default '[]'::jsonb;

alter table public.competitions
  drop constraint if exists competitions_fee_items_shape;
alter table public.competitions
  add constraint competitions_fee_items_shape
  check (jsonb_typeof(fee_items) = 'array' and jsonb_array_length(fee_items) <= 10);

notify pgrst, 'reload schema';
