import {
  type FormatCode,
  type FormatConfig,
  type FormatStrategy,
  type GenerationResult,
  type TeamRef,
} from "./types";
import {
  customManualStrategy,
  festivalStrategy,
  groupKoStrategy,
  groupKoTwoLeggedStrategy,
  knockoutDoubleStrategy,
  knockoutStrategy,
  knockoutTwoLeggedStrategy,
  leagueDoubleStrategy,
  leaguePlayoffsStrategy,
  leagueSingleStrategy,
  leagueSplitStrategy,
  multiGroupStrategy,
  swissStrategy,
} from "./builders";

export const FORMATS: Record<FormatCode, FormatStrategy> = {
  LEAGUE_SINGLE: leagueSingleStrategy,
  LEAGUE_DOUBLE: leagueDoubleStrategy,
  LEAGUE_SPLIT: leagueSplitStrategy,
  LEAGUE_PLAYOFFS: leaguePlayoffsStrategy,
  KNOCKOUT_SINGLE: knockoutStrategy,
  KNOCKOUT_DOUBLE: knockoutDoubleStrategy,
  KNOCKOUT_TWO_LEGGED: knockoutTwoLeggedStrategy,
  GROUP_KO: groupKoStrategy,
  GROUP_KO_TWO_LEGGED: groupKoTwoLeggedStrategy,
  SWISS: swissStrategy,
  MULTI_GROUP_LEAGUE: multiGroupStrategy,
  CUSTOM_MANUAL: customManualStrategy,
  FESTIVAL: festivalStrategy,
};

export const FORMAT_LIST = Object.values(FORMATS);

export function getFormat(code: string): FormatStrategy {
  const format = FORMATS[code as FormatCode];
  if (!format) throw new Error(`Unknown format: ${code}`);
  return format;
}

export function isFormatCode(code: string): code is FormatCode {
  return Boolean(FORMATS[code as FormatCode]);
}

export function generateFixtures(
  format: FormatCode,
  teams: TeamRef[],
  config: FormatConfig,
): GenerationResult {
  return getFormat(format).generate(teams, config);
}

export * from "./types";
export {
  seedOrder,
  allocateGroups,
  groupQualifierSlots,
  playoffSlots,
  swissRoundFixtures,
} from "./builders";
