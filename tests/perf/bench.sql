-- Times the queries each role's pages actually run, under RLS as that role. Prints milliseconds (warm = 2nd run).
create or replace function bench(label text, uid text, sql text) returns void language plpgsql as $$
declare t0 timestamptz; ms numeric; n bigint; i int;
begin
  perform set_config('request.jwt.claim.sub', uid, false);
  for i in 1..2 loop t0 := clock_timestamp(); execute 'select count(*) from (' || sql || ') q' into n; ms := extract(epoch from clock_timestamp() - t0) * 1000; end loop;
  raise notice '% | % rows | % ms', rpad(label, 62), lpad(n::text, 6), lpad(round(ms, 1)::text, 8);
end $$;
grant execute on function bench(text,text,text) to public;
