-- Everything lives in its own schema. Supabase's Data API only exposes
-- "public", so these tables stay reachable through our API alone.
create table jobfile.users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  name          text not null,
  password_hash text not null,
  is_demo       boolean not null default false,
  created_at    timestamptz not null default now()
);
create unique index users_email_key on jobfile.users (lower(email));

create table jobfile.companies (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references jobfile.users on delete cascade,
  name       text not null,
  created_at timestamptz not null default now(),
  unique (user_id, id)
);
create unique index companies_user_name_key on jobfile.companies (user_id, lower(name));

create table jobfile.resumes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references jobfile.users on delete cascade,
  label       text not null,
  file_name   text not null,
  mime_type   text not null,
  storage_key text not null,
  size_bytes  integer not null,
  sha256      text not null,
  created_at  timestamptz not null default now(),
  unique (user_id, id),
  unique (user_id, sha256)
);

create table jobfile.applications (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references jobfile.users on delete cascade,
  company_id     uuid not null,
  resume_id      uuid,
  position       text not null,
  jd_text        text not null default '',
  job_url        text,
  source         text,
  location       text,
  notes          text not null default '',
  status         text not null
                 check (status in ('saved', 'applied', 'interview', 'offer', 'rejected')),
  applied_at     date,
  followed_up_at date,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Composite keys: the database itself refuses to link one user's
  -- application to another user's CV or company.
  foreign key (user_id, company_id) references jobfile.companies (user_id, id),
  foreign key (user_id, resume_id)  references jobfile.resumes (user_id, id)
);
create index applications_user_status_idx on jobfile.applications (user_id, status);
create index applications_resume_idx on jobfile.applications (resume_id);
create index applications_company_idx on jobfile.applications (company_id);

create table jobfile.status_history (
  id             bigint generated always as identity primary key,
  application_id uuid not null references jobfile.applications on delete cascade,
  from_status    text,
  to_status      text not null,
  changed_at     timestamptz not null default now()
);
create index status_history_application_idx on jobfile.status_history (application_id, id);
