import { useEffect, useState } from "react";
import type { ScriptKey, TeamProfile } from "../types";
import { SCRIPT_META, SCRIPT_ORDER } from "../lib/ddragon";
import { getTeamFromGame, RiftMap } from "./RiftMap";

interface ProofSurfaceProps {
  team: TeamProfile;
}

export function ProofSurface({ team }: ProofSurfaceProps) {
  const [seriesIdx, setSeriesIdx] = useState(0);
  const [gameAIdx, setGameAIdx] = useState(0);
  const [gameBIdx, setGameBIdx] = useState(1);
  const [blindMode, setBlindMode] = useState(false);
  const [coachGuess, setCoachGuess] = useState<ScriptKey | null>(null);
  const [revealed, setRevealed] = useState(false);

  const series = team.proofSeries[seriesIdx] || team.proofSeries[0];

  useEffect(() => {
    setSeriesIdx(0);
    setBlindMode(false);
    setCoachGuess(null);
    setRevealed(false);
  }, [team.teamId]);

  useEffect(() => {
    if (!series) return;
    // Prefer a contrasting pair (script shift between G1 and a deep game) if available
    const g0Team = getTeamFromGame(series.games[0], team.teamId);
    let bestB = Math.max(0, series.games.length - 1);
    for (let i = series.games.length - 1; i >= 1; i--) {
      if (getTeamFromGame(series.games[i], team.teamId).script !== g0Team.script) {
        bestB = i;
        break;
      }
    }
    setGameAIdx(0);
    setGameBIdx(bestB);
    setCoachGuess(null);
    setRevealed(false);
  }, [series, team.teamId]);

  if (!series || series.games.length === 0) {
    return null;
  }

  const gameA = series.games[gameAIdx] || series.games[0];
  const gameB = series.games[gameBIdx] || series.games[series.games.length - 1];
  const teamA = getTeamFromGame(gameA, team.teamId);
  const teamB = getTeamFromGame(gameB, team.teamId);

  return (
    <section id="proof" className="band band-white">
      <div className="container">
        <div className="section-head">
          <div>
            <span className="section-num">02 / THE PROOF</span>
            <h2 className="section-title">
              SYNCHRONIZED RIFT REPLAY &amp; BLIND HALFTIME CHECK
            </h2>
          </div>
          <div className="proof-controls">
            <select
              aria-label="Select historical GRID series"
              className="sharp-select"
              value={seriesIdx}
              onChange={(e) => setSeriesIdx(Number(e.target.value))}
            >
              {team.proofSeries.map((s, idx) => (
                <option key={s.seriesId} value={idx}>
                  {s.date} · {s.teamsLabel} ({s.numGames}G · {s.event})
                </option>
              ))}
            </select>
            <button
              type="button"
              className={`btn-sharp ${blindMode ? "btn-active" : ""}`}
              onClick={() => {
                setBlindMode((v) => !v);
                setCoachGuess(null);
                setRevealed(false);
              }}
            >
              {blindMode ? "EXIT BLIND REPLAY" : "BLIND HALFTIME REPLAY"}
            </button>
          </div>
        </div>

        <div className="game-selector-bar">
          <div className="game-pair-ctrl">
            <span className="mono-label">GAME A:</span>
            {series.games.map((g, idx) => (
              <button
                key={`a-${g.gameNumber}`}
                type="button"
                className={`game-btn ${gameAIdx === idx ? "active" : ""}`}
                onClick={() => setGameAIdx(idx)}
              >
                G{g.gameNumber}
              </button>
            ))}
          </div>
          <div className="game-pair-ctrl">
            <span className="mono-label">GAME B:</span>
            {series.games.map((g, idx) => (
              <button
                key={`b-${g.gameNumber}`}
                type="button"
                className={`game-btn ${gameBIdx === idx ? "active" : ""}`}
                onClick={() => {
                  setGameBIdx(idx);
                  setCoachGuess(null);
                  setRevealed(false);
                }}
              >
                G{g.gameNumber}
              </button>
            ))}
          </div>
        </div>

        {/* Explicit Coach Comparison Takeaway Strip */}
        {!blindMode && (
          <div className="proof-takeaway">
            <strong>
              G{gameB.gameNumber} VS G{gameA.gameNumber} DELTA:
            </strong>{" "}
            Script{" "}
            <span className="mono-num">
              {SCRIPT_META[teamA.script].short} → {SCRIPT_META[teamB.script].short}
            </span>
            {" · "}Forward%{" "}
            <span className="mono-num">
              {teamA.fwd ?? "—"}% → {teamB.fwd ?? "—"}%
            </span>
            {" · "}Voidgrubs{" "}
            <span className="mono-num">
              {teamA.grubs} → {teamB.grubs}
            </span>
            {" · "}Dragons{" "}
            <span className="mono-num">
              {teamA.drakes} → {teamB.drakes}
            </span>
            {" · "}Burned Pool{" "}
            <span className="mono-num">{gameB.burnedBefore.length} champs</span>
          </div>
        )}

        <div className="proof-two-col">
          <RiftMap game={gameA} focusTeamId={team.teamId} label="EARLY REFERENCE" />

          {blindMode && !revealed ? (
            <div className="blind-box">
              <span className="mono-tag">HALFTIME INTERMISSION · BEFORE GAME {gameB.gameNumber}</span>
              <h3>PREDICT {team.name.toUpperCase()}&apos;S GAME {gameB.gameNumber} SCRIPT</h3>
              <p>
                In Game {gameA.gameNumber}, {team.name} ran{" "}
                <strong>{SCRIPT_META[teamA.script].label}</strong> ({teamA.won ? "WON" : "LOST"},
                Forward% {teamA.fwd ?? "—"}%). Before Game {gameB.gameNumber},{" "}
                <strong>{gameB.burnedBefore.length} champions</strong> are permanently burned by
                Hard Fearless rules.
              </p>
              <div className="blind-evidence">
                <div>
                  <span className="kpi-label">FORCED BURNED POOL ({gameB.burnedBefore.length})</span>
                  <p className="mono-small">{gameB.burnedBefore.slice(0, 18).join(", ")}</p>
                </div>
                <div>
                  <span className="kpi-label">HISTORICAL POST-LOSS FLIP RATE</span>
                  <p className="mono-small">
                    {team.name} flips Rift script after a loss{" "}
                    <strong>{team.halftime.scriptFlipPct ?? "—"}%</strong> of the time.
                  </p>
                </div>
              </div>

              <div className="blind-choices">
                {SCRIPT_ORDER.map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    className={`blind-choice-btn ${coachGuess === sc ? "selected" : ""}`}
                    onClick={() => setCoachGuess(sc)}
                  >
                    <strong>{SCRIPT_META[sc].label}</strong>
                    <span>{SCRIPT_META[sc].desc}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="btn-cyan"
                disabled={!coachGuess}
                onClick={() => setRevealed(true)}
              >
                REVEAL ACTUAL GRID GAME {gameB.gameNumber} →
              </button>
            </div>
          ) : (
            <div>
              {blindMode && revealed && coachGuess && (
                <div className={`reveal-banner ${coachGuess === teamB.script ? "hit" : "miss"}`}>
                  {coachGuess === teamB.script
                    ? `EXACT CALL — ${team.name} actually executed ${SCRIPT_META[teamB.script].label} in Game ${gameB.gameNumber}.`
                    : `ACTUAL SHIFT — You called ${SCRIPT_META[coachGuess].short}; GRID telemetry recorded ${SCRIPT_META[teamB.script].label} (Forward% ${teamB.fwd ?? "—"}%).`}
                </div>
              )}
              <RiftMap game={gameB} focusTeamId={team.teamId} label="DEEP FEARLESS PROOF" />
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
