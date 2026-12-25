# ScriptBreak — Fearless Draft-to-Rift Scouting Dossier

> **Ban the game plan, not the champion.**
> Built for **Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — Category 2 (League of Legends: Macro Scouting & Draft Management System)**.

## The Problem
Most League of Legends scouting tools split Draft and Macro into two disconnected dashboards: a champion winrate bar on one tab and a season-average team stat table on another. In **Hard Fearless Draft** (Games 1–5), champions are permanently burned after being picked once — yet teams do not abandon their early-game macro habits evenly. Sometimes a team changes champions and executes the exact same topside opening; other times their entire early-game identity fractures in Games 3–5.

## What ScriptBreak Does (3 Coach Surfaces)
1. **01 / The Fracture (Fearless Execution Decay):**
   - Classifies every finished game across **744 GRID pro LoL series (1,737 games, 38 profiled teams, 2025–2026)** into four auditable early-game Rift scripts (`Topside Snowball`, `Bot-Drake Stack`, `Mid Skirmish Tempo`, `Scale & Concede`) using verified GRID observables: first Rift Scuttler side (Top vs Bot), Voidgrubs, early Dragons, per-lane Turret Plates (`Top/Mid/Bot`), `forwardPercentage`, and pre-16m `{x,y}` kill zones.
   - Surfaces **Macro Fracture Index (L1)**, Early (G1–2) vs Deep Fearless (G3+ and G4–5) winrate & aggression decay with `n` and 90% Wilson confidence intervals, **TellClock** draft think-time slow pivots (`>=25s`), **Halftime** post-loss script flip rates, and **Empirical-Bayes-shrunk Script-Carrier Ban Targets**.
2. **02 / The Proof (Synchronized Rift Replay & Blind Halftime Check):**
   - Side-by-side comparison of real Early (Game 1) vs Deep Fearless (Game 4/5) games from the same Bo5 series, plotting exact GRID `{x,y}` early kill coordinates, Scuttler control, Voidgrubs/Drakes, lane plates, `Forward%`, `Vision/m`, draft latency, and official Data Dragon champion rosters.
   - Includes **Blind Halftime Replay**: hide Game N+1's actual outcome, inspect the forced Fearless-burned pool and post-loss adaptation rate, call the opponent's next script, and reveal the actual GRID game.
3. **03 / The Intervention (Live 20-Step Hard Fearless Counter-Script Desk):**
   - Legal Riot Pro 20-step pick/ban state machine across Games 1–5 with one-click Fearless burn carry-over (`Burn Picks → G+1`).
   - Live explainable winrate model (`P(win) = 1 - Σ P(script | draft, burned) × P(win_opp | script, opponent)`) that updates on every ban and pick, ranks legal script-breaking bans, and outputs a concrete first-14-minute counter-script call.

## Quick Start

### 1. Run the GRID LoL Data Pipeline (Requires Hackathon Data Repo)
Raw GRID `.jsonl.zst` files are proprietary and **never committed** to this repository. Clone the official starter repository next to this project and point `STL_DATA_DIR` at it:

```bash
export STL_DATA_DIR=../stl-hackathon-2026-grid-starter
python pipeline/build_scriptbreak_data.py
python pipeline/optimize_bundle.py
python pipeline/test_pipeline.py -v
```

### 2. Run the Web App
```bash
cd web
npm install
npm run dev
```

Or open the repository in **JetBrains PyCharm / WebStorm** and run the pre-configured `.idea/runConfigurations/` (`Build GRID LoL Pipeline`, `Run Pipeline Unit Tests`, `Start ScriptBreak Web`).

## Attribution & License
- Match data provided by [GRID](https://grid.gg).
- Champion portraits via Riot Games Data Dragon. This project is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties.
- Code is MIT-licensed.
