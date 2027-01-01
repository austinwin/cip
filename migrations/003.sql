alter table anchor alter column created_at set default clock_timestamp();
create index file_leases on source_file(uploaded_at) where processing in ('quarantine','indexing');
create index membership_by_user on membership(user_id) where active;
create index session_expiry on login(expires);
