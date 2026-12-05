import { one, q } from "./db";
import type {
  EventRow,
  FeeRow,
  FixtureRow,
  OrgRow,
  PredictionRow,
  RegistrationRow,
  TeamRow,
  TournamentRow,
} from "./types";

export async function getOrg(orgId: string): Promise<OrgRow | null> {
  return one<OrgRow>(
    `select id, owner_id, name, kind, created_at::text
     from orgs where id = $1`,
    [orgId],
  );
}

export interface AuditEventRow {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  actor_name: string | null;
  actor_phone: string | null;
}

export async function listAuditEvents(
  orgId: string,
  limit = 100,
): Promise<AuditEventRow[]> {
  return q<AuditEventRow>(
    `select e.id::text as id, e.action, e.entity, e.entity_id, e.metadata,
            e.created_at::text as created_at,
            u.name as actor_name, u.phone as actor_phone
     from audit_events e
     left join users u on u.id = e.actor_id
     where e.org_id = $1
     order by e.created_at desc, e.id desc
     limit $2`,
    [orgId, Math.max(1, Math.min(500, limit))],
  );
}

export async function getTournamentBySlug(slug: string): Promise<TournamentRow | null> {
  return one<TournamentRow>(
    `select t.id, t.org_id, t.name, t.slug, t.format, t.config, t.status,
            t.starts_on::text as starts_on, t.ends_on::text as ends_on, t.venue,
            t.entry_fee, t.platform_fee_percent, t.predictions_enabled, t.sponsor_name, t.sponsor_logo_url,
            t.created_by, t.created_at::text, t.updated_at::text,
            o.name as org_name
     from tournaments t
     join orgs o on o.id = t.org_id
     where t.slug = $1`,
    [slug],
  );
}

export async function getTournamentById(id: string): Promise<TournamentRow | null> {
  return one<TournamentRow>(
    `select id, org_id, name, slug, format, config, status,
            starts_on::text as starts_on, ends_on::text as ends_on, venue,
            entry_fee, platform_fee_percent, predictions_enabled, sponsor_name, sponsor_logo_url,
            created_by, created_at::text, updated_at::text
     from tournaments where id = $1`,
    [id],
  );
}

export async function getTournamentForOrg(
  id: string,
  orgId: string,
): Promise<TournamentRow | null> {
  return one<TournamentRow>(
    `select id, org_id, name, slug, format, config, status,
            starts_on::text as starts_on, ends_on::text as ends_on, venue,
            entry_fee, platform_fee_percent, predictions_enabled, sponsor_name, sponsor_logo_url,
            created_by, created_at::text, updated_at::text
     from tournaments where id = $1 and org_id = $2`,
    [id, orgId],
  );
}

export interface DashboardTournament extends TournamentRow {
  team_count: number;
  fixture_count: number;
  completed_count: number;
}

export async function listOrgTournaments(orgId: string): Promise<DashboardTournament[]> {
  return q<DashboardTournament>(
    `select t.id, t.org_id, t.name, t.slug, t.format, t.config, t.status,
            t.starts_on::text as starts_on, t.ends_on::text as ends_on, t.venue,
            t.entry_fee, t.platform_fee_percent, t.predictions_enabled, t.sponsor_name, t.sponsor_logo_url,
            t.created_by, t.created_at::text, t.updated_at::text,
            (select count(*)::int from teams where tournament_id = t.id) as team_count,
            (select count(*)::int from fixtures where tournament_id = t.id) as fixture_count,
            (select count(*)::int from fixtures where tournament_id = t.id and status in ('completed','awarded')) as completed_count
     from tournaments t
     where t.org_id = $1
     order by t.created_at desc`,
    [orgId],
  );
}

export async function getTeams(tournamentId: string): Promise<TeamRow[]> {
  return q<TeamRow>(
    `select id, tournament_id, name, short_name, crest_url, created_at::text
     from teams where tournament_id = $1 order by name`,
    [tournamentId],
  );
}

export async function getFixtures(tournamentId: string): Promise<FixtureRow[]> {
  return q<FixtureRow>(
    `select f.id, f.tournament_id, f.match_no, f.round, f.stage, f.group_name,
            f.tie_no, f.leg, f.home_label, f.away_label,
            f.home_team_id, f.away_team_id, f.kickoff_at::text as kickoff_at,
            f.venue, f.status, f.home_score, f.away_score,
            f.penalty_home, f.penalty_away, f.awarded_reason,
            f.next_fixture_id, f.next_slot, f.loser_fixture_id, f.loser_slot,
            ht.name as home_name, awt.name as away_name
     from fixtures f
     left join teams ht on ht.id = f.home_team_id
     left join teams awt on awt.id = f.away_team_id
     where f.tournament_id = $1
     order by f.round asc, f.match_no asc`,
    [tournamentId],
  );
}

export async function getFixtureById(id: string): Promise<FixtureRow | null> {
  return one<FixtureRow>(
    `select f.id, f.tournament_id, f.match_no, f.round, f.stage, f.group_name,
            f.tie_no, f.leg, f.home_label, f.away_label,
            f.home_team_id, f.away_team_id, f.kickoff_at::text as kickoff_at,
            f.venue, f.status, f.home_score, f.away_score,
            f.penalty_home, f.penalty_away, f.awarded_reason,
            f.next_fixture_id, f.next_slot, f.loser_fixture_id, f.loser_slot,
            ht.name as home_name, awt.name as away_name
     from fixtures f
     left join teams ht on ht.id = f.home_team_id
     left join teams awt on awt.id = f.away_team_id
     where f.id = $1`,
    [id],
  );
}

export async function getEvents(tournamentId: string): Promise<EventRow[]> {
  return q<EventRow>(
    `select e.id, e.fixture_id, e.team_id, e.player_id, e.type, e.minute,
            p.full_name as player_name, t.name as team_name
     from match_events e
     join fixtures f on f.id = e.fixture_id
     join teams t on t.id = e.team_id
     left join players p on p.id = e.player_id
     where f.tournament_id = $1
     order by f.match_no asc, e.minute asc nulls last, e.created_at asc`,
    [tournamentId],
  );
}

export async function getFixtureByMatchNo(
  tournamentId: string,
  matchNo: number,
): Promise<FixtureRow | null> {
  return one<FixtureRow>(
    `select f.id, f.tournament_id, f.match_no, f.round, f.stage, f.group_name,
            f.tie_no, f.leg, f.home_label, f.away_label,
            f.home_team_id, f.away_team_id, f.kickoff_at::text as kickoff_at,
            f.venue, f.status, f.home_score, f.away_score,
            f.penalty_home, f.penalty_away, f.awarded_reason,
            f.next_fixture_id, f.next_slot, f.loser_fixture_id, f.loser_slot,
            ht.name as home_name, awt.name as away_name
     from fixtures f
     left join teams ht on ht.id = f.home_team_id
     left join teams awt on awt.id = f.away_team_id
     where f.tournament_id = $1 and f.match_no = $2`,
    [tournamentId, matchNo],
  );
}

export async function getEventsForFixture(fixtureId: string): Promise<EventRow[]> {
  return q<EventRow>(
    `select e.id, e.fixture_id, e.team_id, e.player_id, e.type, e.minute,
            p.full_name as player_name, t.name as team_name
     from match_events e
     join teams t on t.id = e.team_id
     left join players p on p.id = e.player_id
     where e.fixture_id = $1
     order by e.minute asc nulls last, e.created_at asc`,
    [fixtureId],
  );
}

export async function getSquads(tournamentId: string): Promise<RegistrationRow[]> {
  return q<RegistrationRow>(
    `select r.id, r.tournament_id, r.team_id, r.player_id, r.jersey_no, r.is_captain,
            p.full_name, p.position, p.dob::text as dob, p.public_visible,
            t.name as team_name
     from registrations r
     join players p on p.id = r.player_id
     join teams t on t.id = r.team_id
     where r.tournament_id = $1
     order by t.name asc, p.full_name asc`,
    [tournamentId],
  );
}

export async function getFeeStatus(tournamentId: string): Promise<FeeRow[]> {
  return q<FeeRow>(
    `select t.id as team_id, t.name as team_name,
            coalesce(sum(l.amount), 0)::int as paid,
            count(l.id)::int as entries,
            max(l.recorded_at)::text as last_paid_at
     from teams t
     left join fee_ledger l on l.team_id = t.id and l.tournament_id = t.tournament_id
     where t.tournament_id = $1
     group by t.id, t.name
     order by t.name asc`,
    [tournamentId],
  );
}

export async function getPredictionsForFixture(fixtureId: string): Promise<PredictionRow[]> {
  return q<PredictionRow>(
    `select p.id, p.fixture_id, p.user_id, p.home_score, p.away_score, p.points,
            u.name
     from predictions p
     join users u on u.id = p.user_id
     where p.fixture_id = $1
     order by p.created_at asc`,
    [fixtureId],
  );
}

export async function getPredictionForUser(
  fixtureId: string,
  userId: string,
): Promise<PredictionRow | null> {
  return one<PredictionRow>(
    `select id, fixture_id, user_id, home_score, away_score, points
     from predictions where fixture_id = $1 and user_id = $2`,
    [fixtureId, userId],
  );
}

export interface LeaderboardRow {
  user_id: string;
  name: string | null;
  points: number;
  predictions: number;
}

export async function getLeaderboard(tournamentId: string): Promise<LeaderboardRow[]> {
  return q<LeaderboardRow>(
    `select u.id as user_id, u.name,
            coalesce(sum(p.points), 0)::int as points,
            count(p.id)::int as predictions
     from predictions p
     join users u on u.id = p.user_id
     join fixtures f on f.id = p.fixture_id
     where f.tournament_id = $1 and p.points is not null
     group by u.id, u.name
     order by points desc, predictions asc, u.name asc
     limit 25`,
    [tournamentId],
  );
}

export async function getPredictionCount(tournamentId: string): Promise<number> {
  const row = await one<{ count: string }>(
    `select count(*)::text as count
     from predictions p join fixtures f on f.id = p.fixture_id
     where f.tournament_id = $1`,
    [tournamentId],
  );
  return Number(row?.count ?? 0);
}

export interface FeeEntryRow {
  id: string;
  team_name: string;
  amount: number;
  method: string;
  reference: string | null;
  note: string | null;
  recorded_at: string;
  actor_name: string | null;
}

export async function getFeeEntries(tournamentId: string): Promise<FeeEntryRow[]> {
  return q<FeeEntryRow>(
    `select l.id, t.name as team_name, l.amount, l.method, l.reference, l.note,
            l.recorded_at::text as recorded_at, u.name as actor_name
     from fee_ledger l
     join teams t on t.id = l.team_id
     left join users u on u.id = l.recorded_by
     where l.tournament_id = $1
     order by l.recorded_at desc
     limit 60`,
    [tournamentId],
  );
}

export async function getFeaturedTournament(): Promise<TournamentRow | null> {
  return one<TournamentRow>(
    `select t.id, t.org_id, t.name, t.slug, t.format, t.config, t.status,
            t.starts_on::text as starts_on, t.ends_on::text as ends_on, t.venue,
            t.entry_fee, t.platform_fee_percent, t.predictions_enabled, t.sponsor_name, t.sponsor_logo_url,
            t.created_by, t.created_at::text, t.updated_at::text,
            o.name as org_name
     from tournaments t
     join orgs o on o.id = t.org_id
     where t.status in ('published','live','completed')
     order by t.created_at desc limit 1`,
  );
}
