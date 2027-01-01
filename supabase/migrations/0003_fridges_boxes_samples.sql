-- Fridges --------------------------------------------------------------------
create function lv.fridge_create(b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_admin(); f lv.fridges; uid int; tid int; r text; c int; tn int; bn int;
  v_code text := upper(lv.txt(b,'code',2,20,true));
  v_status text := coalesce(b->>'status','ACTIVE');
begin
  if v_code !~ '^[A-Z0-9_-]+$' then perform lv.fail(422, 'code: use letters, numbers, - or _'); end if;
  if exists(select 1 from lv.fridges where code = v_code) then
    perform lv.fail(409, format('A fridge with code ''%s'' already exists', v_code)); end if;
  if v_status = 'ARCHIVED' then perform lv.fail(400, 'New fridges cannot be created directly in ARCHIVED status'); end if;
  insert into lv.fridges(code,name,location,department,temperature_info,description,notes,status,created_by_id)
  values (v_code, lv.txt(b,'name',2,120,true), lv.txt(b,'location',2,200,true), nullif(lv.txt(b,'department',0,120),''),
          nullif(lv.txt(b,'temperature_info',0,80),''), nullif(btrim(b->>'description'),''), nullif(btrim(b->>'notes'),''),
          v_status, me.id)
  returning * into f;
  foreach r in array array['A','B','C','D','E'] loop
    for c in 1..5 loop
      insert into lv.units(fridge_id,code,location_code,row_label,col_number)
      values (f.id, r||c, v_code||'-'||r||c, r, c) returning id into uid;
      for tn in 1..4 loop
        insert into lv.trays(unit_id,code,location_code,tray_number)
        values (uid, 'T'||tn, v_code||'-'||r||c||'-T'||tn, tn) returning id into tid;
        for bn in 1..4 loop
          insert into lv.boxes(fridge_id,unit_id,tray_id,code,location_code,box_number)
          values (f.id, uid, tid, 'B'||bn, v_code||'-'||r||c||'-T'||tn||'-B'||bn, bn);
        end loop;
      end loop;
    end loop;
  end loop;
  perform lv.log('FRIDGE_CREATED','fridge',f.id::text, f.code||' - '||f.name,
    format('Created fridge %s (%s) with 25 units, 100 trays, and 400 boxes', f.code, f.name), null,
    jsonb_build_object('code',f.code,'name',f.name,'location',f.location,'status',f.status,'units',25,'trays',100,'boxes',400), me.id);
  return lv.fridge_json(f);
end $$;

create function lv.fridge_update(p_id int, b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_admin(); f lv.fridges; prev jsonb; new_ jsonb; n int;
begin
  select * into f from lv.fridges where id = p_id for update;
  if f.id is null then perform lv.fail(404, 'Fridge not found'); end if;
  if b->>'status' = 'ARCHIVED' and f.status <> 'ARCHIVED' then
    select count(*) into n from lv.sample_batches s join lv.boxes x on x.id=s.box_id where x.fridge_id=f.id and s.status='ACTIVE';
    if n > 0 then perform lv.fail(400, format('Cannot archive fridge %s: it still contains %s active sample batch(es)', f.code, n)); end if;
  end if;
  prev := jsonb_build_object('name',f.name,'location',f.location,'department',f.department,'temperature_info',f.temperature_info,
    'description',f.description,'notes',f.notes,'status',f.status);
  update lv.fridges set
    name = coalesce(lv.txt(b,'name',2,120), name),
    location = coalesce(lv.txt(b,'location',2,200), location),
    department = case when b->>'department' is null then department else nullif(lv.txt(b,'department',0,120),'') end,
    temperature_info = case when b->>'temperature_info' is null then temperature_info else nullif(lv.txt(b,'temperature_info',0,80),'') end,
    description = case when b->>'description' is null then description else nullif(btrim(b->>'description'),'') end,
    notes = case when b->>'notes' is null then notes else nullif(btrim(b->>'notes'),'') end,
    status = coalesce(b->>'status', status)
  where id = p_id returning * into f;
  new_ := jsonb_build_object('name',f.name,'location',f.location,'department',f.department,'temperature_info',f.temperature_info,
    'description',f.description,'notes',f.notes,'status',f.status);
  if prev <> new_ then
    perform lv.log(case when new_->>'status'='ARCHIVED' and prev->>'status'<>'ARCHIVED' then 'FRIDGE_ARCHIVED' else 'FRIDGE_UPDATED' end,
      'fridge', f.id::text, f.code||' - '||f.name, format('Updated fridge %s (%s)', f.code, f.name), prev, new_, me.id);
  end if;
  return lv.fridge_json(f);
end $$;

-- Permanent delete is only for fridges that never held a sample, e.g. one added by mistake.
create function lv.fridge_delete(p_id int) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_admin(); f lv.fridges;
begin
  select * into f from lv.fridges where id = p_id for update;
  if f.id is null then perform lv.fail(404, 'Fridge not found'); end if;
  if exists(select 1 from lv.sample_batches s join lv.boxes x on x.id=s.box_id where x.fridge_id=f.id) then
    perform lv.fail(400, format('Fridge %s has sample history, so it cannot be deleted. Archive it instead.', f.code));
  end if;
  delete from lv.fridges where id = f.id;
  perform lv.log('FRIDGE_DELETED','fridge',f.id::text, f.code||' - '||f.name, format('Deleted fridge %s (%s)', f.code, f.name),
    jsonb_build_object('code',f.code,'name',f.name), null, me.id);
  return jsonb_build_object('deleted', true);
end $$;

-- Boxes ------------------------------------------------------------------------
create function lv.recalc_box(p_id int) returns text language plpgsql set search_path = '' as $$
declare s text;
begin
  update lv.boxes b set status = case
      when exists(select 1 from lv.sample_batches x where x.box_id=b.id and x.status='ACTIVE') then 'OCCUPIED'
      when b.status = 'OCCUPIED' then 'EMPTY' else b.status end
  where b.id = p_id returning status into s;
  return s;
end $$;

create function lv.can_edit_box(me lv.users, p_box lv.boxes, p_allow_unassigned_empty boolean) returns void
language plpgsql stable set search_path = '' as $$
begin
  if me.role = 'ADMIN' then return; end if;
  if exists(select 1 from lv.box_responsibilities where box_id=p_box.id and user_id=me.id) then return; end if;
  if p_allow_unassigned_empty and p_box.status='EMPTY'
     and not exists(select 1 from lv.box_responsibilities where box_id=p_box.id) then return; end if;
  perform lv.fail(403, 'Only administrators or assigned responsible users can modify this box');
end $$;

create function lv.log_status(p_box int, p_prev text, p_by int) returns void language sql set search_path = '' as $$
  select lv.log('BOX_STATUS_CHANGED','box',b.id::text,b.location_code,
    format('Box %s status changed from %s to %s', b.location_code, p_prev, b.status),
    jsonb_build_object('status',p_prev), jsonb_build_object('status',b.status), p_by)
  from lv.boxes b where b.id = p_box and b.status <> p_prev
$$;

create function lv.box_action(p_id int, p_action text, b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_writer(); bx lv.boxes; tgt lv.boxes; ids int[]; prev_names jsonb; new_names jsonb;
  occupied boolean; prev text; tprev text; codes text[]; s record; v_notes text := btrim(b->>'notes');
begin
  select * into bx from lv.boxes where id = p_id for update;
  if bx.id is null then perform lv.fail(404, 'Box not found'); end if;
  prev := bx.status;
  occupied := bx.status='OCCUPIED' or exists(select 1 from lv.sample_batches where box_id=bx.id and status='ACTIVE');
  select coalesce(jsonb_agg(u.full_name order by u.full_name),'[]'::jsonb) into prev_names
    from lv.box_responsibilities r join lv.users u on u.id=r.user_id where r.box_id=bx.id;

  if p_action = 'update' then
    perform lv.can_edit_box(me, bx, false);
    if bx.notes is distinct from nullif(v_notes,'') then
      update lv.boxes set notes = nullif(v_notes,'') where id=bx.id;
      perform lv.log('BOX_UPDATED','box',bx.id::text,bx.location_code,'Updated notes on box '||bx.location_code,
        jsonb_build_object('notes',bx.notes), jsonb_build_object('notes',nullif(v_notes,'')), me.id);
    end if;

  elsif p_action = 'responsible-users' then
    perform lv.can_edit_box(me, bx, true);
    ids := lv.ids(b->'user_ids');
    if (select count(*) from lv.users where id = any(ids)) <> cardinality(ids) then perform lv.fail(400,'One or more users do not exist'); end if;
    delete from lv.box_responsibilities where box_id=bx.id and user_id <> all(ids);
    insert into lv.box_responsibilities(box_id,user_id,assigned_by_id) select bx.id, x, me.id from unnest(ids) x on conflict do nothing;
    select coalesce(jsonb_agg(full_name order by full_name),'[]'::jsonb) into new_names from lv.users where id = any(ids);
    if prev_names <> new_names then
      perform lv.log('RESPONSIBLE_USER_CHANGED','box',bx.id::text,bx.location_code,'Updated responsible user(s) for '||bx.location_code,
        jsonb_build_object('responsible_users',prev_names), jsonb_build_object('responsible_users',new_names), me.id);
    end if;

  elsif p_action = 'reserve' then
    perform lv.can_edit_box(me, bx, true);
    if occupied then perform lv.fail(400,'Cannot reserve an occupied box. Move or archive its active sample batches first.'); end if;
    if bx.status='UNAVAILABLE' then perform lv.fail(400,'Cannot reserve an unavailable box. Restore it to service first.'); end if;
    ids := lv.ids(b->'user_ids');
    if cardinality(ids) = 0 then ids := array[me.id]; end if;
    if (select count(*) from lv.users where id = any(ids)) <> cardinality(ids) then perform lv.fail(400,'One or more users do not exist'); end if;
    update lv.boxes set status='RESERVED', notes=coalesce(nullif(v_notes,''), notes) where id=bx.id;
    insert into lv.box_responsibilities(box_id,user_id,assigned_by_id) select bx.id, x, me.id from unnest(ids) x on conflict do nothing;
    select jsonb_agg(full_name) into new_names from lv.users where id = any(ids);
    perform lv.log('BOX_RESERVED','box',bx.id::text,bx.location_code,
      format('Reserved box %s for %s', bx.location_code, (select string_agg(full_name, ', ') from lv.users where id=any(ids))),
      jsonb_build_object('status',prev), jsonb_build_object('status','RESERVED','responsible_users',new_names), me.id);

  elsif p_action = 'release' then
    perform lv.can_edit_box(me, bx, false);
    if occupied then perform lv.fail(400,'Cannot mark an occupied box empty without handling its active sample batches first.'); end if;
    if bx.status <> 'RESERVED' then perform lv.fail(400,'Only reserved boxes can be released.'); end if;
    delete from lv.box_responsibilities where box_id=bx.id;
    update lv.boxes set status='EMPTY', notes = case when b->>'notes' is null then notes else nullif(v_notes,'') end where id=bx.id;
    perform lv.log('BOX_RELEASED','box',bx.id::text,bx.location_code,'Released reservation on box '||bx.location_code,
      jsonb_build_object('status',prev,'responsible_users',prev_names), jsonb_build_object('status','EMPTY','responsible_users','[]'::jsonb), me.id);

  elsif p_action = 'unavailable' then
    perform lv.can_edit_box(me, bx, true);
    if occupied then perform lv.fail(400,'Cannot mark an occupied box unavailable. Move or archive its active sample batches first.'); end if;
    update lv.boxes set status='UNAVAILABLE', notes=coalesce(nullif(v_notes,''), notes) where id=bx.id;
    perform lv.log('BOX_STATUS_CHANGED','box',bx.id::text,bx.location_code,
      'Marked box '||bx.location_code||' unavailable'||coalesce(': '||nullif(b->>'notes',''),''),
      jsonb_build_object('status',prev), jsonb_build_object('status','UNAVAILABLE','notes',b->>'notes'), me.id);

  elsif p_action = 'restore' then
    if bx.status <> 'UNAVAILABLE' then perform lv.fail(400,'Only unavailable boxes can be restored to service.'); end if;
    update lv.boxes set status='EMPTY', notes = case when b->>'notes' is null then notes else nullif(v_notes,'') end where id=bx.id;
    perform lv.log('BOX_STATUS_CHANGED','box',bx.id::text,bx.location_code,'Restored box '||bx.location_code||' to service (EMPTY)',
      jsonb_build_object('status',prev), jsonb_build_object('status','EMPTY'), me.id);

  elsif p_action = 'move-contents' then
    perform lv.can_edit_box(me, bx, false);
    select * into tgt from lv.boxes where id = (b->>'target_box_id')::int for update;
    if tgt.id is null then perform lv.fail(404,'Box not found'); end if;
    if tgt.id = bx.id then perform lv.fail(400,'Source and destination boxes must be different'); end if;
    if tgt.status='UNAVAILABLE' then perform lv.fail(400,format('Destination box %s is unavailable', tgt.location_code)); end if;
    select array_agg(batch_code order by id) into codes from lv.sample_batches where box_id=bx.id and status='ACTIVE';
    if codes is null then perform lv.fail(400,format('Source box %s has no active sample batches to move', bx.location_code)); end if;
    tprev := tgt.status;
    for s in select * from lv.sample_batches where box_id=bx.id and status='ACTIVE' order by id loop
      update lv.sample_batches set box_id=tgt.id where id=s.id;
      perform lv.log('SAMPLE_MOVED','sample_batch',s.id::text,s.batch_code,
        format('Moved sample batch %s from %s to %s', s.batch_code, bx.location_code, tgt.location_code)||coalesce(' ('||nullif(b->>'note','')||')',''),
        jsonb_build_object('box_id',bx.id,'box_code',bx.location_code), jsonb_build_object('box_id',tgt.id,'box_code',tgt.location_code), me.id);
    end loop;
    if coalesce((b->>'copy_responsibilities')::boolean, true) then
      insert into lv.box_responsibilities(box_id,user_id,assigned_by_id)
        select tgt.id, user_id, me.id from lv.box_responsibilities where box_id=bx.id on conflict do nothing;
    end if;
    if coalesce((b->>'release_source_responsibilities')::boolean, true) then
      delete from lv.box_responsibilities where box_id=bx.id;
    end if;
    perform lv.recalc_box(bx.id);
    perform lv.recalc_box(tgt.id);
    perform lv.log('BOX_CONTENTS_MOVED','box',bx.id::text,bx.location_code,
      format('Transferred %s batch(es) from %s to %s', cardinality(codes), bx.location_code, tgt.location_code),
      jsonb_build_object('status',prev,'batch_codes',codes),
      jsonb_build_object('status',(select status from lv.boxes where id=bx.id),'moved_to',tgt.location_code), me.id);
    perform lv.log('BOX_CONTENTS_RECEIVED','box',tgt.id::text,tgt.location_code,
      format('Received %s batch(es) from %s', cardinality(codes), bx.location_code), jsonb_build_object('status',tprev),
      jsonb_build_object('status',(select status from lv.boxes where id=tgt.id),'batch_codes',codes), me.id);
    return lv.box_detail(tgt.id);
  else
    perform lv.fail(404,'Not found');
  end if;
  return lv.box_detail(bx.id);
end $$;

-- Samples ----------------------------------------------------------------------
create function lv.next_batch_code() returns text language plpgsql set search_path = '' as $$
declare pre text := 'SB-' || to_char(now() at time zone 'utc','YYYY') || '-'; n int;
begin
  perform pg_advisory_xact_lock(948271636);
  select coalesce(max(substring(batch_code from length(pre)+1)::int),0)+1 into n
    from lv.sample_batches where batch_code like pre||'%' and substring(batch_code from length(pre)+1) ~ '^[0-9]+$';
  return pre || case when n < 10000 then lpad(n::text,4,'0') else n::text end;
end $$;

create function lv.can_manage_sample(me lv.users, s lv.sample_batches) returns void
language plpgsql stable set search_path = '' as $$
begin
  if me.role = 'ADMIN' or s.added_by_id = me.id or s.responsible_user_id = me.id
     or exists(select 1 from lv.box_responsibilities where box_id=s.box_id and user_id=me.id) then return; end if;
  perform lv.fail(403,'You do not have permission to modify this sample batch');
end $$;

create function lv.overlap_conflict(w jsonb) returns void language sql set search_path = '' as $$
  select lv.fail(409, 'Overlapping or duplicate serial range detected with existing active sample batch(es).',
    jsonb_build_object('message','Overlapping or duplicate serial range detected with existing active sample batch(es).','overlaps',w))
$$;

create function lv.sample_create(b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_writer(); bx lv.boxes; s lv.sample_batches; w jsonb; prev text;
  v_from text := lv.txt(b,'serial_from',1,80,true); v_to text := lv.txt(b,'serial_to',1,80,true);
  v_resp int := (b->>'responsible_user_id')::int;
begin
  select * into bx from lv.boxes where id = (b->>'box_id')::int for update;
  if bx.id is null then perform lv.fail(404,'Selected box not found'); end if;
  if bx.status='UNAVAILABLE' then perform lv.fail(400, format('Box %s is unavailable and cannot accept samples', bx.location_code)); end if;
  if v_from = '' or v_to = '' then perform lv.fail(422,'serial_from: Field required'); end if;
  perform pg_advisory_xact_lock(948271636);  -- serialise overlap check + insert
  w := lv.overlaps(v_from, v_to, null);
  if jsonb_array_length(w) > 0 and not coalesce((b->>'allow_overlap')::boolean,false) then perform lv.overlap_conflict(w); end if;
  if v_resp is not null and not exists(select 1 from lv.users where id=v_resp) then perform lv.fail(400,'Responsible user not found'); end if;
  if b->>'date_stored' is null then perform lv.fail(422,'date_stored: Field required'); end if;
  prev := bx.status;
  insert into lv.sample_batches(batch_code,box_id,serial_from,serial_to,source_project,sample_type,date_stored,added_by_id,responsible_user_id,notes)
  values (lv.next_batch_code(), bx.id, v_from, v_to, lv.txt(b,'source_project',1,160,true), nullif(lv.txt(b,'sample_type',0,100),''),
          (b->>'date_stored')::date, me.id, v_resp, nullif(btrim(b->>'notes'),''))
  returning * into s;
  if coalesce((b->>'assign_responsible_to_box')::boolean, true) then
    insert into lv.box_responsibilities(box_id,user_id,assigned_by_id) values (bx.id, coalesce(v_resp, me.id), me.id) on conflict do nothing;
  end if;
  perform lv.recalc_box(bx.id);
  perform lv.log('SAMPLE_CREATED','sample_batch',s.id::text,s.batch_code,
    format('Registered sample batch %s (%s–%s) in box %s', s.batch_code, v_from, v_to, bx.location_code), null,
    jsonb_build_object('batch_code',s.batch_code,'box_code',bx.location_code,'serial_from',v_from,'serial_to',v_to,
      'source_project',s.source_project,'overlap_acknowledged', jsonb_array_length(w) > 0), me.id);
  perform lv.log_status(bx.id, prev, me.id);
  return lv.sample_json(s.id, w);
end $$;

create function lv.sample_update(p_id int, b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_writer(); s lv.sample_batches; n lv.sample_batches; w jsonb := '[]'; prev jsonb; new_ jsonb;
begin
  select * into s from lv.sample_batches where id=p_id for update;
  if s.id is null then perform lv.fail(404,'Sample batch not found'); end if;
  perform lv.can_manage_sample(me, s);
  n := s;
  n.serial_from := coalesce(lv.txt(b,'serial_from',1,80), s.serial_from);
  n.serial_to := coalesce(lv.txt(b,'serial_to',1,80), s.serial_to);
  if s.status='ACTIVE' and (n.serial_from <> s.serial_from or n.serial_to <> s.serial_to) then
    w := lv.overlaps(n.serial_from, n.serial_to, s.id);
    if jsonb_array_length(w) > 0 and not coalesce((b->>'allow_overlap')::boolean,false) then perform lv.overlap_conflict(w); end if;
  end if;
  if b->>'responsible_user_id' is not null and not exists(select 1 from lv.users where id=(b->>'responsible_user_id')::int) then
    perform lv.fail(400,'Responsible user not found'); end if;
  prev := jsonb_build_object('serial_from',s.serial_from,'serial_to',s.serial_to,'source_project',s.source_project,
    'sample_type',s.sample_type,'date_stored',s.date_stored,'responsible_user_id',s.responsible_user_id,'notes',s.notes);
  update lv.sample_batches set serial_from=n.serial_from, serial_to=n.serial_to,
    source_project = coalesce(lv.txt(b,'source_project',1,160), source_project),
    sample_type = case when b->>'sample_type' is null then sample_type else nullif(lv.txt(b,'sample_type',0,100),'') end,
    date_stored = coalesce((b->>'date_stored')::date, date_stored),
    responsible_user_id = coalesce((b->>'responsible_user_id')::int, responsible_user_id),
    notes = case when b->>'notes' is null then notes else nullif(btrim(b->>'notes'),'') end
  where id=s.id returning * into n;
  new_ := jsonb_build_object('serial_from',n.serial_from,'serial_to',n.serial_to,'source_project',n.source_project,
    'sample_type',n.sample_type,'date_stored',n.date_stored,'responsible_user_id',n.responsible_user_id,'notes',n.notes);
  if prev <> new_ then
    perform lv.log('SAMPLE_UPDATED','sample_batch',s.id::text,s.batch_code,'Updated sample batch '||s.batch_code, prev, new_, me.id);
  end if;
  return lv.sample_json(s.id, w);
end $$;

create function lv.sample_archive(p_id int) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_writer(); s lv.sample_batches; bx lv.boxes; st text;
begin
  select * into s from lv.sample_batches where id=p_id for update;
  if s.id is null then perform lv.fail(404,'Sample batch not found'); end if;
  perform lv.can_manage_sample(me, s);
  if s.status='ARCHIVED' then return lv.sample_json(s.id); end if;
  select * into bx from lv.boxes where id=s.box_id for update;
  update lv.sample_batches set status='ARCHIVED' where id=s.id;
  st := lv.recalc_box(bx.id);
  perform lv.log('SAMPLE_ARCHIVED','sample_batch',s.id::text,s.batch_code,
    format('Archived sample batch %s from box %s', s.batch_code, bx.location_code),
    jsonb_build_object('status','ACTIVE','box_status',bx.status), jsonb_build_object('status','ARCHIVED','box_status',st), me.id);
  perform lv.log_status(bx.id, bx.status, me.id);
  return lv.sample_json(s.id);
end $$;

create function lv.sample_transfer(p_id int, b jsonb) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_writer(); s lv.sample_batches; src lv.boxes; tgt lv.boxes;
begin
  select * into s from lv.sample_batches where id=p_id for update;
  if s.id is null then perform lv.fail(404,'Sample batch not found'); end if;
  perform lv.can_manage_sample(me, s);
  if s.status <> 'ACTIVE' then perform lv.fail(400,'Only active sample batches can be transferred'); end if;
  if s.box_id = (b->>'target_box_id')::int then perform lv.fail(400,'Destination box must be different from current box'); end if;
  select * into src from lv.boxes where id=s.box_id for update;
  select * into tgt from lv.boxes where id=(b->>'target_box_id')::int for update;
  if tgt.id is null then perform lv.fail(404,'Destination box not found'); end if;
  if tgt.status='UNAVAILABLE' then perform lv.fail(400,format('Destination box %s is unavailable', tgt.location_code)); end if;
  update lv.sample_batches set box_id=tgt.id where id=s.id;
  if coalesce((b->>'assign_responsible_to_box')::boolean,true) then
    insert into lv.box_responsibilities(box_id,user_id,assigned_by_id)
    values (tgt.id, coalesce(s.responsible_user_id, me.id), me.id) on conflict do nothing;
  end if;
  perform lv.recalc_box(src.id);
  perform lv.recalc_box(tgt.id);
  perform lv.log('SAMPLE_MOVED','sample_batch',s.id::text,s.batch_code,
    format('Transferred %s from %s to %s', s.batch_code, src.location_code, tgt.location_code)||coalesce(' ('||nullif(b->>'note','')||')',''),
    jsonb_build_object('box_id',src.id,'box_code',src.location_code), jsonb_build_object('box_id',tgt.id,'box_code',tgt.location_code), me.id);
  perform lv.log_status(src.id, src.status, me.id);
  perform lv.log_status(tgt.id, tgt.status, me.id);
  return lv.sample_json(s.id);
end $$;

create function lv.sample_delete(p_id int) returns jsonb language plpgsql set search_path = '' as $$
declare me lv.users := lv.require_admin(); s lv.sample_batches; prev text;
begin
  select * into s from lv.sample_batches where id=p_id for update;
  if s.id is null then perform lv.fail(404,'Sample batch not found'); end if;
  select status into prev from lv.boxes where id=s.box_id for update;
  delete from lv.sample_batches where id=s.id;
  perform lv.recalc_box(s.box_id);
  perform lv.log('SAMPLE_DELETED','sample_batch',s.id::text,s.batch_code,'Permanently deleted sample batch '||s.batch_code,
    to_jsonb(s), null, me.id);
  perform lv.log_status(s.box_id, prev, me.id);
  return jsonb_build_object('deleted', true);
end $$;
