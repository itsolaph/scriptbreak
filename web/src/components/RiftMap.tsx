import type { ProofGame, ProofTeamGame } from "../types";
import { champIconUrl, SCRIPT_META } from "../lib/ddragon";

interface RiftMapProps {
  game: ProofGame;
  focusTeamId: string;
  label: string;
}

const MAP_MAX = 14870;

function toPct(val: number, invertY = false): number {
  const clamped = Math.max(0, Math.min(MAP_MAX, val));
  const pct = (clamped / MAP_MAX) * 100;
  return invertY ? 100 - pct : pct;
}

export function RiftMap({ game, focusTeamId, label }: RiftMapProps) {
  const focus =
    game.teams.find((t) => t.teamId === focusTeamId) || game.teams[0];
  const opp = game.teams.find((t) => t.teamId !== focus.teamId) || game.teams[1];
  const meta = SCRIPT_META[focus.script];

  const earlyKills = game.kills.filter((k) => k.t <= 960);

  return (
    <div className="rift-panel">
      <div className="rift-panel-head">
        <div>
          <span className="mono-tag">{label} · GAME {game.gameNumber} · PATCH {game.patch || "PRO"}</span>
          <h4 className="rift-panel-title">
            {focus.teamName} ({focus.side.toUpperCase()}) —{" "}
            <span className={focus.won ? "txt-win" : "txt-loss"}>
              {focus.won ? "WIN" : "LOSS"}
            </span>
          </h4>
        </div>
        <div
          className="script-stamp"
          style={{ borderColor: meta.color, color: meta.color }}
        >
          {meta.short}
        </div>
      </div>

      {/* Architectural Summoner's Rift Tactical Plot with blueprint underlay */}
      <div className="rift-canvas" aria-label={`Summoner's Rift kill and objective map for Game ${game.gameNumber}`}>
        <img
          src="./hero-rift.jpg"
          alt=""
          aria-hidden="true"
          className="rift-blueprint-bg"
          loading="eager"
        />

        {/* Baron & Dragon pit callouts */}
        <div className="rift-pit pit-baron" title={`${focus.teamName} Voidgrubs: ${focus.grubs}`}>
          <span>GRUB {focus.grubs}</span>
        </div>
        <div className="rift-pit pit-drake" title={`${focus.teamName} Dragons: ${focus.drakes}`}>
          <span>DRK {focus.drakes}</span>
        </div>

        {/* Exact GRID {x,y} pre-16m kill dots */}
        {earlyKills.map((k, idx) => {
          const isFocus = k.tid === focus.teamId;
          return (
            <div
              key={`${k.t}-${idx}`}
              className={`rift-kill-dot ${isFocus ? "kill-focus" : "kill-opp"}`}
              style={{
                left: `${8 + toPct(k.x) * 0.84}%`,
                top: `${8 + toPct(k.y, true) * 0.78}%`,
              }}
              title={`${Math.floor(k.t / 60)}:${String(k.t % 60).padStart(2, "0")} — ${k.killer} → ${k.victim}`}
            />
          );
        })}

        <div className="rift-legend">
          <span>
            <i className="dot-swatch focus" /> {focus.teamName} kills ≤16m (
            {earlyKills.filter((k) => k.tid === focus.teamId).length})
          </span>
          <span>
            <i className="dot-swatch opp" /> {opp?.teamName || "Opp"} (
            {earlyKills.filter((k) => k.tid !== focus.teamId).length})
          </span>
          <span className="legend-scuttles">
            SCUTTLE TOP:{focus.sc_top} · BOT:{focus.sc_bot}
          </span>
        </div>
      </div>

      {/* Tabular observable telemetry strip (Full-game verified totals) */}
      <div className="rift-metrics-grid">
        <MetricCell label="FORWARD%" value={focus.fwd !== null ? `${focus.fwd}%` : "N/A"} />
        <MetricCell label="VISION/M" value={focus.vspm !== null ? `${focus.vspm}` : "N/A"} />
        <MetricCell label="PLATE HITS T/M/B" value={`${focus.pl_top}/${focus.pl_mid}/${focus.pl_bot}`} />
        <MetricCell
          label="DRAFT CLOCK"
          value={focus.draftMedDt !== null ? `${focus.draftMedDt}s` : "NO TIMING"}
        />
      </div>

      {/* Roster strip with official Riot Data Dragon icons */}
      <div className="rift-roster">
        {focus.picks.map((p) => (
          <div className="roster-unit" key={`${p.player}-${p.champ}`}>
            <img
              src={champIconUrl(p.champ)}
              alt={p.champ}
              width={32}
              height={32}
              loading="eager"
            />
            <div className="roster-meta">
              <span className="roster-champ">{p.champ}</span>
              <span className="roster-player">{p.player}</span>
            </div>
          </div>
        ))}
      </div>

      {game.burnedBefore.length > 0 && (
        <div className="burned-strip">
          <strong>{game.burnedBefore.length} FEARLESS BURNED BEFORE G{game.gameNumber}:</strong>{" "}
          {game.burnedBefore.slice(0, 14).join(", ")}
          {game.burnedBefore.length > 14 ? ` +${game.burnedBefore.length - 14} more` : ""}
        </div>
      )}
    </div>
  );
}

function MetricCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric-cell">
      <span className="metric-k">{label}</span>
      <span className="metric-v">{value}</span>
    </div>
  );
}

export function getTeamFromGame(game: ProofGame, teamId: string): ProofTeamGame {
  return game.teams.find((t) => t.teamId === teamId) || game.teams[0];
}
