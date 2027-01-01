-- Helpers ------------------------------------------------------------------
create function lv.fail(p_status int, p_message text, p_detail jsonb default null) returns void
language plpgsql set search_path = '' as $$
begin
  -- PostgREST turns SQLSTATE "PTxyz" into HTTP status xyz.
  raise exception using errcode = 'PT' || p_status, message = p_message, detail = coalesce(p_detail::text, '');
end $$;

create function lv.me() returns lv.users language plpgsql stable set search_path = '' as $$
declare u lv.users;
begin
  select * into u from lv.users where auth_id = auth.uid();
  if u.id is null then perform lv.fail(401, 'Could not validate credentials'); end if;
  if not u.is_active then perform lv.fail(403, 'User account is deactivated'); end if;
  return u;
end $$;

create function lv.require_admin() returns lv.users language plpgsql stable set search_path = '' as $$
declare u lv.users := lv.me();
begin
  if u.role <> 'ADMIN' then perform lv.fail(403, 'You do not have permission to perform this action'); end if;
  return u;
end $$;

create function lv.require_writer() returns lv.users language plpgsql stable set search_path = '' as $$
declare u lv.users := lv.me();
begin
  if u.role = 'VIEWER' then perform lv.fail(403, 'You do not have permission to perform this action'); end if;
  return u;
end $$;

-- Trimmed text from a request body, with the same limits the old API enforced.
create function lv.txt(b jsonb, k text, p_min int, p_max int, p_required boolean default false) returns text
language plpgsql immutable set search_path = '' as $$
declare v text := b->>k;
begin
  if v is null then
    if p_required then perform lv.fail(422, k || ': Field required'); end if;
    return null;
  end if;
  if length(v) < p_min then perform lv.fail(422, format('%s: must be at least %s characters', k, p_min)); end if;
  if p_max is not null and length(v) > p_max then perform lv.fail(422, format('%s: must be at most %s characters', k, p_max)); end if;
  return btrim(v);
end $$;

create function lv.ids(j jsonb) returns int[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(x order by o), '{}') from (
    select v::int x, min(ord) o from jsonb_array_elements_text(coalesce(j,'[]'::jsonb)) with ordinality t(v, ord) group by v::int
  ) s
$$;

create function lv.log(p_action text, p_type text, p_id text, p_label text, p_desc text,
                       p_prev jsonb, p_new jsonb, p_by int) returns void language sql set search_path = '' as $$
  insert into lv.activity_logs(action, entity_type, entity_id, entity_label, description, previous_value, new_value, performed_by_id)
  values (p_action, p_type, p_id, left(p_label,160), p_desc, p_prev, p_new, p_by)
$$;

create function lv.setting(p_key text, p_default text) returns text language sql stable set search_path = '' as $$
  select coalesce((select value from lv.app_settings where key = p_key), p_default)
$$;

-- Serial numbers -------------------------------------------------------------
create function lv.serial_prefix(v text) returns text language sql immutable set search_path = '' as $$
  select upper(case when btrim(v) ~ '[0-9]$' then regexp_replace(btrim(v), '[0-9]+$', '') else btrim(v) end)
$$;
create function lv.serial_number(v text) returns numeric language sql immutable set search_path = '' as $$
  select (substring(btrim(v) from '[0-9]+$'))::numeric
$$;

create function lv.ranges_overlap(fa text, ta text, fb text, tb text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare a text := upper(btrim(fa)); b text := upper(btrim(ta)); c text := upper(btrim(fb)); d text := upper(btrim(tb));
  na numeric := lv.serial_number(fa); nb numeric := lv.serial_number(ta);
  nc numeric := lv.serial_number(fb); nd numeric := lv.serial_number(tb);
begin
  if a = c or b = d or a = d or b = c then return true; end if;
  if na is not null and nb is not null and nc is not null and nd is not null
     and lv.serial_prefix(a) = lv.serial_prefix(b) and lv.serial_prefix(b) = lv.serial_prefix(c)
     and lv.serial_prefix(c) = lv.serial_prefix(d) then
    return least(na,nb) <= greatest(nc,nd) and least(nc,nd) <= greatest(na,nb);
  end if;
  if na is null and nb is null and nc is null and nd is null then
    return least(a,b) collate "C" <= greatest(c,d) collate "C" and least(c,d) collate "C" <= greatest(a,b) collate "C";
  end if;
  return false;
end $$;

create function lv.serial_matches(q text, f text, t text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare u text := upper(btrim(q)); n numeric := lv.serial_number(q); nf numeric := lv.serial_number(f); nt numeric := lv.serial_number(t);
begin
  if u = '' then return false; end if;
  if strpos(upper(f), u) > 0 or strpos(upper(t), u) > 0 then return true; end if;
  if n is not null and nf is not null and nt is not null
     and lv.serial_prefix(q) = lv.serial_prefix(f) and lv.serial_prefix(f) = lv.serial_prefix(t) then
    return n between least(nf,nt) and greatest(nf,nt);
  end if;
  return false;
end $$;

create function lv.has(hay text, needle text) returns boolean language sql immutable set search_path = '' as $$
  select coalesce(strpos(lower(hay), lower(needle)) > 0, false)
$$;

-- JSON shapes (match the old API responses) ----------------------------------
create function lv.brief(p_id int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',id,'full_name',full_name,'username',username,'role',role,'is_active',is_active)
  from lv.users where id = p_id
$$;

create function lv.user_json(u lv.users) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',u.id,'full_name',u.full_name,'username',u.username,'email',u.email,'role',u.role,
    'is_active',u.is_active,'is_demo',u.is_demo,'created_at',u.created_at,'updated_at',u.updated_at)
$$;

create function lv.user_detail(u lv.users) returns jsonb language sql stable set search_path = '' as $$
  select lv.user_json(u) || jsonb_build_object(
    'assigned_boxes_count', (select count(*) from lv.box_responsibilities r where r.user_id = u.id),
    'added_batches_count', (select count(*) from lv.sample_batches s where s.added_by_id = u.id),
    'responsible_batches_count', (select count(*) from lv.sample_batches s where s.responsible_user_id = u.id),
    'last_activity_at', (select max(created_at) from lv.activity_logs a where a.performed_by_id = u.id))
$$;

create function lv.box_users(p_box int) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(lv.brief(u.id) order by lower(u.full_name)), '[]'::jsonb)
  from lv.box_responsibilities r join lv.users u on u.id = r.user_id where r.box_id = p_box
$$;

create function lv.box_summary(p_id int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',b.id,'code',b.code,'location_code',b.location_code,'box_number',b.box_number,
    'status',b.status,'fridge_id',f.id,'fridge_code',f.code,'fridge_name',f.name,'unit_id',u.id,'unit_code',u.code,
    'tray_id',t.id,'tray_code',t.code,'notes',b.notes,
    'active_batch_count',(select count(*) from lv.sample_batches s where s.box_id=b.id and s.status='ACTIVE'),
    'responsible_users',lv.box_users(b.id),'updated_at',b.updated_at)
  from lv.boxes b join lv.fridges f on f.id=b.fridge_id join lv.units u on u.id=b.unit_id join lv.trays t on t.id=b.tray_id
  where b.id = p_id
$$;

create function lv.batch_in_box(s lv.sample_batches) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',s.id,'batch_code',s.batch_code,'serial_from',s.serial_from,'serial_to',s.serial_to,
    'source_project',s.source_project,'sample_type',s.sample_type,'date_stored',s.date_stored,'status',s.status,
    'notes',s.notes,'added_by',lv.brief(s.added_by_id),'responsible_user',lv.brief(s.responsible_user_id),
    'is_demo',s.is_demo,'created_at',s.created_at,'updated_at',s.updated_at)
$$;

create function lv.box_detail(p_id int) returns jsonb language plpgsql stable set search_path = '' as $$
declare r jsonb;
begin
  select lv.box_summary(b.id) || jsonb_build_object(
    'created_at', b.created_at,
    'created_by', lv.brief(f.created_by_id),
    'is_demo', b.is_demo,
    'sample_batches', (select coalesce(jsonb_agg(lv.batch_in_box(s) order by (s.status <> 'ACTIVE'), s.id desc), '[]'::jsonb)
                       from lv.sample_batches s where s.box_id = b.id),
    'responsibilities', (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'user',lv.brief(x.user_id),
                           'assigned_by',lv.brief(x.assigned_by_id),'assigned_at',x.assigned_at) order by x.id), '[]'::jsonb)
                         from lv.box_responsibilities x where x.box_id = b.id))
  into r from lv.boxes b join lv.fridges f on f.id=b.fridge_id where b.id = p_id;
  if r is null then perform lv.fail(404, 'Box not found'); end if;
  return r;
end $$;

create function lv.sample_json(p_id int, p_warnings jsonb default '[]'::jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select lv.batch_in_box(s) || jsonb_build_object('box_id',b.id,'box_location_code',b.location_code,'fridge_id',f.id,
    'fridge_code',f.code,'fridge_name',f.name,'unit_code',u.code,'tray_code',t.code,'box_code',b.code,
    'box_responsible_users',(select coalesce(jsonb_agg(lv.brief(r.user_id) order by r.id),'[]'::jsonb) from lv.box_responsibilities r where r.box_id=b.id),'overlap_warnings',p_warnings)
  from lv.sample_batches s join lv.boxes b on b.id=s.box_id join lv.fridges f on f.id=b.fridge_id
       join lv.units u on u.id=b.unit_id join lv.trays t on t.id=b.tray_id
  where s.id = p_id
$$;

create function lv.overlaps(p_from text, p_to text, p_exclude int) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('batch_id',s.id,'batch_code',s.batch_code,'serial_from',s.serial_from,
    'serial_to',s.serial_to,'box_location_code',b.location_code,'source_project',s.source_project) order by s.id), '[]'::jsonb)
  from lv.sample_batches s join lv.boxes b on b.id = s.box_id
  where s.status = 'ACTIVE' and s.id is distinct from p_exclude
    and lv.ranges_overlap(p_from, p_to, s.serial_from, s.serial_to)
$$;

create function lv.activity_json(a lv.activity_logs) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',a.id,'action',a.action,'entity_type',a.entity_type,'entity_id',a.entity_id,
    'entity_label',a.entity_label,'description',a.description,'previous_value',a.previous_value,
    'new_value',a.new_value,'performed_by',lv.brief(a.performed_by_id),'created_at',a.created_at)
$$;

create function lv.fridge_stats(p_id int) returns jsonb language sql stable set search_path = '' as $$
  with b as (
    select count(*) total, count(*) filter (where status='OCCUPIED') occ, count(*) filter (where status='EMPTY') emp,
           count(*) filter (where status='RESERVED') res, count(*) filter (where status='UNAVAILABLE') unav
    from lv.boxes where fridge_id = p_id)
  select jsonb_build_object(
    'total_units', (select count(*) from lv.units where fridge_id=p_id),
    'total_trays', (select count(*) from lv.trays t join lv.units u on u.id=t.unit_id where u.fridge_id=p_id),
    'total_boxes', b.total, 'occupied_boxes', b.occ, 'empty_boxes', b.emp, 'reserved_boxes', b.res,
    'unavailable_boxes', b.unav,
    'active_batches', (select count(*) from lv.sample_batches s join lv.boxes x on x.id=s.box_id
                       where x.fridge_id=p_id and s.status='ACTIVE'),
    'occupancy_percentage', case when b.total > 0 then round(b.occ*100.0/b.total, 1) else 0 end)
  from b
$$;

create function lv.fridge_json(f lv.fridges) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id',f.id,'code',f.code,'name',f.name,'location',f.location,'department',f.department,
    'temperature_info',f.temperature_info,'description',f.description,'notes',f.notes,'status',f.status,
    'is_demo',f.is_demo,'created_by',lv.brief(f.created_by_id),'created_at',f.created_at,'updated_at',f.updated_at,
    'stats',lv.fridge_stats(f.id))
$$;
