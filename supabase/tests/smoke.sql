-- Run after stub.sql and the migrations: psql -v ON_ERROR_STOP=1 -f supabase/tests/smoke.sql
\set ON_ERROR_STOP 1
create function pg_temp.expect(p_label text, p_sql text, p_state text) returns void language plpgsql as $$
begin
  execute p_sql;
  if p_state <> 'ok' then raise exception '%: expected %, but it succeeded', p_label, p_state; end if;
exception when others then
  if sqlstate = p_state then return; end if;
  raise exception '%: expected %, got % %', p_label, p_state, sqlstate, sqlerrm;
end $$;
grant execute on function pg_temp.expect(text,text,text) to anon, authenticated, service_role;

insert into auth.users(id,email) values
  ('00000000-0000-0000-0000-000000000001','boss@x'), ('00000000-0000-0000-0000-000000000002','sam@x');

set role service_role;
select pg_temp.expect('first admin', $$select public.lv_admin('bootstrap',null,null,'00000000-0000-0000-0000-000000000001','{"full_name":"Boss","username":"boss","email":"boss@x.org","lab_name":"Lab"}')$$, 'ok');
select pg_temp.expect('second bootstrap', $$select public.lv_admin('bootstrap',null,null,null,'{"full_name":"Eve","username":"eve","email":"eve@x.org"}')$$, 'PT403');
select pg_temp.expect('admin adds member', $$select public.lv_admin('create','00000000-0000-0000-0000-000000000001',null,'00000000-0000-0000-0000-000000000002','{"full_name":"Sam","username":"sam","email":"sam@x.org","role":"MEMBER"}')$$, 'ok');
reset role;

set role anon;
select pg_temp.expect('anon sees setup status', $$select public.lv_api('GET','/setup/status')$$, 'ok');
select pg_temp.expect('anon cannot read samples', $$select public.lv_api('GET','/samples')$$, 'PT401');
select pg_temp.expect('anon cannot read tables', 'select * from lv.users', '42501');
select pg_temp.expect('anon cannot manage users', $$select public.lv_admin('bootstrap',null,null,null)$$, '42501');
reset role;

set role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000001"}',false);
select pg_temp.expect('admin adds fridge', $$select public.lv_api('POST','/fridges','{}','{"code":"F01","name":"One","location":"Room"}')$$, 'ok');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-000000000002"}',false);
select pg_temp.expect('member cannot add fridge', $$select public.lv_api('POST','/fridges','{}','{"code":"F02","name":"Two","location":"Room"}')$$, 'PT403');
select pg_temp.expect('member cannot list users', $$select public.lv_api('GET','/users')$$, 'PT403');
select pg_temp.expect('member cannot read tables', 'select * from lv.users', '42501');
select pg_temp.expect('member adds sample', $$select public.lv_api('POST','/samples','{}','{"box_id":1,"serial_from":"S001","serial_to":"S050","source_project":"P","date_stored":"2027-01-01"}')$$, 'ok');
select pg_temp.expect('overlap refused', $$select public.lv_api('POST','/samples','{}','{"box_id":2,"serial_from":"S040","serial_to":"S060","source_project":"P","date_stored":"2027-01-01"}')$$, 'PT409');
select pg_temp.expect('member cannot delete sample', $$select public.lv_api('DELETE','/samples/1')$$, 'PT403');
reset role;

do $$ begin
  assert (select count(*) from lv.boxes) = 400, 'a new fridge has 400 boxes';
  assert (select status from lv.boxes where id = 1) = 'OCCUPIED', 'box with a sample is occupied';
end $$;
\echo All database tests passed
