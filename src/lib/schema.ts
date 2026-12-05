export const SCHEMA_SQL = /* sql */ `
create table if not exists users (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,
  name text,
  role text not null default 'organizer' check (role in ('organizer','fan','scout','admin')),
  session_version integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists orgs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  name text not null,
  kind text not null default 'organizer' check (kind in ('organizer','academy','club')),
  created_at timestamptz not null default now()
);

create table if not exists tournaments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references orgs(id) on delete cascade,
  name text not null,
  slug text not null unique,
  format text not null check (format in (
    'LEAGUE_SINGLE','LEAGUE_DOUBLE','LEAGUE_SPLIT','LEAGUE_PLAYOFFS',
    'KNOCKOUT_SINGLE','KNOCKOUT_DOUBLE','KNOCKOUT_TWO_LEGGED',
    'GROUP_KO','GROUP_KO_TWO_LEGGED','SWISS','MULTI_GROUP_LEAGUE',
    'CUSTOM_MANUAL','FESTIVAL'
  )),
  config jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft','published','live','completed','archived')),
  starts_on date,
  ends_on date,
  venue text,
  entry_fee integer not null default 0,
  platform_fee_percent integer not null default 5,
  predictions_enabled boolean not null default false,
  sponsor_name text,
  sponsor_logo_url text,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  name text not null,
  short_name text,
  crest_url text,
  created_at timestamptz not null default now(),
  unique (tournament_id, name)
);

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  dob date,
  position text,
  photo_url text,
  guardian_name text,
  guardian_phone text,
  public_visible boolean not null default false,
  created_by_org_id uuid references orgs(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists registrations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  jersey_no integer,
  is_captain boolean not null default false,
  created_at timestamptz not null default now(),
  unique (tournament_id, player_id)
);

create table if not exists fixtures (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  match_no integer not null,
  round integer not null default 1,
  stage text not null default 'league',
  group_name text,
  tie_no integer,
  leg integer,
  home_label text,
  away_label text,
  home_team_id uuid references teams(id) on delete set null,
  away_team_id uuid references teams(id) on delete set null,
  kickoff_at timestamptz,
  venue text,
  status text not null default 'scheduled' check (status in ('scheduled','live','completed','postponed','abandoned','awarded','bye')),
  home_score integer,
  away_score integer,
  penalty_home integer,
  penalty_away integer,
  awarded_reason text,
  next_fixture_id uuid references fixtures(id) on delete set null,
  next_slot text check (next_slot in ('home','away')),
  loser_fixture_id uuid references fixtures(id) on delete set null,
  loser_slot text check (loser_slot in ('home','away')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tournament_id, match_no)
);

create table if not exists match_events (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references fixtures(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  player_id uuid references players(id) on delete set null,
  type text not null check (type in ('goal','own_goal','assist','yellow','red')),
  minute integer,
  created_at timestamptz not null default now()
);

create table if not exists fee_ledger (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  amount integer not null,
  method text not null default 'cash' check (method in ('cash','transfer','paystack','other')),
  reference text,
  note text,
  recorded_by uuid not null references users(id),
  recorded_at timestamptz not null default now()
);

create table if not exists audit_events (
  id bigserial primary key,
  actor_id uuid references users(id) on delete set null,
  org_id uuid,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists consent_records (
  id uuid primary key default gen_random_uuid(),
  player_id uuid not null references players(id) on delete cascade,
  kind text not null default 'public_profile' check (kind in ('registration','public_profile')),
  guardian_name text,
  guardian_phone text,
  policy_version text not null default 'v1',
  granted boolean not null default false,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);

create table if not exists otp_codes (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  code_hash text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists predictions (
  id uuid primary key default gen_random_uuid(),
  fixture_id uuid not null references fixtures(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  home_score integer not null check (home_score >= 0 and home_score <= 99),
  away_score integer not null check (away_score >= 0 and away_score <= 99),
  points integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (fixture_id, user_id)
);

create table if not exists result_submissions (
  id text primary key,
  fixture_id uuid not null references fixtures(id) on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists payment_links (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now(),
  unique (tournament_id, team_id)
);

create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references tournaments(id) on delete cascade,
  team_id uuid not null references teams(id) on delete cascade,
  link_id uuid references payment_links(id) on delete set null,
  gross_amount integer not null check (gross_amount >= 0),
  platform_fee integer not null default 0 check (platform_fee >= 0),
  net_amount integer not null default 0 check (net_amount >= 0),
  method text not null check (method in ('paystack','transfer','cash')),
  status text not null default 'pending' check (status in ('pending','paid','failed','cancelled')),
  reference text not null unique,
  provider_reference text,
  payer_name text,
  payer_phone text,
  note text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists idx_tournaments_org on tournaments(org_id);
create index if not exists idx_tournaments_slug on tournaments(slug);
create index if not exists idx_teams_tournament on teams(tournament_id);
create index if not exists idx_registrations_tournament on registrations(tournament_id);
create index if not exists idx_registrations_team on registrations(team_id);
create index if not exists idx_fixtures_tournament on fixtures(tournament_id);
create index if not exists idx_fixtures_kickoff on fixtures(tournament_id, kickoff_at);
create index if not exists idx_events_fixture on match_events(fixture_id);
create index if not exists idx_events_player on match_events(player_id);
create index if not exists idx_fee_tournament on fee_ledger(tournament_id, team_id);
create index if not exists idx_audit_org on audit_events(org_id, created_at);
create index if not exists idx_otp_phone on otp_codes(phone, created_at);
create index if not exists idx_predictions_fixture on predictions(fixture_id);
create index if not exists idx_payment_links_token on payment_links(token);
create index if not exists idx_payments_tournament on payments(tournament_id, team_id);
create index if not exists idx_payments_reference on payments(reference);

-- Forward-compatible migrations for databases created by earlier builds.
alter table tournaments drop constraint if exists tournaments_format_check;
alter table tournaments add constraint tournaments_format_check check (format in (
  'LEAGUE_SINGLE','LEAGUE_DOUBLE','LEAGUE_SPLIT','LEAGUE_PLAYOFFS',
  'KNOCKOUT_SINGLE','KNOCKOUT_DOUBLE','KNOCKOUT_TWO_LEGGED',
  'GROUP_KO','GROUP_KO_TWO_LEGGED','SWISS','MULTI_GROUP_LEAGUE',
  'CUSTOM_MANUAL','FESTIVAL'
));
alter table tournaments add column if not exists platform_fee_percent integer not null default 5;
alter table fixtures add column if not exists tie_no integer;
alter table fixtures add column if not exists leg integer;
alter table fixtures add column if not exists home_label text;
alter table fixtures add column if not exists away_label text;
alter table fixtures add column if not exists loser_fixture_id uuid references fixtures(id) on delete set null;
alter table fixtures add column if not exists loser_slot text;
alter table fee_ledger add column if not exists payment_id uuid references payments(id) on delete set null;
`;
