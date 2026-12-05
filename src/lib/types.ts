export interface UserRow {
  id: string;
  phone: string;
  name: string | null;
  role: "organizer" | "fan" | "scout" | "admin";
  session_version: number;
  created_at: string;
}

export interface OrgRow {
  id: string;
  owner_id: string;
  name: string;
  kind: "organizer" | "academy" | "club";
  created_at: string;
}

export interface TournamentRow {
  id: string;
  org_id: string;
  name: string;
  slug: string;
  format:
    | "LEAGUE_SINGLE"
    | "LEAGUE_DOUBLE"
    | "LEAGUE_SPLIT"
    | "LEAGUE_PLAYOFFS"
    | "KNOCKOUT_SINGLE"
    | "KNOCKOUT_DOUBLE"
    | "KNOCKOUT_TWO_LEGGED"
    | "GROUP_KO"
    | "GROUP_KO_TWO_LEGGED"
    | "SWISS"
    | "MULTI_GROUP_LEAGUE"
    | "CUSTOM_MANUAL"
    | "FESTIVAL";
  config: Record<string, unknown>;
  status: "draft" | "published" | "live" | "completed" | "archived";
  starts_on: string | null;
  ends_on: string | null;
  venue: string | null;
  entry_fee: number;
  platform_fee_percent: number;
  predictions_enabled: boolean;
  sponsor_name: string | null;
  sponsor_logo_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  org_name?: string;
}

export interface TeamRow {
  id: string;
  tournament_id: string;
  name: string;
  short_name: string | null;
  crest_url: string | null;
  created_at?: string;
}

export interface FixtureRow {
  id: string;
  tournament_id: string;
  match_no: number;
  round: number;
  stage: string;
  group_name: string | null;
  tie_no: number | null;
  leg: number | null;
  home_label: string | null;
  away_label: string | null;
  home_team_id: string | null;
  away_team_id: string | null;
  kickoff_at: string | null;
  venue: string | null;
  status: "scheduled" | "live" | "completed" | "postponed" | "abandoned" | "awarded" | "bye";
  home_score: number | null;
  away_score: number | null;
  penalty_home: number | null;
  penalty_away: number | null;
  awarded_reason: string | null;
  next_fixture_id: string | null;
  next_slot: "home" | "away" | null;
  loser_fixture_id: string | null;
  loser_slot: "home" | "away" | null;
  home_name?: string | null;
  away_name?: string | null;
}

export interface RegistrationRow {
  id: string;
  tournament_id: string;
  team_id: string;
  player_id: string;
  jersey_no: number | null;
  is_captain: boolean;
  full_name: string;
  position: string | null;
  dob: string | null;
  public_visible: boolean;
  team_name: string;
}

export interface EventRow {
  id: string;
  fixture_id: string;
  team_id: string;
  player_id: string | null;
  type: "goal" | "own_goal" | "assist" | "yellow" | "red";
  minute: number | null;
  player_name: string | null;
  team_name: string;
}

export interface FeeRow {
  team_id: string;
  team_name: string;
  paid: number;
  entries: number;
  last_paid_at: string | null;
}

export interface PredictionRow {
  id: string;
  fixture_id: string;
  user_id: string;
  home_score: number;
  away_score: number;
  points: number | null;
  name: string | null;
  phone?: string;
}
