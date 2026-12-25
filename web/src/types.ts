export type ScriptKey =
  | "TOPSIDE_SNOWBALL"
  | "BOT_DRAKE_STACK"
  | "MID_SKIRMISH_TEMPO"
  | "SCALE_CONCEDE";

export interface ScriptStat {
  n: number;
  pct: number;
  wr: number | null;
  ci: [number, number] | null;
}

export interface PhaseAggregate {
  n: number;
  wins: number;
  wr: number;
  ci: [number, number];
  fwd: number | null;
  vspm: number | null;
  draftMedDt: number | null;
  scuttleTopPct: number;
  plateTopPct: number;
  leadThrowPct: number;
  bppAvgGold: number;
  scripts: Record<ScriptKey, ScriptStat>;
}

export interface BanTarget {
  champ: string;
  picks: number;
  rawWr: number;
  deniedG2N: number;
  wrWith: number;
  wrDenied: number;
  deltaWr: number;
  carriesScript: ScriptKey;
  scriptWithPct: number;
  scriptDeniedPct: number;
  scriptDropPts: number;
}

export interface ProofTeamGame {
  teamId: string;
  teamName: string;
  side: string;
  won: boolean;
  script: ScriptKey;
  fwd: number | null;
  vspm: number | null;
  sc_top: number;
  sc_bot: number;
  grubs: number;
  drakes: number;
  pl_top: number;
  pl_mid: number;
  pl_bot: number;
  bppGold: number;
  draftMedDt: number | null;
  picks: { player: string; champ: string }[];
  bans: string[];
}

export interface ProofKill {
  t: number;
  tid: string;
  x: number;
  y: number;
  killer: string;
  victim: string;
}

export interface ProofObjective {
  t: number;
  tid: string;
  kind: string;
  label: string;
}

export interface ProofDraftStep {
  action: "ban" | "pick";
  teamId: string;
  champ: string;
  dt: number | null;
}

export interface ProofGame {
  gameNumber: number;
  durationSec: number;
  patch: string;
  burnedBefore: string[];
  draftSteps: ProofDraftStep[];
  kills: ProofKill[];
  objectives: ProofObjective[];
  teams: ProofTeamGame[];
}

export interface ProofSeries {
  seriesId: string;
  event: string;
  stage: string;
  date: string;
  teamsLabel: string;
  numGames: number;
  games: ProofGame[];
}

export interface TeamProfile {
  teamId: string;
  name: string;
  league: string;
  seriesCount: number;
  gamesCount: number;
  bo5Count: number;
  modalScript: ScriptKey;
  fractureL1: number;
  overall: PhaseAggregate;
  early: PhaseAggregate;
  deep: PhaseAggregate | null;
  g45: PhaseAggregate | null;
  wrDecayPts: number;
  fwdDecayPts: number;
  topPicks: { champ: string; n: number; wr: number; script: ScriptKey }[];
  topBansBy: { champ: string; n: number }[];
  topBannedAgainst: { champ: string; n: number }[];
  slowPivots: { champ: string; n: number }[];
  banTargets: BanTarget[];
  halftime: {
    postLossGames: number;
    scriptFlipPct: number | null;
    banRepeatPct: number | null;
  };
  proofSeries: ProofSeries[];
}

export interface ChampionMeta {
  n: number;
  wr: number;
  scripts: Record<ScriptKey, number>;
  primaryScript: ScriptKey;
}

export interface ScriptBreakDataset {
  generatedAt: string;
  corpus: {
    seriesCount: number;
    gamesCount: number;
    multiGameSeries: number;
    g3PlusSeries: number;
    bo5Series: number;
    teamsTotal: number;
    teamsProfiled: number;
    championsTotal: number;
    leagueScriptPrior: Record<ScriptKey, number>;
    leagueScriptWr: Record<ScriptKey, number>;
  };
  validation: {
    trainYear: number;
    testYear: number;
    testTeamGames: number;
    baselineScriptAcc: number;
    modelScriptAcc: number;
    scriptAccLiftPts: number;
    baselineBrier: number;
    modelBrier: number;
  };
  teams: TeamProfile[];
  champions: Record<string, ChampionMeta>;
}
