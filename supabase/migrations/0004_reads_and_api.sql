create function lv.paginate(total bigint, page int, size int, items jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object('items',items,'total',total,'page',page,'page_size',size,
    'total_pages', greatest(1, ceil(total::numeric/size)::int))
$$;

create function lv.sample_list(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare pg int := greatest(coalesce((p->>'page')::int,1),1); sz int := least(greatest(coalesce((p->>'page_size')::int,25),1),200);
  q text := nullif(btrim(p->>'search'),''); v_sort text := coalesce(p->>'sort_by','date_stored');
  asc_ boolean := lower(coalesce(p->>'sort_dir','desc')) <> 'desc'; ids int[]; items jsonb;
begin
  select array_agg(s.id order by
    case when asc_ then case v_sort when 'batch_code' then s.batch_code when 'source_project' then s.source_project when 'status' then s.status
      when 'created_at' then to_char(s.created_at at time zone 'utc','YYYYMMDDHH24MISSUS') else s.date_stored::text end end asc,
    case when not asc_ then case v_sort when 'batch_code' then s.batch_code when 'source_project' then s.source_project when 'status' then s.status
      when 'created_at' then to_char(s.created_at at time zone 'utc','YYYYMMDDHH24MISSUS') else s.date_stored::text end end desc,
    s.id desc)
  into ids
  from lv.sample_batches s join lv.boxes b on b.id=s.box_id
  where (p->>'fridge_id' is null or b.fridge_id=(p->>'fridge_id')::int)
    and (p->>'box_id' is null or s.box_id=(p->>'box_id')::int)
    and (p->>'status' is null or s.status=p->>'status')
    and (nullif(btrim(p->>'sample_type'),'') is null or lv.has(s.sample_type, btrim(p->>'sample_type')))
    and (nullif(btrim(p->>'source_project'),'') is null or lv.has(s.source_project, btrim(p->>'source_project')))
    and (p->>'added_by_id' is null or s.added_by_id=(p->>'added_by_id')::int)
    and (p->>'responsible_user_id' is null or s.responsible_user_id=(p->>'responsible_user_id')::int)
    and (q is null or lv.has(s.batch_code,q) or lv.has(s.source_project,q) or lv.has(s.sample_type,q)
         or lv.has(b.location_code,q) or lv.has(s.notes,q) or lv.serial_matches(q,s.serial_from,s.serial_to));
  ids := coalesce(ids,'{}');
  select coalesce(jsonb_agg(lv.sample_json(x) order by o),'[]'::jsonb) into items
    from unnest(ids[(pg-1)*sz+1 : pg*sz]) with ordinality t(x,o);
  return lv.paginate(cardinality(ids), pg, sz, items);
end $$;

create function lv.box_list(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare pg int := greatest(coalesce((p->>'page')::int,1),1); sz int := least(greatest(coalesce((p->>'page_size')::int,25),1),200);
  v_sort text := coalesce(p->>'sort_by','location_code'); d boolean := lower(coalesce(p->>'sort_dir','asc'))='desc';
  ids int[]; items jsonb;
begin
  select array_agg(b.id order by
    case when not d then case v_sort when 'status' then b.status when 'updated_at' then to_char(b.updated_at at time zone 'utc','YYYYMMDDHH24MISSUS') else b.location_code end end asc,
    case when d then case v_sort when 'status' then b.status when 'updated_at' then to_char(b.updated_at at time zone 'utc','YYYYMMDDHH24MISSUS') else b.location_code end end desc,
    b.location_code)
  into ids
  from lv.boxes b join lv.units u on u.id=b.unit_id join lv.trays t on t.id=b.tray_id
  where (nullif(btrim(p->>'search'),'') is null or lv.has(b.location_code, btrim(p->>'search')))
    and (p->>'fridge_id' is null or b.fridge_id=(p->>'fridge_id')::int)
    and (nullif(btrim(p->>'unit_code'),'') is null or u.code=upper(btrim(p->>'unit_code')))
    and (nullif(btrim(p->>'tray_code'),'') is null or t.code=upper(btrim(p->>'tray_code')))
    and (p->>'status' is null or b.status=p->>'status')
    and (p->>'responsible_user_id' is null or exists(select 1 from lv.box_responsibilities r where r.box_id=b.id and r.user_id=(p->>'responsible_user_id')::int));
  ids := coalesce(ids,'{}');
  select coalesce(jsonb_agg(lv.box_summary(x) order by o),'[]'::jsonb) into items
    from unnest(ids[(pg-1)*sz+1 : pg*sz]) with ordinality t(x,o);
  return lv.paginate(cardinality(ids), pg, sz, items);
end $$;

create function lv.activity_list(me lv.users, p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare pg int := greatest(coalesce((p->>'page')::int,1),1); sz int := least(greatest(coalesce((p->>'page_size')::int,25),1),200);
  q text := nullif(btrim(p->>'search'),''); uid int := (p->>'user_id')::int; ids int[]; items jsonb;
begin
  if coalesce((p->>'mine')::boolean,false) then uid := me.id; end if;
  select array_agg(a.id order by a.created_at desc, a.id desc) into ids from lv.activity_logs a
  where (nullif(btrim(p->>'action'),'') is null or a.action=btrim(p->>'action'))
    and (nullif(btrim(p->>'entity_type'),'') is null or a.entity_type=btrim(p->>'entity_type'))
    and (uid is null or a.performed_by_id=uid)
    and (q is null or lv.has(a.entity_label,q) or lv.has(a.description,q) or lv.has(a.action,q))
    and (p->>'date_from' is null or a.created_at >= ((p->>'date_from')::date)::timestamp at time zone 'utc')
    and (p->>'date_to' is null or a.created_at < ((p->>'date_to')::date + 1)::timestamp at time zone 'utc');
  ids := coalesce(ids,'{}');
  select coalesce(jsonb_agg(lv.activity_json(a) order by t.o),'[]'::jsonb) into items
    from unnest(ids[(pg-1)*sz+1 : pg*sz]) with ordinality t(x,o) join lv.activity_logs a on a.id=t.x;
  return lv.paginate(cardinality(ids), pg, sz, items);
end $$;

create function lv.activity_where(p_user int, p_labels text[], p_limit int) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(lv.activity_json(a) order by a.created_at desc, a.id desc),'[]'::jsonb) from (
    select * from lv.activity_logs x where p_user is null or x.performed_by_id=p_user or x.entity_label = any(p_labels)
    order by created_at desc, id desc limit p_limit) a
$$;

create function lv.fridge_list(p_where text) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(lv.fridge_json(f) order by f.code),'[]'::jsonb) from lv.fridges f
  where case when p_where='all' then true when p_where='live' then f.status<>'ARCHIVED' else f.status=p_where end
$$;

create function lv.dashboard_admin() returns jsonb language sql stable set search_path = '' as $$
  with fr as (select * from lv.fridges where status<>'ARCHIVED'),
  bx as (select b.* from lv.boxes b join fr on fr.id=b.fridge_id),
  c as (select count(*) total, count(*) filter (where status='OCCUPIED') occ, count(*) filter (where status='EMPTY') emp,
               count(*) filter (where status='RESERVED') res, count(*) filter (where status='UNAVAILABLE') unav from bx)
  select jsonb_build_object(
    'lab_name', lv.setting('lab_name','LabVault'),
    'total_fridges', (select count(*) from lv.fridges),
    'active_fridges', (select count(*) from lv.fridges where status='ACTIVE'),
    'inactive_fridges', (select count(*) from lv.fridges where status='INACTIVE'),
    'archived_fridges', (select count(*) from lv.fridges where status='ARCHIVED'),
    'total_units', (select count(*) from lv.units u join fr on fr.id=u.fridge_id),
    'total_trays', (select count(*) from lv.trays t join lv.units u on u.id=t.unit_id join fr on fr.id=u.fridge_id),
    'total_boxes', c.total, 'occupied_boxes', c.occ, 'empty_boxes', c.emp, 'reserved_boxes', c.res, 'unavailable_boxes', c.unav,
    'active_sample_batches', (select count(*) from lv.sample_batches s join bx on bx.id=s.box_id where s.status='ACTIVE'),
    'occupancy_percentage', case when c.total>0 then round(c.occ*100.0/c.total,1) else 0 end,
    'fridges', lv.fridge_list('live'),
    'recent_activity', lv.activity_where(null, null, 8),
    'recent_samples', (select coalesce(jsonb_agg(lv.sample_json(s.id) order by s.created_at desc, s.id desc),'[]'::jsonb)
                       from (select * from lv.sample_batches order by created_at desc, id desc limit 6) s),
    'user_summary', jsonb_build_object('total',(select count(*) from lv.users), 'active',(select count(*) from lv.users where is_active),
       'by_role', (select jsonb_object_agg(r, (select count(*) from lv.users u where u.role=r))
                   from unnest(array['ADMIN','LAB_USER','MEMBER','VIEWER']) r)),
    'has_demo_data', exists(select 1 from lv.fridges where is_demo) or exists(select 1 from lv.sample_batches where is_demo))
  from c
$$;

create function lv.dashboard_member(me lv.users) returns jsonb language plpgsql stable set search_path = '' as $$
declare codes text[]; boxes jsonb; recent jsonb; act jsonb;
begin
  select coalesce(array_agg(b.location_code),'{}'), coalesce(jsonb_agg(lv.box_summary(b.id) order by b.location_code),'[]'::jsonb)
    into codes, boxes from lv.boxes b join lv.box_responsibilities r on r.box_id=b.id where r.user_id=me.id;
  select coalesce(jsonb_agg(lv.sample_json(s.id) order by s.date_stored desc, s.id desc),'[]'::jsonb) into recent
    from (select * from lv.sample_batches where added_by_id=me.id or responsible_user_id=me.id order by date_stored desc, id desc limit 8) s;
  act := lv.activity_where(me.id, codes, 10);
  return jsonb_build_object(
    'assigned_boxes_count', jsonb_array_length(boxes),
    'batches_registered_by_me', (select count(*) from lv.sample_batches where added_by_id=me.id),
    'active_samples_stored', (select count(*) from lv.sample_batches where (added_by_id=me.id or responsible_user_id=me.id) and status='ACTIVE'),
    'reserved_boxes_count', (select count(*) from lv.boxes b join lv.box_responsibilities r on r.box_id=b.id where r.user_id=me.id and b.status='RESERVED'),
    'recent_activity_count', jsonb_array_length(act),
    'assigned_boxes', boxes, 'recent_samples', recent, 'recent_activity', act);
end $$;

create function lv.dashboard_personnel(me lv.users) returns jsonb language plpgsql stable set search_path = '' as $$
declare ids int[]; boxes jsonb;
begin
  with mine as (
    (select box_id, 1 grp, row_number() over (order by updated_at desc, id desc) n from lv.sample_batches
       where added_by_id=me.id or responsible_user_id=me.id order by updated_at desc, id desc limit 20)
    union all
    (select box_id, 2, row_number() over (order by assigned_at desc) from lv.box_responsibilities where user_id=me.id order by assigned_at desc limit 20)),
  first as (select box_id, min(grp*1000+n) k from mine group by box_id order by k limit 8)
  select coalesce(array_agg(box_id order by k),'{}') into ids from first;
  select coalesce(jsonb_agg(lv.box_summary(x) order by o),'[]'::jsonb) into boxes from unnest(ids) with ordinality t(x,o);
  return jsonb_build_object(
    'lab_name', lv.setting('lab_name','Laboratory Storage'),
    'assigned_boxes_count', (select count(*) from lv.box_responsibilities where user_id=me.id),
    'occupied_boxes_count', (select count(*) from lv.boxes b join lv.fridges f on f.id=b.fridge_id where f.status<>'ARCHIVED' and b.status='OCCUPIED'),
    'available_boxes_count', (select count(*) from lv.boxes b join lv.fridges f on f.id=b.fridge_id where f.status<>'ARCHIVED' and b.status='EMPTY'),
    'batches_registered_by_me', (select count(*) from lv.sample_batches where added_by_id=me.id),
    'recently_handled_count', jsonb_array_length(boxes),
    'fridges', lv.fridge_list('live'),
    'recently_used_boxes', boxes,
    'recent_activity', (select coalesce(jsonb_agg(lv.activity_json(a) order by a.created_at desc, a.id desc),'[]'::jsonb) from
       (select * from lv.activity_logs where entity_type in ('sample_batch','box') order by created_at desc, id desc limit 10) a));
end $$;

create function lv.notifications(me lv.users) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(lv.activity_json(a) order by a.created_at desc, a.id desc),'[]'::jsonb) from (
    select * from lv.activity_logs x where case me.role
      when 'MEMBER' then x.performed_by_id=me.id or x.entity_label in (select b.location_code from lv.boxes b join lv.box_responsibilities r on r.box_id=b.id where r.user_id=me.id)
      when 'LAB_USER' then x.entity_type in ('sample_batch','box','fridge') else true end
    order by created_at desc, id desc limit 8) a
$$;

create function lv.overview_3d() returns jsonb language sql stable set search_path = '' as $$
  with fr as (select * from lv.fridges where status<>'ARCHIVED'),
  active as (select box_id, count(*) n from lv.sample_batches where status='ACTIVE' group by box_id),
  owners as (select r.box_id, jsonb_agg(u.full_name order by r.id) names from lv.box_responsibilities r join lv.users u on u.id=r.user_id group by r.box_id),
  bx as (
    select b.unit_id,
      jsonb_agg(jsonb_build_object('id',b.id,'code',b.code,'location_code',b.location_code,'box_number',b.box_number,
        'tray_number',t.tray_number,'tray_code',t.code,'status',b.status,'active_batch_count',coalesce(a.n,0),
        'owners',coalesce(o.names,'[]'::jsonb)) order by t.tray_number, b.box_number) boxes,
      count(*) total, count(*) filter (where b.status='OCCUPIED') occ, count(*) filter (where b.status='RESERVED') res,
      count(*) filter (where b.status='UNAVAILABLE') unav, count(distinct t.tray_number) filter (where b.status='OCCUPIED') occ_trays
    from lv.boxes b join fr on fr.id=b.fridge_id join lv.trays t on t.id=b.tray_id
      left join active a on a.box_id=b.id left join owners o on o.box_id=b.id
    group by b.unit_id),
  un as (
    select u.fridge_id,
      jsonb_agg(jsonb_build_object('id',u.id,'code',u.code,'location_code',u.location_code,'row_label',u.row_label,'col_number',u.col_number,
        'occupied_trays',bx.occ_trays,'occupied_boxes',bx.occ,'reserved_boxes',bx.res,'unavailable_boxes',bx.unav,
        'empty_boxes',bx.total-bx.occ-bx.res-bx.unav,'boxes',bx.boxes) order by u.row_label, u.col_number) units,
      sum(bx.total) total, sum(bx.occ) occ, sum(bx.res) res, sum(bx.unav) unav
    from lv.units u join bx on bx.unit_id=u.id group by u.fridge_id)
  select coalesce(jsonb_agg(jsonb_build_object('id',fr.id,'code',fr.code,'name',fr.name,'location',fr.location,
    'temperature_info',fr.temperature_info,'status',fr.status,'total_boxes',un.total,'occupied_boxes',un.occ,
    'reserved_boxes',un.res,'unavailable_boxes',un.unav,'empty_boxes',un.total-un.occ-un.res-un.unav,'units',un.units) order by fr.code),'[]'::jsonb)
  from fr join un on un.fridge_id=fr.id
$$;

create function lv.box_counts(p_column text, p_id int) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('total_boxes',count(*),
    'occupied_boxes',count(*) filter (where status='OCCUPIED'),'empty_boxes',count(*) filter (where status='EMPTY'),
    'reserved_boxes',count(*) filter (where status='RESERVED'),'unavailable_boxes',count(*) filter (where status='UNAVAILABLE'))
  from lv.boxes where case p_column when 'fridge' then fridge_id=p_id when 'unit' then unit_id=p_id else tray_id=p_id end
$$;

create function lv.storage_map(p_fridge int, p_unit text, p_tray text) returns jsonb language plpgsql stable set search_path = '' as $$
declare f lv.fridges; u lv.units; t lv.trays; c jsonb; cards jsonb;
begin
  select * into f from lv.fridges where id=p_fridge;
  if f.id is null then perform lv.fail(404,'Fridge not found'); end if;
  if p_unit is null then
    c := lv.box_counts('fridge', f.id);
    select coalesce(jsonb_agg(lv.box_counts('unit',x.id) || jsonb_build_object('id',x.id,'code',x.code,'location_code',x.location_code,
      'row_label',x.row_label,'col_number',x.col_number,
      'total_trays',(select count(*) from lv.trays where unit_id=x.id),
      'occupied_trays',(select count(distinct tray_id) from lv.boxes where unit_id=x.id and status='OCCUPIED')) order by x.row_label,x.col_number),'[]'::jsonb)
      into cards from lv.units x where x.fridge_id=f.id;
    return c || jsonb_build_object('fridge_id',f.id,'fridge_code',f.code,'fridge_name',f.name,'location',f.location,'status',f.status,
      'total_units',jsonb_array_length(cards),
      'total_trays',(select count(*) from lv.trays tr join lv.units un on un.id=tr.unit_id where un.fridge_id=f.id),
      'occupancy_percentage', case when (c->>'total_boxes')::int>0 then round((c->>'occupied_boxes')::numeric*100/(c->>'total_boxes')::int,1) else 0 end,
      'units',cards);
  end if;
  select * into u from lv.units where fridge_id=f.id and code=upper(p_unit);
  if u.id is null then perform lv.fail(404,'Unit not found'); end if;
  if p_tray is null then
    select coalesce(jsonb_agg(lv.box_counts('tray',x.id) || jsonb_build_object('id',x.id,'code',x.code,'location_code',x.location_code,
      'tray_number',x.tray_number,
      'boxes',(select coalesce(jsonb_agg(lv.box_summary(b.id) order by b.box_number),'[]'::jsonb) from lv.boxes b where b.tray_id=x.id)) order by x.tray_number),'[]'::jsonb)
      into cards from lv.trays x where x.unit_id=u.id;
    return lv.box_counts('unit',u.id) || jsonb_build_object('id',u.id,'code',u.code,'location_code',u.location_code,'row_label',u.row_label,
      'col_number',u.col_number,'fridge_id',f.id,'fridge_code',f.code,'fridge_name',f.name,'total_trays',jsonb_array_length(cards),
      'occupied_trays',(select count(distinct tray_id) from lv.boxes where unit_id=u.id and status='OCCUPIED'),'trays',cards);
  end if;
  select * into t from lv.trays where unit_id=u.id and code=upper(p_tray);
  if t.id is null then perform lv.fail(404,'Tray not found'); end if;
  return lv.box_counts('tray',t.id) || jsonb_build_object('id',t.id,'code',t.code,'location_code',t.location_code,'tray_number',t.tray_number,
    'fridge_id',f.id,'fridge_code',f.code,'fridge_name',f.name,'unit_id',u.id,'unit_code',u.code,
    'boxes',(select coalesce(jsonb_agg(lv.box_summary(b.id) order by b.box_number),'[]'::jsonb) from lv.boxes b where b.tray_id=t.id));
end $$;

create function lv.search(p jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare q text := btrim(coalesce(p->>'q','')); lim int := least(greatest(coalesce((p->>'limit')::int,25),1),100); s jsonb; bx jsonb; fr jsonb;
begin
  if coalesce(p->>'q','') = '' then perform lv.fail(422,'q: Field required'); end if;
  select coalesce(jsonb_agg(lv.sample_json(x.id) order by x.id desc),'[]'::jsonb) into s from (
    select sb.id from lv.sample_batches sb join lv.boxes b on b.id=sb.box_id join lv.fridges f on f.id=b.fridge_id
    where lv.has(sb.batch_code,q) or lv.has(sb.source_project,q) or lv.has(sb.sample_type,q) or lv.has(b.location_code,q)
      or lv.has(f.code,q) or lv.has(f.name,q)
      or exists(select 1 from lv.users u where (u.id=sb.added_by_id or u.id=sb.responsible_user_id
                or u.id in (select user_id from lv.box_responsibilities where box_id=b.id))
                and (lv.has(u.full_name,q) or lv.has(u.username,q)))
      or lv.serial_matches(q, sb.serial_from, sb.serial_to)
    order by sb.id desc limit lim) x;
  select coalesce(jsonb_agg(lv.box_summary(x.id) order by x.location_code),'[]'::jsonb) into bx from (
    select b.id, b.location_code from lv.boxes b join lv.fridges f on f.id=b.fridge_id
    where lv.has(b.location_code,q) or lv.has(f.code,q) or lv.has(f.name,q) or lv.has(b.notes,q)
      or exists(select 1 from lv.box_responsibilities r join lv.users u on u.id=r.user_id where r.box_id=b.id and (lv.has(u.full_name,q) or lv.has(u.username,q)))
    order by b.location_code limit lim) x;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code,'name',name,'location',location,'status',status) order by code),'[]'::jsonb)
    into fr from lv.fridges where lv.has(code,q) or lv.has(name,q) or lv.has(location,q);
  return jsonb_build_object('query',q,'samples',s,'boxes',bx,'fridges',fr);
end $$;

create function lv.report_overview() returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'by_fridge', (select coalesce(jsonb_agg((lv.fridge_stats(f.id) - 'total_units' - 'total_trays') || jsonb_build_object(
        'fridge_id',f.id,'fridge_code',f.code,'fridge_name',f.name,'location',f.location,'status',f.status) order by f.code),'[]'::jsonb) from lv.fridges f),
    'by_user', (select coalesce(jsonb_agg(jsonb_build_object('user_id',u.id,'full_name',u.full_name,'username',u.username,'role',u.role,
        'assigned_boxes',(select count(*) from lv.box_responsibilities r where r.user_id=u.id),
        'occupied_assigned_boxes',(select count(*) from lv.box_responsibilities r join lv.boxes b on b.id=r.box_id where r.user_id=u.id and b.status='OCCUPIED'),
        'reserved_assigned_boxes',(select count(*) from lv.box_responsibilities r join lv.boxes b on b.id=r.box_id where r.user_id=u.id and b.status='RESERVED'),
        'added_active_batches',(select count(*) from lv.sample_batches s where s.added_by_id=u.id and s.status='ACTIVE')) order by u.full_name),'[]'::jsonb) from lv.users u),
    'by_project', (select coalesce(jsonb_agg(jsonb_build_object('source_project',x.source_project,'active_batches',x.n,'unique_boxes',x.b) order by x.n desc, x.source_project),'[]'::jsonb)
        from (select source_project, count(*) n, count(distinct box_id) b from lv.sample_batches where status='ACTIVE' group by source_project) x))
$$;

-- Cells that start like a formula are prefixed so spreadsheets treat them as text.
create function lv.csv_line(cells text[]) returns text language sql immutable set search_path = '' as $$
  select string_agg(case when v ~ '[",\r\n]' then '"' || replace(v,'"','""') || '"' else v end, ',' order by o) || E'\r\n'
  from (select case when coalesce(c,'') ~ '^[=+\-@]' then '''' || c else coalesce(c,'') end v, o from unnest(cells) with ordinality t(c,o)) x
$$;

create function lv.box_user_names(p_box int) returns text language sql stable set search_path = '' as $$
  select coalesce(string_agg(u.full_name, ', ' order by r.id),'') from lv.box_responsibilities r join lv.users u on u.id=r.user_id where r.box_id=p_box
$$;

create function lv.csv_samples() returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(lv.csv_line(array['Batch ID','Status','Box Location','Fridge','Unit','Tray','Box','Serial From','Serial To','Source / Project',
    'Sample Type','Date Stored','Added By','Batch Responsible User','Box Responsible User(s)','Notes']) ||
    coalesce((select string_agg(lv.csv_line(array[s.batch_code,s.status,b.location_code,f.code,u.code,t.code,b.code,s.serial_from,s.serial_to,
      s.source_project,s.sample_type,s.date_stored::text,a.full_name,ru.full_name,lv.box_user_names(b.id),s.notes]), '' order by s.batch_code)
    from lv.sample_batches s join lv.boxes b on b.id=s.box_id join lv.fridges f on f.id=b.fridge_id join lv.units u on u.id=b.unit_id
      join lv.trays t on t.id=b.tray_id left join lv.users a on a.id=s.added_by_id left join lv.users ru on ru.id=s.responsible_user_id),''))
$$;

create function lv.csv_boxes() returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(lv.csv_line(array['Box ID','Fridge','Unit','Tray','Box','Status','Active Sample Batches','Responsible User(s)','Notes']) ||
    coalesce((select string_agg(lv.csv_line(array[b.location_code,f.code,u.code,t.code,b.code,b.status,
      (select count(*)::text from lv.sample_batches s where s.box_id=b.id and s.status='ACTIVE'),lv.box_user_names(b.id),b.notes]), '' order by b.location_code)
    from lv.boxes b join lv.fridges f on f.id=b.fridge_id join lv.units u on u.id=b.unit_id join lv.trays t on t.id=b.tray_id),''))
$$;

create function lv.settings_list() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('key',key,'value',value,'description',description,'updated_at',updated_at) order by key),'[]'::jsonb) from lv.app_settings
$$;

create function lv.save_laboratory(me_id int, b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare v jsonb := jsonb_build_object('lab_name',lv.txt(b,'lab_name',2,120,true),'lab_code',upper(coalesce(lv.txt(b,'lab_code',2,24),'LAB-01')),
  'department',btrim(coalesce(b->>'department','')),'institution',btrim(coalesce(b->>'institution','')),
  'physical_location',btrim(coalesce(b->>'physical_location','')),'contact_email',btrim(coalesce(b->>'contact_email','')),
  'description',btrim(coalesce(b->>'description','')));
begin
  update lv.app_settings s set value = v->>s.key where v ? s.key;
  perform lv.log('SETTINGS_UPDATED','settings','laboratory',v->>'lab_name',
    format('Configured laboratory profile: %s (%s)', v->>'lab_name', v->>'lab_code'), null, v, me_id);
  return v;
end $$;

create function lv.settings_update(b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_admin(); k text; v text; changed jsonb := '{}'; old text;
begin
  for k, v in select * from jsonb_each_text(coalesce(b->'settings','{}'::jsonb)) loop
    select value into old from lv.app_settings where key=k;
    if found and old <> v then
      update lv.app_settings set value=v where key=k;
      changed := changed || jsonb_build_object(k, jsonb_build_object('from',old,'to',v));
    end if;
  end loop;
  if changed <> '{}'::jsonb then
    perform lv.log('SETTINGS_UPDATED','settings','global','Laboratory Settings',
      'Updated setting(s): '||(select string_agg(x, ', ') from jsonb_object_keys(changed) x), null, changed, me.id);
  end if;
  return lv.settings_list();
end $$;

-- The router ---------------------------------------------------------------------
create function lv.api(m text, path text, p jsonb, b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users; s text[] := string_to_array(btrim(path,'/'),'/'); r text; a text; c text; rid int; u lv.users; f lv.fridges;
begin
  r := s[1]; a := s[2]; c := s[3];

  -- The only calls allowed without signing in.
  if m='GET' and path='/setup/status' then
    return jsonb_build_object(
      'needs_setup', not exists(select 1 from lv.users where role='ADMIN'),
      'has_admin', exists(select 1 from lv.users where role='ADMIN'),
      'user_count', case when exists(select 1 from lv.users where role='ADMIN') then 1 else 0 end,
      'fridge_count', 0, 'box_count', 0,
      'lab_name', lv.setting('lab_name','LabVault'), 'lab_code', lv.setting('lab_code','LAB-01'));
  end if;
  if m='GET' and path='/auth/config' then
    return jsonb_build_object('lab_name', lv.setting('lab_name','LabVault'),
      'needs_setup', not exists(select 1 from lv.users where role='ADMIN'), 'show_demo_logins', false, 'demo_accounts', '[]'::jsonb);
  end if;

  me := lv.me();
  if a ~ '^[0-9]+$' then rid := a::int; end if;

  if r='auth' then
    if m='GET' and a='me' then return lv.user_json(me); end if;
    if m='POST' and a='password-changed' then
      perform lv.log('USER_PASSWORD_CHANGED','user',me.id::text,me.username,'User updated their password',null,null,me.id);
      return '{}'::jsonb;
    end if;

  elsif r='setup' then
    if m='PUT' and a='laboratory' then me := lv.require_admin(); return lv.save_laboratory(me.id, b); end if;
    if m='GET' and a='checklist' then
      me := lv.require_admin();
      return jsonb_build_object('users_count',(select count(*) from lv.users),
        'team_members_count',(select count(*) from lv.users where role<>'ADMIN'),
        'fridges_count',(select count(*) from lv.fridges where status<>'ARCHIVED'),
        'boxes_count',(select count(*) from lv.boxes x join lv.fridges y on y.id=x.fridge_id where y.status<>'ARCHIVED'),
        'active_batches_count',(select count(*) from lv.sample_batches where status='ACTIVE'));
    end if;

  elsif r='fridges' then
    if m='GET' and a is null then
      return lv.fridge_list(coalesce(p->>'status', case when coalesce((p->>'include_archived')::boolean,false) then 'all' else 'live' end)); end if;
    if m='POST' and a is null then return lv.fridge_create(b); end if;
    if m='GET' and c is null then
      select * into f from lv.fridges x where x.id=rid;
      if f.id is null then perform lv.fail(404,'Fridge not found'); end if;
      return lv.fridge_json(f);
    end if;
    if m='PATCH' and c is null then return lv.fridge_update(rid, b); end if;
    if m='POST' and c='archive' then return lv.fridge_update(rid, '{"status":"ARCHIVED"}'); end if;
    if m='DELETE' and c is null then return lv.fridge_delete(rid); end if;

  elsif r='boxes' then
    if m='GET' and a is null then return lv.box_list(p); end if;
    if m='GET' and a='by-code' then
      select x.id into rid from lv.boxes x where x.location_code=upper(btrim(c));
      if rid is null then perform lv.fail(404,'Box not found'); end if;
      return lv.box_detail(rid);
    end if;
    if m='GET' and c is null then return lv.box_detail(rid); end if;
    if m='GET' and c='activity' then
      select x.location_code into a from lv.boxes x where x.id=rid;
      if a is null then perform lv.fail(404,'Box not found'); end if;
      return (select coalesce(jsonb_agg(lv.activity_json(z) order by z.created_at desc, z.id desc),'[]'::jsonb) from (
        select * from lv.activity_logs l where (l.entity_type='box' and l.entity_id=rid::text) or l.entity_label=a
          or strpos(l.description || ' ', a || ' ') > 0 order by created_at desc, id desc limit 100) z);
    end if;
    if m='PATCH' and c is null then return lv.box_action(rid,'update',b); end if;
    if m='PUT' and c='responsible-users' then return lv.box_action(rid,c,b); end if;
    if m='POST' and c in ('reserve','release','unavailable','restore','move-contents') then return lv.box_action(rid,c,b); end if;

  elsif r='samples' then
    if m='GET' and a='check-overlap' then return lv.overlaps(p->>'serial_from', p->>'serial_to', (p->>'exclude_batch_id')::int); end if;
    if m='GET' and a is null then return lv.sample_list(p); end if;
    if m='POST' and a is null then return lv.sample_create(b); end if;
    if m='GET' and c is null then
      return (select lv.sample_json(x.id, case when x.status='ACTIVE' then lv.overlaps(x.serial_from,x.serial_to,x.id) else '[]'::jsonb end)
        from lv.sample_batches x where x.id=rid);
    end if;
    if m='PATCH' and c is null then return lv.sample_update(rid,b); end if;
    if m='DELETE' and c is null then return lv.sample_delete(rid); end if;
    if m='POST' and c='archive' then return lv.sample_archive(rid); end if;
    if m='POST' and c='transfer' then return lv.sample_transfer(rid,b); end if;

  elsif r='users' then
    if m='GET' and a='brief' then
      return (select coalesce(jsonb_agg(lv.brief(x.id) order by x.full_name),'[]'::jsonb) from lv.users x
        where x.is_active or not coalesce((p->>'active_only')::boolean,true)); end if;
    if m='GET' and a='me' and c='profile' then return lv.user_detail(me); end if;
    if m='GET' and a='me' and c='activity' then return lv.activity_where(me.id, '{}', 100); end if;
    me := lv.require_admin();
    if m='GET' and a is null then
      return (select coalesce(jsonb_agg(lv.user_detail(x) order by x.full_name),'[]'::jsonb) from lv.users x
        where (p->>'role' is null or x.role=p->>'role')
          and (p->>'is_active' is null or x.is_active=(p->>'is_active')::boolean)
          and (nullif(btrim(p->>'search'),'') is null or lv.has(x.full_name,btrim(p->>'search'))
               or lv.has(x.username,btrim(p->>'search')) or lv.has(x.email,btrim(p->>'search'))));
    end if;
    select * into u from lv.users x where x.id=rid;
    if u.id is null then perform lv.fail(404,'User not found'); end if;
    if m='GET' and c is null then return lv.user_detail(u); end if;
    if m='GET' and c='activity' then return lv.activity_where(u.id, '{}', 100); end if;

  elsif r='activity' then
    if m='GET' and a is null then return lv.activity_list(me, p); end if;
    if m='GET' and a='actions' then
      return (select coalesce(jsonb_agg(x.action order by x.action),'[]'::jsonb) from (select distinct action from lv.activity_logs) x); end if;

  elsif r='dashboard' and m='GET' then
    if a is null then return lv.dashboard_admin(); end if;
    if a='member' then return lv.dashboard_member(me); end if;
    if a='personnel' then return lv.dashboard_personnel(me); end if;
    if a='notifications' then return lv.notifications(me); end if;

  elsif r='storage' and m='GET' then
    if a='overview-3d' then return lv.overview_3d(); end if;
    if a='fridges' then return lv.storage_map(c::int, s[5], s[7]); end if;

  elsif r='search' and m='GET' then
    return lv.search(p);

  elsif r='reports' and m='GET' then
    if a='overview' then return lv.report_overview(); end if;
    if a='export' and c='samples.csv' then return lv.csv_samples(); end if;
    if a='export' and c='boxes.csv' then return lv.csv_boxes(); end if;

  elsif r='settings' then
    if m='GET' then return lv.settings_list(); end if;
    if m='PUT' then return lv.settings_update(b); end if;
  end if;

  perform lv.fail(404,'Not found');
end $$;

create function public.lv_api(p_method text, p_path text, p_params jsonb default '{}', p_body jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare result jsonb;
begin
  result := lv.api(upper(p_method), p_path, coalesce(p_params,'{}'), coalesce(p_body,'{}'));
  if result is null then
    perform lv.fail(404, case when p_path like '/samples/%' then 'Sample batch not found' else 'Not found' end);
  end if;
  return result;
end $$;
revoke all on function public.lv_api(text,text,jsonb,jsonb) from public;
grant execute on function public.lv_api(text,text,jsonb,jsonb) to anon, authenticated;

-- User management runs through the "lab-users" Edge Function, which holds the
-- service key. Only that role can call this.
create function public.lv_admin(p_action text, p_actor uuid, p_user_id int, p_auth_id uuid, b jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare me lv.users; u lv.users; prev jsonb; new_ jsonb; pw boolean := coalesce((b->>'password_reset')::boolean,false);
  v_username text := lower(btrim(coalesce(b->>'username',''))); v_email text := lower(btrim(b->>'email'));
begin
  if p_action in ('check_bootstrap','bootstrap') then
    perform pg_advisory_xact_lock(948271635);
    if exists(select 1 from lv.users where role='ADMIN') then
      perform lv.fail(403,'Initial setup has already been completed. Please sign in normally.'); end if;
  else
    select * into me from lv.users where auth_id=p_actor;
    if me.id is null or not me.is_active or me.role <> 'ADMIN' then
      perform lv.fail(403,'You do not have permission to perform this action'); end if;
  end if;

  if p_action in ('check_bootstrap','bootstrap','check_create','create') then
    perform lv.txt(b,'full_name',2,120,true);
    if length(v_username) not between 3 and 60 or v_username !~ '^[a-z0-9._-]+$' then
      perform lv.fail(422,'username: 3-60 letters, numbers, dot, dash or underscore'); end if;
    if v_email is null or v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform lv.fail(422,'email: enter a valid email address'); end if;
    if exists(select 1 from lv.users where username=v_username) then perform lv.fail(409,'Username is already taken'); end if;
    if exists(select 1 from lv.users where email=v_email) then perform lv.fail(409,'Email is already registered'); end if;
    if coalesce(b->>'role','MEMBER') not in ('ADMIN','LAB_USER','MEMBER','VIEWER') then perform lv.fail(422,'role: not a valid role'); end if;
    if p_action like 'check%' then return jsonb_build_object('username',v_username); end if;
    insert into lv.users(auth_id,full_name,username,email,role,is_active)
    values (p_auth_id, btrim(b->>'full_name'), v_username, v_email,
      case when p_action='bootstrap' then 'ADMIN' else coalesce(b->>'role','MEMBER') end,
      coalesce((b->>'is_active')::boolean,true)) returning * into u;
    if p_action='bootstrap' then
      perform lv.save_laboratory(u.id, b || jsonb_build_object('lab_name', coalesce(nullif(b->>'lab_name',''),'My Laboratory'),
        'contact_email', coalesce(nullif(b->>'contact_email',''), v_email)));
    end if;
    perform lv.log('USER_CREATED','user',u.id::text,u.username,
      case when p_action='bootstrap' then 'Completed first-time setup and created administrator '||u.full_name
           else format('Created user %s (%s) with role %s', u.full_name, u.username, u.role) end,
      null, jsonb_build_object('username',u.username,'full_name',u.full_name,'email',u.email,'role',u.role), coalesce(me.id,u.id));
    return lv.user_json(u);
  end if;

  select * into u from lv.users where id=p_user_id for update;
  if u.id is null then perform lv.fail(404,'User not found'); end if;

  if p_action in ('check_update','update') then
    if u.id=me.id and (b->>'is_active')::boolean is false then perform lv.fail(400,'You cannot deactivate your own account'); end if;
    if u.id=me.id and b->>'role' is not null and b->>'role' <> 'ADMIN' then perform lv.fail(400,'You cannot remove your own administrator role'); end if;
    if b->>'role' is not null and b->>'role' not in ('ADMIN','LAB_USER','MEMBER','VIEWER') then perform lv.fail(422,'role: not a valid role'); end if;
    if v_email is not null then
      if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then perform lv.fail(422,'email: enter a valid email address'); end if;
      if exists(select 1 from lv.users where email=v_email and id<>u.id) then perform lv.fail(409,'Email is already registered'); end if;
    end if;
    perform lv.txt(b,'full_name',2,120);
    if p_action='check_update' then return jsonb_build_object('auth_id',u.auth_id); end if;
    prev := jsonb_build_object('full_name',u.full_name,'email',u.email,'role',u.role,'is_active',u.is_active);
    update lv.users set full_name=coalesce(btrim(b->>'full_name'),full_name), email=coalesce(v_email,email),
      role=coalesce(b->>'role',role), is_active=coalesce((b->>'is_active')::boolean,is_active) where id=u.id returning * into u;
    new_ := jsonb_build_object('full_name',u.full_name,'email',u.email,'role',u.role,'is_active',u.is_active);
    if prev <> new_ or pw then
      perform lv.log(case when (prev->>'is_active')::boolean and not u.is_active then 'USER_DEACTIVATED' else 'USER_UPDATED' end,
        'user',u.id::text,u.username,'Updated user account '||u.username||case when pw then ' (password reset)' else '' end,
        prev, new_, me.id);
    end if;
    return lv.user_json(u);
  end if;

  if p_action in ('check_delete','delete') then
    if u.id=me.id then perform lv.fail(400,'You cannot delete your own account'); end if;
    if exists(select 1 from lv.sample_batches where added_by_id=u.id or responsible_user_id=u.id) then
      perform lv.fail(400, u.full_name||' has sample history, so the account cannot be deleted. Deactivate it instead.'); end if;
    if p_action='check_delete' then return jsonb_build_object('auth_id',u.auth_id); end if;
    delete from lv.users where id=u.id;
    perform lv.log('USER_DELETED','user',u.id::text,u.username,format('Deleted user account %s', u.username),
      jsonb_build_object('full_name',u.full_name,'role',u.role), null, me.id);
    return jsonb_build_object('deleted',true,'auth_id',u.auth_id);
  end if;
  perform lv.fail(404,'Not found');
end $$;
revoke all on function public.lv_admin(text,uuid,int,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.lv_admin(text,uuid,int,uuid,jsonb) to service_role;
