import { initials, isMinor } from "./format-utils";
import type { RegistrationRow } from "./types";

export interface PlayerView {
  name: string;
  teamName: string;
  isMinor: boolean;
  publicVisible: boolean;
}

/**
 * Players are private by default. A minor is only named publicly once a
 * guardian opt-in has been recorded (surfaced here as `public_visible`).
 * Everyone else falls back to initials.
 */
export function playerView(
  playerId: string | null | undefined,
  fallbackName: string | null | undefined,
  squads: RegistrationRow[],
): PlayerView {
  const registration = playerId
    ? squads.find((row) => row.player_id === playerId)
    : undefined;

  const fullName = registration?.full_name ?? fallbackName ?? "Unknown player";
  const minor = isMinor(registration?.dob);
  const visible = registration?.public_visible ?? false;

  return {
    name: minor && !visible ? initials(fullName) : fullName,
    teamName: registration?.team_name ?? "",
    isMinor: minor,
    publicVisible: visible,
  };
}
