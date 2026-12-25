import { useEffect, useMemo, useState } from "react";
import type { ScriptBreakDataset } from "./types";
import { FractureSurface } from "./components/FractureSurface";
import { ProofSurface } from "./components/ProofSurface";
import { InterventionSurface } from "./components/InterventionSurface";

export default function App() {
  const [dataset, setDataset] = useState<ScriptBreakDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<string>("47351");
  const [pendingBanChamp, setPendingBanChamp] = useState<string | null>(null);

  useEffect(() => {
    fetch("./data/scriptbreak_data.json")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((d: ScriptBreakDataset) => {
        setDataset(d);
        const hasC9 = d.teams.some((t) => t.teamId === "47351");
        if (!hasC9 && d.teams.length > 0) {
          setSelectedTeamId(d.teams[0].teamId);
        }
      })
      .catch((err) => setError(String(err)));
  }, []);

  const selectedTeam = useMemo(() => {
    if (!dataset) return null;
    return (
      dataset.teams.find((t) => t.teamId === selectedTeamId) || dataset.teams[0]
    );
  }, [dataset, selectedTeamId]);

  const quickTeams = useMemo(() => {
    if (!dataset) return [];
    return dataset.teams.slice(0, 7);
  }, [dataset]);

  const handleJumpToBan = (champ: string) => {
    setPendingBanChamp(champ);
    document.getElementById("intervention")?.scrollIntoView({ behavior: "smooth" });
  };

  if (error) {
    return (
      <div className="state-screen">
        <h1>Failed to load GRID telemetry bundle</h1>
        <p>{error}</p>
      </div>
    );
  }

  if (!dataset || !selectedTeam) {
    return (
      <div className="state-screen">
        <p className="mono-tag">LOADING 744 GRID LOL SERIES...</p>
      </div>
    );
  }

  return (
    <div className="app-shell">
      {/* SYNAPSE STITCHER Masthead: Stacked Brand Left + Ruled Stacked Nav Right */}
      <header className="masthead">
        <div className="container masthead-inner">
          <div className="brand-lockup">
            <a href="#top" className="brand-mark">
              <span>SCRIPT</span>
              <span>BREAK</span>
            </a>
            <span className="brand-sub">
              FEARLESS DRAFT-TO-RIFT SCOUTING DOSSIER · GRID LOL 2025–2026
            </span>
          </div>
          <nav className="ruled-nav" aria-label="Primary sections">
            <a href="#fracture">01 / THE FRACTURE</a>
            <a href="#proof">02 / THE PROOF</a>
            <a href="#intervention">03 / THE INTERVENTION</a>
            <a href="#methodology">04 / METHODOLOGY</a>
          </nav>
        </div>
      </header>

      {/* SYNAPSE STITCHER 50/50 Split Hero: Pure Black Typographic Slab + Editorial Halftone Rift Art */}
      <section id="top" className="hero-band">
        <div className="container">
          <div className="hero-split">
            <div className="hero-slab">
              <h1 className="hero-headline">
                Ban the Game Plan, Not the Champion.
              </h1>
              <p className="hero-copy">
                Hard Fearless burns champions across Games 1–5. ScriptBreak couples
                every opponent&apos;s pick/ban sequence directly to their real Summoner&apos;s
                Rift execution — exposing which macro script fractures in Game 3–5 and
                which exact ban breaks it live.
              </p>

              <div className="team-select-wrap">
                <label htmlFor="team-select" className="kpi-label-inv">
                  ACTIVE SCOUTING DOSSIER ({dataset.corpus.teamsProfiled} PRO TEAMS)
                </label>
                <div className="team-select-row">
                  <select
                    id="team-select"
                    className="hero-select"
                    value={selectedTeam.teamId}
                    onChange={(e) => setSelectedTeamId(e.target.value)}
                  >
                    {dataset.teams.map((t) => (
                      <option key={t.teamId} value={t.teamId}>
                        {t.name} ({t.league} · {t.gamesCount}G · {t.bo5Count} Bo5)
                      </option>
                    ))}
                  </select>
                  <a href="#intervention" className="btn-cyan">
                    ENTER LIVE DRAFT →
                  </a>
                </div>
                <div className="quick-team-strip">
                  {quickTeams.map((t) => (
                    <button
                      key={t.teamId}
                      type="button"
                      className={`quick-team-btn ${
                        t.teamId === selectedTeam.teamId ? "active" : ""
                      }`}
                      onClick={() => setSelectedTeamId(t.teamId)}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="hero-art-pane">
              <img
                src="./hero-rift.jpg"
                alt="Architectural top-down tactical Summoner's Rift diagram with cyan topside halftone and vermilion fracture line"
                className="hero-art-img"
                loading="eager"
              />
              <div className="hero-art-caption">
                <span>{dataset.corpus.seriesCount} SERIES</span>
                <span>{dataset.corpus.gamesCount.toLocaleString()} GAMES</span>
                <span>{dataset.corpus.multiGameSeries} MULTI-GAME</span>
                <span>{dataset.corpus.bo5Series} BO5 DEEP SERIES</span>
              </div>
            </div>
          </div>

          {/* SYNAPSE Bottom Rule Caption Strip */}
          <div className="hero-subbar">
            <p>
              <strong>{selectedTeam.name}</strong> headline fracture: Early G1–2 WR{" "}
              <strong>{selectedTeam.early.wr}%</strong> → Deep G3+ WR{" "}
              <strong>{selectedTeam.deep ? `${selectedTeam.deep.wr}%` : "—"}</strong>{" "}
              (L1 shift <strong>{selectedTeam.fractureL1}%</strong>).
              {selectedTeam.banTargets[0] && (
                <>
                  {" "}Top G2+ denial: <strong>{selectedTeam.banTargets[0].champ}</strong> (
                  {selectedTeam.banTargets[0].deltaWr} pts WR, n={selectedTeam.banTargets[0].deniedG2N}).
                </>
              )}
            </p>
            <a href="#fracture" className="btn-black-solid">
              VIEW SCOUTING REPORT
            </a>
          </div>
        </div>
      </section>

      <main>
        <FractureSurface team={selectedTeam} onJumpToBan={handleJumpToBan} />
        <ProofSurface team={selectedTeam} />
        <InterventionSurface
          dataset={dataset}
          opponent={selectedTeam}
          pendingBanChamp={pendingBanChamp}
          onConsumePendingBan={() => setPendingBanChamp(null)}
        />
      </main>

      {/* Surface 04: Methodology & Required Data Attribution */}
      <footer id="methodology" className="band band-black">
        <div className="container">
          <div className="footer-grid">
            <div>
              <span className="section-num-inv">04 / METHODOLOGY &amp; VALIDATION</span>
              <h3 className="footer-title">AUDITABLE TELEMETRY, ZERO BLACK BOXES</h3>
              <p className="footer-copy">
                Built from official GRID League of Legends event feeds ({dataset.corpus.seriesCount}{" "}
                series, {dataset.corpus.gamesCount.toLocaleString()} finished games across LCK, LEC,
                LTA &amp; LCS, Jan 2025 – Oct 2026). Every team-game is mapped to one of four
                observable Rift scripts using verified event counts: first Scuttler side,
                Voidgrubs, early Dragons, per-lane Turret Plates, Forward%, and pre-16m{" "}
                <code>{"{x,y}"}</code> kill zones.
              </p>
            </div>
            <div className="footer-specs">
              <div className="spec-row">
                <span>SHRINKAGE &amp; UNCERTAINTY</span>
                <span>Empirical Bayes (k=5..6) + 90% Wilson CI</span>
              </div>
              <div className="spec-row">
                <span>CHRONOLOGICAL HOLDOUT</span>
                <span>
                  Train {dataset.validation.trainYear} → Test {dataset.validation.testYear} (n=
                  {dataset.validation.testTeamGames} team-games, Acc {dataset.validation.modelScriptAcc}%)
                </span>
              </div>
              <div className="spec-row">
                <span>JETBRAINS WORKFLOW</span>
                <span>PyCharm / WebStorm + Junie AI Agent + Run Configs</span>
              </div>
              <div className="spec-row">
                <span>DATA ATTRIBUTION</span>
                <span>
                  Match data provided by{" "}
                  <a href="https://grid.gg" target="_blank" rel="noreferrer">
                    GRID
                  </a>
                  . Not endorsed by Riot Games.
                </span>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
