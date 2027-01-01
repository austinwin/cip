alter table app_user add password_hash text, add manager boolean default false;
create table login(token text primary key, account uuid references app_user, expires timestamptz default now()+interval '12 hours');
create table settings(name text primary key, value text not null);
create table receipt(actor uuid references app_user, id uuid, fingerprint text, result jsonb, primary key(actor,id));
create table blob_chunk(key text,part integer,data bytea not null,primary key(key,part));
alter table source_file add pages int,add attempts int default 0,add lease timestamptz,add error text;
alter table pdf_page add thumbnail bytea, add raw_label text,add ocr bool default false;
create index searchable on pdf_page using gin(to_tsvector('simple',plain_text));
create table released(project_id uuid,file_id uuid,user_id uuid,primary key(project_id,file_id,user_id),
foreign key(project_id,file_id) references source_file,foreign key(project_id,user_id) references membership);
create table completed(project_id uuid,user_id uuid,submission_id uuid,page_id uuid,file_id uuid,
primary key(project_id,user_id,submission_id,page_id),
foreign key(project_id,user_id) references membership,foreign key(project_id,submission_id,file_id) references package_file,
foreign key(project_id,file_id,page_id) references pdf_page(project_id,file_id,id));
create unique index one_clock on review_session(user_id) where ended_at is null;
create function protect() returns trigger language plpgsql as $$
begin
 if tg_table_name='source_file' and tg_op='UPDATE' then
 if (to_jsonb(new)-array['pages','processing','attempts','error','lease'])=(to_jsonb(old)-array['pages','processing','attempts','error','lease']) then return new; end if;
 end if;
 raise exception 'immutable record';
end $$;
do $$ declare t text; begin
foreach t in array array['anchor','review_event','project_event','source_file','blob_chunk','exchange_batch','exchange_item','package_file'] loop
execute format('create trigger immutable before update or delete on %I for each row execute function protect()', t);
end loop; end $$;
create function guard_manifest() returns trigger language plpgsql as $$
begin
 if exists(select 1 from submission where project_id=new.project_id and id=new.submission_id and sealed_at is not null for update) then raise exception 'sealed'; end if;
 return new;
end $$;
create trigger guard before insert on package_file for each row execute function guard_manifest();
create trigger sealed before update or delete on submission for each row when(old.sealed_at is not null) execute function protect();
alter table anchor add check(kind<>'pdf' or (geometry ?& array['shape','points','space'] and geometry->>'space'='pdf-user' and jsonb_array_length(geometry->'points')=case geometry->>'shape' when 'point' then 1 when 'box' then 4 when 'arrow' then 2 else -1 end));
