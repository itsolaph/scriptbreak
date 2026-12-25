import type { TeamProfile } from "../types";
import { champIconUrl, SCRIPT_META, SCRIPT_ORDER } from "../lib/ddragon";

interface FractureSurfaceProps {
  team: TeamProfile;
  onJumpToBan: (champ: string) => void;
}

export function FractureSurface({ team, onJumpToBan }: FractureSurfaceProps) {
  const early = team.early;
  const deep = team.deep;
  const g45 = team.g45;

  // Coach-readable synthesis of biggest Fearless script shift
  const biggestDrop = deep
    ? SCRIPT_ORDER.reduce((best, sc) => {
        const d = deep.scripts[sc].pct - early.scripts[sc].pct;
        const bestD = deep.scripts[best].pct - early.scripts[best].pct;
        return d < bestD ? sc : best;
      })
    : null;
  const biggestRise = deep
    ? SCRIPT_ORDER.reduce((best, sc) => {
        const d = deep.scripts[sc].pct - early.scripts[sc].pct;
        const bestD = deep.scripts[best].pct - early.scripts[best].pct;
        return d > bestD ? sc : best;
      })
    : null;

  return (
    <section id="fracture" className="band band-bone">
      <div className="container">
        <div className="section-head">
          <div>
            <span className="section-num">01 / THE FRACTURE</span>
            <h2 className="section-title">
              {team.name.toUpperCase()} — FEARLESS EXECUTION DECAY
            </h2>
          </div>
          <div className="section-meta-right">
            <span>{team.league}</span>
            <span>{team.seriesCount} SERIES · {team.gamesCount} GAMES · {team.bo5Count} BO5s</span>
          </div>
        </div>

        {/* Architectural KPI Strip (0px radius, 1px hairline vertical dividers) */}
        <div className="kpi-strip">
          <div className="kpi-box">
            <span className="kpi-label">SCRIPT SHIFT INDEX (TVD)</span>
            <span className="kpi-big">{team.fractureL1.toFixed(1)}%</span>
            <span className="kpi-sub">Total variation G1–2 → G3+</span>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">EARLY SERIES (G1–2)</span>
            <span className="kpi-big">{early.wr.toFixed(1)}%</span>
            <span className="kpi-sub">
              n={early.n} · 90% CI [{early.ci[0]}–{early.ci[1]}%] · Fwd {early.fwd ?? "—"}%
            </span>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">DEEP FEARLESS (G3+)</span>
            <span className={`kpi-big ${team.wrDecayPts < -5 ? "txt-loss" : ""}`}>
              {deep ? `${deep.wr.toFixed(1)}%` : "—"}
            </span>
            <span className="kpi-sub">
              {deep
                ? `n=${deep.n} · ΔWR ${team.wrDecayPts > 0 ? "+" : ""}${team.wrDecayPts} pts · Fwd ${deep.fwd ?? "—"}%`
                : "Insufficient G3+ sample"}
            </span>
          </div>
          <div className="kpi-box">
            <span className="kpi-label">GAMES 4–5 (SILVER SCRAPES)</span>
            <span className={`kpi-big ${g45 && g45.wr < 45 ? "txt-loss" : ""}`}>
              {g45 ? `${g45.wr.toFixed(1)}%` : "—"}
            </span>
            <span className="kpi-sub">
              {g45
                ? `n=${g45.n} · Fwd ${g45.fwd ?? "—"}% · Draft Clock ${deep?.draftMedDt ?? early.draftMedDt ?? "—"}s`
                : "No Bo5 G4–5 games in corpus"}
            </span>
          </div>
        </div>

        {/* 2-Column SYNAPSE Ruled Grid */}
        <div className="synapse-two-col">
          {/* Left Column: Early vs Deep Fearless Script Distribution */}
          <div className="col-pane col-left">
            <div className="pane-header">
              <h3>RIFT SCRIPT SHIFT (G1–2 VS G3+ FEARLESS)</h3>
              <span className="mono-note">
                Scuttler Top% {early.scuttleTopPct}% → {deep ? `${deep.scuttleTopPct}%` : "—"}
              </span>
            </div>
            <p className="pane-lead">
              {deep && biggestDrop && biggestRise ? (
                <>
                  <strong>Coach Takeaway:</strong> After Game 2, {team.name} drops{" "}
                  <strong>{SCRIPT_META[biggestDrop].label}</strong> (
                  {early.scripts[biggestDrop].pct}% → {deep.scripts[biggestDrop].pct}%) and
                  shifts into <strong>{SCRIPT_META[biggestRise].label}</strong> (
                  {early.scripts[biggestRise].pct}% → {deep.scripts[biggestRise].pct}%, G3+ WR{" "}
                  {deep.scripts[biggestRise].wr ?? "—"}%).
                </>
              ) : (
                <>
                  Every finished game is classified strictly from observable GRID Rift telemetry
                  (first Scuttler side, Voidgrubs vs Drakes, lane plates, Forward%).
                </>
              )}
            </p>

            <div className="script-table">
              {SCRIPT_ORDER.map((sc) => {
                const m = SCRIPT_META[sc];
                const eStat = early.scripts[sc];
                const dStat = deep?.scripts[sc];
                const deltaPct = dStat ? Math.round((dStat.pct - eStat.pct) * 10) / 10 : 0;
                return (
                  <div className="script-row" key={sc}>
                    <div className="script-row-top">
                      <span className="script-name">
                        <i className="sq-swatch" style={{ background: m.color }} />
                        {m.label}
                      </span>
                      <span className="script-delta mono-num">
                        {eStat.pct.toFixed(1)}% → {dStat ? `${dStat.pct.toFixed(1)}%` : "—"}
                        {dStat && (
                          <em className={deltaPct < -8 ? "txt-loss" : deltaPct > 8 ? "txt-cyan" : ""}>
                            {" "}({deltaPct > 0 ? "+" : ""}{deltaPct} pts)
                          </em>
                        )}
                      </span>
                    </div>
                    <div className="dual-bar">
                      <div className="bar-track">
                        <span className="bar-tag">G1–2</span>
                        <div className="bar-bg">
                          <div
                            className="bar-fill"
                            style={{ width: `${Math.min(100, eStat.pct)}%`, background: "#000000" }}
                          />
                        </div>
                        <span className="bar-stat mono-num">
                          WR {eStat.wr !== null ? `${eStat.wr}%` : "—"} (n={eStat.n})
                        </span>
                      </div>
                      {dStat && (
                        <div className="bar-track">
                          <span className="bar-tag">G3+</span>
                          <div className="bar-bg">
                            <div
                              className="bar-fill"
                              style={{ width: `${Math.min(100, dStat.pct)}%`, background: m.color }}
                            />
                          </div>
                          <span className="bar-stat mono-num">
                            WR {dStat.wr !== null ? `${dStat.wr}%` : "—"} (n={dStat.n})
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Repeated Pick/Ban & TellClock Hesitation Strip */}
            <div className="sub-ruled-grid">
              <div className="sub-cell">
                <span className="kpi-label">TOP REPEATED BANS BY {team.name.toUpperCase()}</span>
                <div className="inline-list">
                  {team.topBansBy.slice(0, 5).map((b) => (
                    <span className="mono-item" key={b.champ}>
                      {b.champ} ({b.n})
                    </span>
                  ))}
                </div>
              </div>
              <div className="sub-cell">
                <span className="kpi-label">TELLCLOCK SLOW PIVOTS (&ge;25s DRAFT CLOCK)</span>
                <div className="inline-list">
                  {team.slowPivots.length > 0 ? (
                    team.slowPivots.slice(0, 5).map((p) => (
                      <span className="mono-item warn-item" key={p.champ}>
                        {p.champ} ({p.n}×)
                      </span>
                    ))
                  ) : (
                    <span className="mono-item">Fast lock-ins (med {early.draftMedDt ?? "—"}s)</span>
                  )}
                </div>
              </div>
            </div>

            <div className="halftime-strip">
              <span className="kpi-label">HALFTIME POST-LOSS ADAPTATION ({team.halftime.postLossGames} GAMES)</span>
              <span className="mono-num">
                Script Flip Rate: <strong>{team.halftime.scriptFlipPct ?? "—"}%</strong> · Legal Ban Repeat Rate:{" "}
                <strong>{team.halftime.banRepeatPct ?? "—"}%</strong> · Lead Throw Rate:{" "}
                <strong>{team.overall.leadThrowPct}%</strong> · Avg Baron Play:{" "}
                <strong>{team.overall.bppAvgGold >= 0 ? "+" : ""}{team.overall.bppAvgGold}g</strong>
              </span>
            </div>
          </div>

          {/* Right Column: Script-Carrier Ban Targets ("How to Win") */}
          <div className="col-pane col-right">
            <div className="pane-header">
              <h3>HOW TO WIN: SCRIPT-CARRIER BAN TARGETS</h3>
              <span className="mono-note">EB-Shrunk G2+ Hard Fearless ΔWR</span>
            </div>
            <p className="pane-lead">
              Ranked by how much denying each champion (via ban or earlier Fearless burn)
              suppresses {team.name}&apos;s target Rift script and lowers their Game 2+ winrate.
              Click any target to test it live in Surface 03.
            </p>

            <div className="table-wrap">
              <table className="dossier-table">
                <thead>
                  <tr>
                    <th>CHAMPION</th>
                    <th>CARRIES SCRIPT</th>
                    <th className="num">PICKS / DENIED</th>
                    <th className="num">G2+ ΔWR</th>
                    <th className="num">ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {team.banTargets.slice(0, 8).map((bt) => {
                    const sm = SCRIPT_META[bt.carriesScript];
                    return (
                      <tr key={bt.champ}>
                        <td>
                          <div className="champ-cell">
                            <img
                              src={champIconUrl(bt.champ)}
                              alt={bt.champ}
                              width={32}
                              height={32}
                              loading="eager"
                            />
                            <div>
                              <strong>{bt.champ}</strong>
                              <span className="cell-sub">Raw WR {bt.rawWr}%</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="script-tag" style={{ borderLeftColor: sm.color }}>
                            {sm.short}
                          </span>
                          <span className="cell-sub mono-num">
                            {bt.scriptWithPct}% → {bt.scriptDeniedPct}%
                          </span>
                        </td>
                        <td className="num mono-num">
                          {bt.picks} / {bt.deniedG2N}
                        </td>
                        <td className={`num mono-num ${bt.deltaWr < -10 ? "txt-loss strong" : ""}`}>
                          {bt.deltaWr > 0 ? "+" : ""}{bt.deltaWr.toFixed(1)} pts
                        </td>
                        <td className="num">
                          <button
                            type="button"
                            className="btn-sharp-sm"
                            onClick={() => onJumpToBan(bt.champ)}
                          >
                            BAN LIVE →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
