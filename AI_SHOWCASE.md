# AI & JetBrains Workflow Story — ScriptBreak

## How JetBrains Tooling + AI Agents Built ScriptBreak

1. **Schema-First Verification Before Writing Any Feature Code**
   - Instead of guessing League of Legends telemetry fields, we inspected real `.jsonl.zst` GRID event feeds first (`744` series, `1,737` games, `78` distinct event types).
   - That single audit caught two traps early — raw ward placements and Atakhan events are not present in this feed — and uncovered high-signal fields most scouting tools ignore: millisecond `occurredAt` deltas on `team-banned-character` / `team-picked-character` (draft think-time), `slayRiftScuttlerTop` vs `slayRiftScuttlerBot`, per-lane `destroyTurretPlateTop/Mid/Bot`, `forwardPercentage`, `baronPowerPlays`, and `{x, y}` coordinates on kills.

2. **JetBrains IDE + Junie Engineering Loop**
   - Pre-configured `.idea/runConfigurations/` let any judge or coach run the Python GRID ingestion pipeline (`Build GRID LoL Pipeline`), the automated invariant test suite (`Run Pipeline Unit Tests`), and the TypeScript/Vite frontend (`Start ScriptBreak Web`) in one click inside PyCharm / WebStorm.
   - **Junie** (`junie` CLI / JetBrains AI coding agent) was used to audit edge cases in the GRID stream parser (two-session feed `2885343`, rolled-back games via `series-!started-game`, and strict Empirical Bayes shrinkage so small Game 4–5 samples never produce overconfident claims) and to verify chronological 2025 → 2026 holdout validation without data leakage.

3. **Zero-Slop Swiss Editorial Architecture + Automated Visual QA**
   - Built with strict `0px` architectural rules, high-contrast bone/ink/cyan editorial typography, pure HTML/CSS responsive charts (readable at 390px mobile without SVG text shrinking), and verified via headless Playwright screenshots at both `1440×900` desktop and `390×844` mobile viewports with zero horizontal overflow (`scrollWidth === clientWidth`).
