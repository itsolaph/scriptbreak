import { useEffect, useMemo, useState } from "react";
import type { ScriptBreakDataset, TeamProfile } from "../types";
import { champIconUrl, SCRIPT_META, SCRIPT_ORDER } from "../lib/ddragon";
import { evaluateLiveDraft, PRO_DRAFT_ORDER } from "../lib/draftEngine";

interface InterventionSurfaceProps {
  dataset: ScriptBreakDataset;
  opponent: TeamProfile;
  pendingBanChamp: string | null;
  onConsumePendingBan: () => void;
}

export function InterventionSurface({
  dataset,
  opponent,
  pendingBanChamp,
  onConsumePendingBan,
}: InterventionSurfaceProps) {
  const [gameNumber, setGameNumber] = useState(3);
  const [ourSide, setOurSide] = useState<"blue" | "red">("blue");
  const [burned, setBurned] = useState<string[]>([]);
  const [blueBans, setBlueBans] = useState<string[]>([]);
  const [redBans, setRedBans] = useState<string[]>([]);
  const [bluePicks, setBluePicks] = useState<string[]>([]);
  const [redPicks, setRedPicks] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  // Seed realistic Fearless burned pool from opponent's actual Bo5 series when switching opponent
  useEffect(() => {
    const s = opponent.proofSeries[0];
    const g3 = s?.games.find((g) => g.gameNumber === 3) || s?.games[s.games.length - 1];
    setBurned(g3 ? g3.burnedBefore.slice(0, 20) : []);
    setGameNumber(g3 && g3.gameNumber >= 2 ? g3.gameNumber : 3);
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
  }, [opponent.teamId]);

  const currentStepIdx =
    blueBans.length + redBans.length + bluePicks.length + redPicks.length;
  const currentStep = PRO_DRAFT_ORDER[currentStepIdx] || null;

  const burnedSet = useMemo(() => new Set(burned), [burned]);
  const unavailableSet = useMemo(
    () => new Set([...burned, ...blueBans, ...redBans, ...bluePicks, ...redPicks]),
    [burned, blueBans, redBans, bluePicks, redPicks]
  );

  const applyChamp = (champ: string) => {
    if (!currentStep || unavailableSet.has(champ)) return;
    if (currentStep.side === "blue" && currentStep.action === "ban") {
      setBlueBans((prev) => [...prev, champ]);
    } else if (currentStep.side === "red" && currentStep.action === "ban") {
      setRedBans((prev) => [...prev, champ]);
    } else if (currentStep.side === "blue" && currentStep.action === "pick") {
      setBluePicks((prev) => [...prev, champ]);
    } else {
      setRedPicks((prev) => [...prev, champ]);
    }
  };

  // Support 1-click "BAN LIVE" jump from Surface 01
  useEffect(() => {
    if (!pendingBanChamp) return;
    if (!unavailableSet.has(pendingBanChamp)) {
      if (ourSide === "blue" && blueBans.length < 5) {
        setBlueBans((prev) => [...prev, pendingBanChamp]);
      } else if (ourSide === "red" && redBans.length < 5) {
        setRedBans((prev) => [...prev, pendingBanChamp]);
      }
    }
    onConsumePendingBan();
  }, [pendingBanChamp]);

  const impact = useMemo(
    () =>
      evaluateLiveDraft(
        dataset,
        opponent,
        ourSide,
        gameNumber,
        burnedSet,
        blueBans,
        redBans,
        bluePicks,
        redPicks
      ),
    [dataset, opponent, ourSide, gameNumber, burnedSet, blueBans, redBans, bluePicks, redPicks]
  );

  const allChamps = useMemo(
    () =>
      Object.entries(dataset.champions)
        .sort((a, b) => b[1].n - a[1].n)
        .map(([name]) => name),
    [dataset.champions]
  );

  const filteredChamps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? allChamps.filter((c) => c.toLowerCase().includes(q))
      : allChamps;
    return list.slice(0, 48);
  }, [allChamps, query]);

  const advanceFearlessGame = () => {
    const nextG = Math.min(5, gameNumber + 1);
    setBurned((prev) => Array.from(new Set([...prev, ...bluePicks, ...redPicks])));
    setGameNumber(nextG);
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
  };

  const resetDraft = () => {
    setBlueBans([]);
    setRedBans([]);
    setBluePicks([]);
    setRedPicks([]);
  };

  const topMeta = SCRIPT_META[impact.topOppScript];

  return (
    <section id="intervention" className="band band-bone">
      <div className="container">
        <div className="section-head">
          <div>
            <span className="section-num">03 / THE INTERVENTION</span>
            <h2 className="section-title">
              LIVE FEARLESS COUNTER-SCRIPT DESK VS {opponent.name.toUpperCase()}
            </h2>
          </div>
          <div className="proof-controls">
            <div className="game-pair-ctrl">
              {[1, 2, 3, 4, 5].map((gn) => (
                <button
                  key={gn}
                  type="button"
                  className={`game-btn ${gameNumber === gn ? "active" : ""}`}
                  onClick={() => setGameNumber(gn)}
                >
                  G{gn}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn-sharp"
              onClick={() => setOurSide((s) => (s === "blue" ? "red" : "blue"))}
            >
              OUR SIDE: {ourSide.toUpperCase()}
            </button>
            <button type="button" className="btn-sharp" onClick={resetDraft}>
              RESET GAME
            </button>
            <button
              type="button"
              className="btn-cyan"
              onClick={advanceFearlessGame}
              disabled={gameNumber >= 5}
            >
              BURN PICKS → G{Math.min(5, gameNumber + 1)}
            </button>
          </div>
        </div>

        {/* Live Winrate Impact + Script Decomposition Slab */}
        <div className="impact-slab">
          <div className="impact-wr">
            <span className="kpi-label-inv">LIVE SCRIPT-CONDITIONED WIN PROBABILITY</span>
            <div className="wr-big-row">
              <span className="wr-big">{impact.ourWinProb.toFixed(1)}%</span>
              <span
                className={`wr-delta ${
                  impact.deltaFromBaseline > 0
                    ? "delta-pos"
                    : impact.deltaFromBaseline < 0
                      ? "delta-neg"
                      : ""
                }`}
              >
                {impact.deltaFromBaseline > 0 ? "+" : ""}
                {impact.deltaFromBaseline.toFixed(1)} pts vs G{gameNumber} prior
              </span>
            </div>
            <p className="impact-formula">
              P(win) = 1 − Σ P(script | draft, {burned.length} burned) × P(win_opp | script,{" "}
              {opponent.name})
            </p>
          </div>

          <div className="impact-scripts">
            <span className="kpi-label-inv">
              PREDICTED {opponent.name.toUpperCase()} RIFT SCRIPT (LIVE)
            </span>
            <div className="live-script-bars">
              {SCRIPT_ORDER.map((sc) => {
                const m = SCRIPT_META[sc];
                const pct = impact.oppScriptProbs[sc];
                return (
                  <div className="live-sc-row" key={sc}>
                    <span className="live-sc-name">{m.short}</span>
                    <div className="live-sc-track">
                      <div
                        className="live-sc-fill"
                        style={{ width: `${pct}%`, background: m.color }}
                      />
                    </div>
                    <span className="live-sc-pct mono-num">{pct.toFixed(1)}%</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="impact-call">
            <span className="kpi-label-inv">IN-GAME COUNTER-SCRIPT CALL (0:00–14:00)</span>
            <p className="call-headline" style={{ color: topMeta.color }}>
              COUNTERING: {topMeta.label.toUpperCase()}
            </p>
            <p className="call-body">{topMeta.counterCall}</p>
          </div>
        </div>

        {/* Live Draft Board + Champion Picker + Recommendations */}
        <div className="draft-desk-grid">
          {/* Blue / Red Board */}
          <div className="draft-board-col">
            <div className="step-banner">
              {currentStep ? (
                <>
                  <strong>STEP {currentStep.step}/20:</strong>{" "}
                  {currentStep.side.toUpperCase()} {currentStep.action.toUpperCase()} (
                  {currentStep.label}) —{" "}
                  {currentStep.side === ourSide ? "CLOUD9 / OUR TURN" : opponent.name.toUpperCase()}
                </>
              ) : (
                <strong>DRAFT COMPLETE (20/20) — READY FOR RIFT EXECUTION</strong>
              )}
            </div>

            <div className="sides-split">
              <SideColumn
                title={`BLUE SIDE ${ourSide === "blue" ? "(US)" : `(${opponent.name})`}`}
                bans={blueBans}
                picks={bluePicks}
                accent="#009EE0"
              />
              <SideColumn
                title={`RED SIDE ${ourSide === "red" ? "(US)" : `(${opponent.name})`}`}
                bans={redBans}
                picks={redPicks}
                accent="#D9381E"
              />
            </div>

            {impact.banImpactNotes.length > 0 && (
              <div className="impact-log">
                <span className="kpi-label">LIVE TELEMETRY ATTRIBUTIONS</span>
                <ul>
                  {impact.banImpactNotes.map((note, idx) => (
                    <li key={idx}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* Right Column: Script-Break Recommendations + Legal Champion Grid */}
          <div className="picker-col">
            <div className="rec-box">
              <span className="kpi-label">
                {!currentStep
                  ? "DRAFT COMPLETE"
                  : currentStep.side === ourSide
                    ? `OUR TURN (${currentStep.label}) — TOP LEGAL SCRIPT-BREAK DENIALS (1-CLICK)`
                    : `OPPONENT TURN (${currentStep.label}) — CLICK BELOW OR IN GRID TO LOG ${opponent.name.toUpperCase()}'S ACTION`}
              </span>
              <div className="rec-list">
                {impact.topRecommendations.map((rec) => (
                  <button
                    key={rec.champ}
                    type="button"
                    className="rec-row"
                    onClick={() => applyChamp(rec.champ)}
                    disabled={!currentStep}
                  >
                    <img
                      src={champIconUrl(rec.champ)}
                      alt={rec.champ}
                      width={30}
                      height={30}
                    />
                    <div className="rec-text">
                      <strong>{rec.champ}</strong>
                      <span>{rec.reason} (n={rec.nEvidence})</span>
                    </div>
                    <span className="rec-lift mono-num">+{rec.projectedOurDelta}%</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="champ-search-row">
              <input
                type="search"
                className="sharp-input"
                placeholder={`Filter 155 champions (${burned.length} Fearless-burned)...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <div className="champ-grid">
              {filteredChamps.map((ch) => {
                const isBurned = burnedSet.has(ch);
                const isTaken = unavailableSet.has(ch) && !isBurned;
                return (
                  <button
                    key={ch}
                    type="button"
                    className={`champ-tile ${isBurned ? "is-burned" : isTaken ? "is-taken" : ""}`}
                    disabled={isBurned || isTaken || !currentStep}
                    onClick={() => applyChamp(ch)}
                    title={isBurned ? `${ch} — Burned by Hard Fearless` : ch}
                  >
                    <img src={champIconUrl(ch)} alt={ch} width={34} height={34} loading="eager" />
                    <span>{ch}</span>
                    {isBurned && <em className="burn-flag">LOCK</em>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function SideColumn({
  title,
  bans,
  picks,
  accent,
}: {
  title: string;
  bans: string[];
  picks: string[];
  accent: string;
}) {
  return (
    <div className="side-col" style={{ borderTopColor: accent }}>
      <div className="side-col-title">{title}</div>
      <div className="ban-slots">
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="ban-slot" key={`b-${i}`}>
            {bans[i] ? (
              <img src={champIconUrl(bans[i])} alt={bans[i]} title={`Ban: ${bans[i]}`} />
            ) : (
              <span>B{i + 1}</span>
            )}
          </div>
        ))}
      </div>
      <div className="pick-slots">
        {[0, 1, 2, 3, 4].map((i) => (
          <div className="pick-slot" key={`p-${i}`}>
            <span className="slot-idx">P{i + 1}</span>
            {picks[i] ? (
              <>
                <img src={champIconUrl(picks[i])} alt={picks[i]} width={28} height={28} />
                <strong>{picks[i]}</strong>
              </>
            ) : (
              <span className="slot-empty">Open slot</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
