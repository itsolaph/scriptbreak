import type { ChampionMeta, ScriptBreakDataset, ScriptKey, TeamProfile } from "../types";
import { SCRIPT_ORDER } from "./ddragon";

export interface DraftStepDef {
  step: number;
  side: "blue" | "red";
  action: "ban" | "pick";
  label: string;
}

// Official Riot Pro 20-step Pick/Ban Order
export const PRO_DRAFT_ORDER: DraftStepDef[] = [
  { step: 1, side: "blue", action: "ban", label: "B1 Ban" },
  { step: 2, side: "red", action: "ban", label: "R1 Ban" },
  { step: 3, side: "blue", action: "ban", label: "B2 Ban" },
  { step: 4, side: "red", action: "ban", label: "R2 Ban" },
  { step: 5, side: "blue", action: "ban", label: "B3 Ban" },
  { step: 6, side: "red", action: "ban", label: "R3 Ban" },
  { step: 7, side: "blue", action: "pick", label: "B1 Pick" },
  { step: 8, side: "red", action: "pick", label: "R1 Pick" },
  { step: 9, side: "red", action: "pick", label: "R2 Pick" },
  { step: 10, side: "blue", action: "pick", label: "B2 Pick" },
  { step: 11, side: "blue", action: "pick", label: "B3 Pick" },
  { step: 12, side: "red", action: "pick", label: "R3 Pick" },
  { step: 13, side: "red", action: "ban", label: "R4 Ban" },
  { step: 14, side: "blue", action: "ban", label: "B4 Ban" },
  { step: 15, side: "red", action: "ban", label: "R5 Ban" },
  { step: 16, side: "blue", action: "ban", label: "B5 Ban" },
  { step: 17, side: "red", action: "pick", label: "R4 Pick" },
  { step: 18, side: "blue", action: "pick", label: "B4 Pick" },
  { step: 19, side: "blue", action: "pick", label: "B5 Pick" },
  { step: 20, side: "red", action: "pick", label: "R5 Pick" },
];

export interface LiveImpactResult {
  oppScriptProbs: Record<ScriptKey, number>;
  topOppScript: ScriptKey;
  ourWinProb: number;
  baselineWinProb: number;
  deltaFromBaseline: number;
  oppExpectedWr: number;
  banImpactNotes: string[];
  topRecommendations: {
    champ: string;
    reason: string;
    projectedOurDelta: number;
    targetScript: ScriptKey;
    nEvidence: number;
  }[];
}

/**
 * Explainable Script-Conditioned Live Draft Winrate Engine:
 * P(win_opp | draft, burned, gameNum) = Sum_s P(script=s | opp, draft, burned) * P(win_opp | script=s, opp)
 * Every movement in live winrate is decomposed directly into opponent Rift script shifts.
 */
export function evaluateLiveDraft(
  dataset: ScriptBreakDataset,
  opponent: TeamProfile,
  ourSide: "blue" | "red",
  gameNumber: number,
  burnedChamps: Set<string>,
  blueBans: string[],
  redBans: string[],
  bluePicks: string[],
  redPicks: string[]
): LiveImpactResult {
  const oppPicks = ourSide === "blue" ? redPicks : bluePicks;
  const ourBans = ourSide === "blue" ? blueBans : redBans;
  const allDeniedForOpp = new Set<string>([...burnedChamps, ...ourBans, ...(ourSide === "blue" ? bluePicks : redPicks)]);
  const allUnavailable = new Set<string>([...burnedChamps, ...blueBans, ...redBans, ...bluePicks, ...redPicks]);

  const phaseAgg = gameNumber >= 3 && opponent.deep ? opponent.deep : opponent.early;
  const baseScores: Record<ScriptKey, number> = {
    TOPSIDE_SNOWBALL: 0,
    BOT_DRAKE_STACK: 0,
    MID_SKIRMISH_TEMPO: 0,
    SCALE_CONCEDE: 0,
  };

  for (const sc of SCRIPT_ORDER) {
    const teamPct = (phaseAgg.scripts[sc]?.pct ?? 25) / 100;
    const leaguePrior = dataset.corpus.leagueScriptPrior[sc] ?? 0.25;
    baseScores[sc] = 0.72 * teamPct + 0.28 * leaguePrior;
  }

  // Baseline opponent winrate (before current draft bans/picks)
  const calcOppWr = (probs: Record<ScriptKey, number>, penaltyPts: number) => {
    let wr = 0;
    for (const sc of SCRIPT_ORDER) {
      const st = phaseAgg.scripts[sc];
      const leagueWr = dataset.corpus.leagueScriptWr[sc] ?? 0.5;
      const teamScWr =
        st && st.wr !== null && st.n > 0
          ? (st.wr / 100 * st.n + 6 * leagueWr) / (st.n + 6)
          : leagueWr;
      wr += probs[sc] * teamScWr;
    }
    const raw = Math.max(0.2, Math.min(0.82, wr + penaltyPts / 100));
    return raw * 100;
  };

  const baseSum = SCRIPT_ORDER.reduce((a, sc) => a + baseScores[sc], 0) || 1;
  const baseProbs = { ...baseScores };
  for (const sc of SCRIPT_ORDER) baseProbs[sc] /= baseSum;
  const baseOppWr = calcOppWr(baseProbs, 0);

  // Apply live opponent picks & denied script-carriers
  const liveScores = { ...baseProbs };
  let banPenaltyPts = 0;
  const banImpactNotes: string[] = [];

  for (const ch of oppPicks) {
    const meta: ChampionMeta | undefined = dataset.champions[ch];
    if (!meta) continue;
    for (const sc of SCRIPT_ORDER) {
      liveScores[sc] *= 0.65 + (meta.scripts[sc] ?? 0.25) * 1.4;
    }
    const bt = opponent.banTargets.find((b) => b.champ === ch);
    if (bt && bt.deltaWr < -5) {
      banPenaltyPts += Math.min(4.5, Math.abs(bt.deltaWr) * 0.14);
      banImpactNotes.push(`${opponent.name} locked ${ch} (comfort carrier for ${bt.carriesScript.replace(/_/g, " ")})`);
    }
  }

  for (const bt of opponent.banTargets) {
    if (allDeniedForOpp.has(bt.champ)) {
      // Denying a script carrier reduces that script's probability & penalizes opponent WR
      const dropFrac = Math.max(0.08, Math.min(0.45, bt.scriptDropPts / 100));
      liveScores[bt.carriesScript] *= 1 - dropFrac;
      const wrHit = Math.max(-6.5, Math.min(0, bt.deltaWr * 0.22));
      banPenaltyPts += wrHit;
      const why = ourBans.includes(bt.champ)
        ? "banned"
        : burnedChamps.has(bt.champ)
          ? "Fearless-burned"
          : "taken";
      banImpactNotes.push(
        `${bt.champ} ${why} → ${bt.carriesScript.replace(/_/g, " ")} suppressed (${bt.deltaWr.toFixed(1)} pts hist. G2+ WR, n=${bt.deniedG2N})`
      );
    }
  }

  // Deep Fearless G4–5 fatigue factor if opponent historically decays
  if (gameNumber >= 4 && opponent.g45 && opponent.g45.n >= 4) {
    const g45Delta = (opponent.g45.wr - opponent.early.wr) * 0.15;
    banPenaltyPts += Math.max(-5, Math.min(4, g45Delta));
  }

  const liveSum = SCRIPT_ORDER.reduce((a, sc) => a + liveScores[sc], 0) || 1;
  const oppScriptProbs: Record<ScriptKey, number> = {
    TOPSIDE_SNOWBALL: 0,
    BOT_DRAKE_STACK: 0,
    MID_SKIRMISH_TEMPO: 0,
    SCALE_CONCEDE: 0,
  };
  for (const sc of SCRIPT_ORDER) {
    oppScriptProbs[sc] = Math.round((liveScores[sc] / liveSum) * 1000) / 10;
  }

  const normProbs = {
    TOPSIDE_SNOWBALL: oppScriptProbs.TOPSIDE_SNOWBALL / 100,
    BOT_DRAKE_STACK: oppScriptProbs.BOT_DRAKE_STACK / 100,
    MID_SKIRMISH_TEMPO: oppScriptProbs.MID_SKIRMISH_TEMPO / 100,
    SCALE_CONCEDE: oppScriptProbs.SCALE_CONCEDE / 100,
  };
  const oppExpectedWr = Math.round(calcOppWr(normProbs, banPenaltyPts) * 10) / 10;
  const ourWinProb = Math.round((100 - oppExpectedWr) * 10) / 10;
  const baselineWinProb = Math.round((100 - baseOppWr) * 10) / 10;
  const deltaFromBaseline = Math.round((ourWinProb - baselineWinProb) * 10) / 10;

  const topOppScript = SCRIPT_ORDER.reduce((best, sc) =>
    oppScriptProbs[sc] > oppScriptProbs[best] ? sc : best
  );

  // Recommend top legal script-break bans/denials
  const topRecommendations = opponent.banTargets
    .filter((bt) => !allUnavailable.has(bt.champ))
    .slice(0, 4)
    .map((bt) => ({
      champ: bt.champ,
      reason:
        bt.scriptDropPts > 2
          ? `Breaks ${bt.carriesScript.replace(/_/g, " ")} (${bt.scriptWithPct}% → ${bt.scriptDeniedPct}%)`
          : `Denies comfort carrier (${bt.deltaWr.toFixed(1)} pts G2+ WR)`,
      projectedOurDelta: Math.round(Math.max(1.2, Math.abs(bt.deltaWr) * 0.22) * 10) / 10,
      targetScript: bt.carriesScript,
      nEvidence: bt.deniedG2N,
    }));

  return {
    oppScriptProbs,
    topOppScript,
    ourWinProb,
    baselineWinProb,
    deltaFromBaseline,
    oppExpectedWr,
    banImpactNotes: banImpactNotes.slice(0, 4),
    topRecommendations,
  };
}
