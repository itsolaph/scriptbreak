#!/usr/bin/env python3
"""
ScriptBreak — GRID LoL Fearless Draft-to-Rift Telemetry Pipeline
Reads official GRID LoL event feeds from $STL_DATA_DIR (never committed to git)
and builds a compact, aggregated JSON dataset for the ScriptBreak web app.

Outputs:
  web/public/data/scriptbreak_data.json
"""
import collections
import csv
import datetime
import io
import json
import math
import os
import pathlib
import statistics
import sys
import time
import zstandard as zstd

DATA_DIR = pathlib.Path(
    os.environ.get(
        "STL_DATA_DIR",
        str(pathlib.Path(__file__).resolve().parent.parent.parent / "stl-hackathon-2026-grid-starter"),
    )
)
OUT_PATH = (
    pathlib.Path(__file__).resolve().parent.parent
    / "web"
    / "public"
    / "data"
    / "scriptbreak_data.json"
)

SCRIPTS = [
    "TOPSIDE_SNOWBALL",
    "BOT_DRAKE_STACK",
    "MID_SKIRMISH_TEMPO",
    "SCALE_CONCEDE",
]

# Curated showcase teams for full Bo5 proof replays (always include Cloud9 Kia + top LCS/LCK/LEC rivals)
PRIORITY_TEAM_IDS = {
    "47351",  # Cloud9 Kia
}


def parse_ts(s: str) -> float:
    return datetime.datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp()


def classify_script(rec: dict) -> str:
    """Deterministic, auditable early-game Rift script from verified GRID observables."""
    sc_top = rec["sc_top"]
    sc_bot = rec["sc_bot"]
    grubs = rec["grubs"]
    early_drakes = rec["early_drakes"]
    pl_top = rec["pl_top"]
    pl_mid = rec["pl_mid"]
    pl_bot = rec["pl_bot"]
    fwd = rec["fwd"] if rec["fwd"] is not None else 30.0
    early_kills = rec["early_kills"]

    top_score = sc_top * 1.4 + grubs * 0.9 + pl_top * 0.75 + (0.6 if fwd >= 32 else 0.0)
    bot_score = sc_bot * 1.4 + early_drakes * 1.6 + pl_bot * 0.75
    mid_score = pl_mid * 0.9 + early_kills * 0.65 + (1.2 if fwd >= 35 else 0.0)

    # Low aggression + minimal early plates/objectives => Scale & Concede
    total_early_act = sc_top + sc_bot + grubs + early_drakes + pl_top + pl_mid + pl_bot
    if fwd < 26.5 and total_early_act <= 6 and early_kills <= 3:
        return "SCALE_CONCEDE"
    if top_score >= bot_score and top_score >= mid_score and top_score >= 2.2:
        return "TOPSIDE_SNOWBALL"
    if bot_score >= top_score and bot_score >= mid_score and bot_score >= 2.0:
        return "BOT_DRAKE_STACK"
    if mid_score >= 2.5 or early_kills >= 5:
        return "MID_SKIRMISH_TEMPO"
    return "SCALE_CONCEDE"


def wilson_ci(wins: int, n: int, z: float = 1.645) -> tuple[float, float]:
    """90% Wilson score interval in percentage points."""
    if n <= 0:
        return (0.0, 100.0)
    p = wins / n
    denom = 1 + z * z / n
    center = (p + z * z / (2 * n)) / denom
    half = z * math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / denom
    return (round(max(0.0, center - half) * 100, 1), round(min(1.0, center + half) * 100, 1))


def eb_shrink(wins: int, n: int, prior: float, k: float = 6.0) -> float:
    """Empirical Bayes shrinkage toward league prior."""
    return (wins + k * prior) / (n + k)


def parse_series_file(zpath: pathlib.Path, meta_row: dict):
    """Stream one GRID LoL .jsonl.zst file and extract per-game draft + Rift macro records."""
    dctx = zstd.ZstdDecompressor()
    cur_gn = 0
    game_start_ts = {}
    last_draft_ts = None

    draft_steps = collections.defaultdict(list)   # gn -> list of {seq, action, teamId, champ, dt}
    scuttler = collections.defaultdict(lambda: collections.Counter())
    grubs = collections.defaultdict(int)
    heralds = collections.defaultdict(int)
    drakes = collections.defaultdict(list)        # (gn, tid) -> list of (game_sec, drake_type)
    barons = collections.defaultdict(int)
    plates = collections.defaultdict(lambda: collections.Counter())
    early_kills = collections.defaultdict(int)
    kill_points = collections.defaultdict(list)   # gn -> list of {t, tid, x, y, killer, victim}
    obj_events = collections.defaultdict(list)    # gn -> list of {t, tid, kind, label}

    final_state = None
    rolled_back_games = set()

    with open(zpath, "rb") as fh:
        with dctx.stream_reader(fh) as reader:
            for line in io.TextIOWrapper(reader, encoding="utf-8"):
                env = json.loads(line)
                ts = parse_ts(env["occurredAt"])
                for ev in env.get("events", []):
                    t = ev.get("type", "")
                    if t == "series-started-game":
                        cur_gn += 1
                        last_draft_ts = None
                    elif t == "series-!started-game":
                        gid = (ev.get("target") or {}).get("id")
                        if gid:
                            rolled_back_games.add(gid)
                    elif t == "game-started-gameClock":
                        if cur_gn not in game_start_ts:
                            game_start_ts[cur_gn] = ts
                    elif t in ("team-banned-character", "team-picked-character"):
                        gn = cur_gn or 1
                        tid = str((ev.get("actor") or {}).get("id", ""))
                        champ = ((ev.get("target") or {}).get("state") or {}).get("name", "")
                        dt = None
                        if last_draft_ts is not None:
                            d = ts - last_draft_ts
                            if 0.2 <= d <= 120.0:
                                dt = round(d, 1)
                        last_draft_ts = ts
                        draft_steps[gn].append({
                            "action": "ban" if "banned" in t else "pick",
                            "teamId": tid,
                            "champ": champ,
                            "dt": dt,
                        })
                    elif t in ("player-completed-slayRiftScuttlerTop", "player-completed-slayRiftScuttlerBot"):
                        gn = cur_gn or 1
                        tid = str(((ev.get("actor") or {}).get("state") or {}).get("teamId", ""))
                        side_lane = "Top" if t.endswith("Top") else "Bot"
                        scuttler[(gn, tid)][side_lane] += 1
                        gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                        if gsec <= 600:
                            obj_events[gn].append({"t": gsec, "tid": tid, "kind": "scuttle", "label": f"{side_lane} Scuttler"})
                    elif t == "player-completed-slayVoidGrub":
                        gn = cur_gn or 1
                        tid = str(((ev.get("actor") or {}).get("state") or {}).get("teamId", ""))
                        grubs[(gn, tid)] += 1
                        gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                        obj_events[gn].append({"t": gsec, "tid": tid, "kind": "grub", "label": "Voidgrub"})
                    elif t == "player-completed-slayRiftHerald":
                        gn = cur_gn or 1
                        tid = str(((ev.get("actor") or {}).get("state") or {}).get("teamId", ""))
                        heralds[(gn, tid)] += 1
                        gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                        obj_events[gn].append({"t": gsec, "tid": tid, "kind": "herald", "label": "Rift Herald"})
                    elif t == "player-completed-slayBaron":
                        gn = cur_gn or 1
                        tid = str(((ev.get("actor") or {}).get("state") or {}).get("teamId", ""))
                        barons[(gn, tid)] += 1
                        gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                        obj_events[gn].append({"t": gsec, "tid": tid, "kind": "baron", "label": "Baron Nashor"})
                    elif t == "player-completed-slayDragon":
                        gn = cur_gn or 1
                        tid = str(((ev.get("actor") or {}).get("state") or {}).get("teamId", ""))
                        gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                        drakes[(gn, tid)].append(gsec)
                        obj_events[gn].append({"t": gsec, "tid": tid, "kind": "drake", "label": "Dragon"})
                    elif t.startswith("player-completed-destroyTurretPlate"):
                        gn = cur_gn or 1
                        tid = str(((ev.get("actor") or {}).get("state") or {}).get("teamId", ""))
                        for ln in ("Top", "Mid", "Bot"):
                            if ln in t:
                                plates[(gn, tid)][ln] += 1
                                gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                                obj_events[gn].append({"t": gsec, "tid": tid, "kind": "plate", "label": f"{ln} Plate"})
                                break
                    elif t == "player-killed-player":
                        gn = cur_gn or 1
                        a_st = (ev.get("actor") or {}).get("state") or {}
                        v_st = (ev.get("target") or {}).get("state") or {}
                        tid = str(a_st.get("teamId", ""))
                        gsec = max(0, int(ts - game_start_ts.get(gn, ts)))
                        if gsec <= 840:
                            early_kills[(gn, tid)] += 1
                        pos = (a_st.get("game") or {}).get("position")
                        if pos and "x" in pos and "y" in pos:
                            kill_points[gn].append({
                                "t": gsec,
                                "tid": tid,
                                "x": round(pos["x"]),
                                "y": round(pos["y"]),
                                "killer": a_st.get("name", ""),
                                "victim": v_st.get("name", ""),
                            })

                    if ev.get("includesFullState") and ev.get("seriesState"):
                        # Keep latest valid full state (handle 2-session file 2885343)
                        ss = ev["seriesState"]
                        if ss.get("games"):
                            final_state = ss

    if not final_state:
        return None

    games_out = []
    burned_so_far = set()
    valid_games = [g for g in final_state.get("games", []) if g.get("finished") and g.get("id") not in rolled_back_games]
    for idx, g in enumerate(valid_games, start=1):
        teams = g.get("teams", [])
        if len(teams) != 2:
            continue
        gn = g.get("sequenceNumber") or idx
        dsteps = draft_steps.get(gn) or draft_steps.get(idx) or []
        team_records = []
        game_champs = set()
        for tm in teams:
            tid = str(tm.get("id", ""))
            sc = scuttler[(gn, tid)]
            pl = plates[(gn, tid)]
            dr_times = drakes[(gn, tid)]
            early_dr = sum(1 for sec in dr_times if sec <= 900)
            picks = []
            for p in tm.get("players", []):
                ch = (p.get("character") or {}).get("name")
                if ch:
                    picks.append({"player": p.get("name", "").strip(), "champ": ch})
                    game_champs.add(ch)
            bans = [s["champ"] for s in dsteps if s["action"] == "ban" and s["teamId"] == tid and s["champ"]]
            dts = [s["dt"] for s in dsteps if s["teamId"] == tid and s["dt"] is not None]
            slow_steps = [
                {"action": s["action"], "champ": s["champ"], "dt": s["dt"], "slot": i + 1}
                for i, s in enumerate(dsteps)
                if s["teamId"] == tid and s["dt"] is not None and s["dt"] >= 25.0
            ]
            bpp_list = tm.get("baronPowerPlays") or []
            bpp_gold = round(statistics.mean([b.get("goldDifference", 0) for b in bpp_list])) if bpp_list else 0

            rec = {
                "teamId": tid,
                "teamName": tm.get("name", ""),
                "side": tm.get("side", ""),
                "won": bool(tm.get("won")),
                "kills": tm.get("kills", 0),
                "deaths": tm.get("deaths", 0),
                "fwd": round(tm["forwardPercentage"], 1) if tm.get("forwardPercentage") is not None else None,
                "vspm": round(tm["visionScorePerMinute"], 2) if tm.get("visionScorePerMinute") is not None else None,
                "majorLead": bool(tm.get("majorMoneyLead")),
                "majorDeficit": bool(tm.get("majorMoneyDeficit")),
                "bppCount": len(bpp_list),
                "bppGold": bpp_gold,
                "sc_top": sc["Top"],
                "sc_bot": sc["Bot"],
                "grubs": grubs[(gn, tid)],
                "heralds": heralds[(gn, tid)],
                "barons": barons[(gn, tid)],
                "drakes": len(dr_times),
                "early_drakes": early_dr,
                "pl_top": pl["Top"],
                "pl_mid": pl["Mid"],
                "pl_bot": pl["Bot"],
                "early_kills": early_kills[(gn, tid)],
                "picks": picks,
                "bans": bans,
                "draftMedDt": round(statistics.median(dts), 1) if dts else None,
                "slowSteps": slow_steps,
            }
            rec["script"] = classify_script(rec)
            team_records.append(rec)

        games_out.append({
            "gameNumber": idx,
            "durationSec": g.get("clock", {}).get("currentSeconds") or 0,
            "patch": (g.get("titleVersion") or {}).get("name", ""),
            "burnedBefore": sorted(burned_so_far),
            "teams": team_records,
            "draftSteps": dsteps,
            "kills": kill_points.get(gn, [])[:40],
            "objectives": sorted(obj_events.get(gn, []), key=lambda x: x["t"])[:50],
        })
        burned_so_far |= game_champs

    if not games_out:
        return None
    return {
        "seriesId": meta_row["series_id"],
        "event": meta_row["event"],
        "stage": meta_row["stage"],
        "scheduledStart": meta_row["scheduled_start"],
        "year": int(meta_row["scheduled_start"][:4]),
        "teamsLabel": meta_row["teams"],
        "numGames": len(games_out),
        "games": games_out,
    }


def build():
    t0 = time.time()
    series_csv = DATA_DIR / "lol" / "series.csv"
    with open(series_csv, encoding="utf-8") as f:
        meta_rows = list(csv.DictReader(f))

    print(f"Streaming {len(meta_rows)} GRID LoL series from {DATA_DIR} ...", flush=True)
    all_series = []
    for i, row in enumerate(meta_rows):
        zpath = DATA_DIR / row["file"]
        if not zpath.exists():
            continue
        parsed = parse_series_file(zpath, row)
        if parsed:
            all_series.append(parsed)
        if (i + 1) % 150 == 0:
            print(f"  parsed {i+1}/{len(meta_rows)} ({time.time()-t0:.1f}s)", flush=True)

    print(f"Parsed {len(all_series)} series in {time.time()-t0:.1f}s", flush=True)

    # Global & per-team aggregations
    total_games = sum(s["numGames"] for s in all_series)
    multi_series = [s for s in all_series if s["numGames"] >= 2]
    bo5_series = [s for s in all_series if s["numGames"] >= 4]
    g3plus_series = [s for s in all_series if s["numGames"] >= 3]

    # League-wide script priors & champion->script associations
    league_script_counts = collections.Counter()
    league_script_wins = collections.Counter()
    champ_script_counts = collections.defaultdict(collections.Counter)
    champ_games = collections.Counter()
    champ_wins = collections.Counter()

    # Team accumulators
    team_games = collections.defaultdict(list)
    team_series = collections.defaultdict(list)
    team_names = {}

    for s in all_series:
        seen_tids = set()
        for g in s["games"]:
            if len(g["teams"]) != 2:
                continue
            for ti, tm in enumerate(g["teams"]):
                opp = g["teams"][1 - ti]
                tid = tm["teamId"]
                team_names[tid] = tm["teamName"]
                seen_tids.add(tid)

                league_script_counts[tm["script"]] += 1
                if tm["won"]:
                    league_script_wins[tm["script"]] += 1

                for p in tm["picks"]:
                    ch = p["champ"]
                    champ_games[ch] += 1
                    if tm["won"]:
                        champ_wins[ch] += 1
                    champ_script_counts[ch][tm["script"]] += 1

                team_games[tid].append({
                    **tm,
                    "seriesId": s["seriesId"],
                    "event": s["event"],
                    "year": s["year"],
                    "scheduledStart": s["scheduledStart"],
                    "gameNumber": g["gameNumber"],
                    "numGames": s["numGames"],
                    "oppId": opp["teamId"],
                    "oppName": opp["teamName"],
                    "oppBans": opp["bans"],
                    "oppPicks": [p["champ"] for p in opp["picks"]],
                    "oppScript": opp["script"],
                    "burnedBefore": g["burnedBefore"],
                })
        for tid in seen_tids:
            team_series[tid].append(s)

    total_tg = sum(league_script_counts.values())
    league_script_prior = {
        sc: round(league_script_counts[sc] / max(1, total_tg), 4) for sc in SCRIPTS
    }
    league_script_wr = {
        sc: round(league_script_wins[sc] / max(1, league_script_counts[sc]), 4) for sc in SCRIPTS
    }

    # Chronological Holdout Validation (Train 2025 -> Test 2026)
    train_team_script = collections.defaultdict(collections.Counter)
    train_champ_script = collections.defaultdict(collections.Counter)
    train_team_script_wr = collections.defaultdict(lambda: collections.defaultdict(lambda: [0, 0]))
    for tid, glist in team_games.items():
        for g in glist:
            if g["year"] == 2025:
                train_team_script[tid][g["script"]] += 1
                train_team_script_wr[tid][g["script"]][1] += 1
                if g["won"]:
                    train_team_script_wr[tid][g["script"]][0] += 1
                for p in g["picks"]:
                    train_champ_script[p["champ"]][g["script"]] += 1

    test_n = 0
    base_hits = 0
    model_hits = 0
    base_brier = 0.0
    model_brier = 0.0
    for tid, glist in team_games.items():
        for g in glist:
            if g["year"] < 2026:
                continue
            test_n += 1
            # Baseline: team's modal 2025 script (or league modal)
            tc = train_team_script[tid]
            base_pred = tc.most_common(1)[0][0] if tc else league_script_counts.most_common(1)[0][0]
            if base_pred == g["script"]:
                base_hits += 1
            # Model: combine team prior + drafted champion script affinities
            scores = {}
            t_tot = sum(tc.values())
            for sc in SCRIPTS:
                p_team = (tc[sc] + 3 * league_script_prior[sc]) / (t_tot + 3)
                p_ch = 1.0
                for p in g["picks"]:
                    cc = train_champ_script[p["champ"]]
                    ct = sum(cc.values())
                    p_ch *= (cc[sc] + 2 * league_script_prior[sc]) / (ct + 2)
                scores[sc] = p_team * (p_ch ** 0.35)
            z_sum = sum(scores.values()) or 1.0
            probs = {sc: scores[sc] / z_sum for sc in SCRIPTS}
            pred_sc = max(probs, key=probs.get)
            if pred_sc == g["script"]:
                model_hits += 1
            # Winrate Brier score (baseline 0.5 vs script-conditioned WR)
            y = 1.0 if g["won"] else 0.0
            base_brier += (0.5 - y) ** 2
            p_win = 0.0
            for sc in SCRIPTS:
                w, n = train_team_script_wr[tid][sc]
                p_win += probs[sc] * eb_shrink(w, n, 0.5, k=8.0)
            model_brier += (p_win - y) ** 2

    validation = {
        "trainYear": 2025,
        "testYear": 2026,
        "testTeamGames": test_n,
        "baselineScriptAcc": round(base_hits / max(1, test_n) * 100, 1),
        "modelScriptAcc": round(model_hits / max(1, test_n) * 100, 1),
        "scriptAccLiftPts": round((model_hits - base_hits) / max(1, test_n) * 100, 1),
        "baselineBrier": round(base_brier / max(1, test_n), 4),
        "modelBrier": round(model_brier / max(1, test_n), 4),
    }
    print("Chronological 2025->2026 holdout:", validation)

    # Build per-team scouting profiles (include all teams with >= 15 games; sort Cloud9 Kia first, then by game count)
    teams_payload = []
    for tid, glist in team_games.items():
        if len(glist) < 15 and tid != "47351":
            continue
        early = [g for g in glist if g["gameNumber"] <= 2]
        deep = [g for g in glist if g["gameNumber"] >= 3]
        g45 = [g for g in glist if g["gameNumber"] >= 4]

        def agg_slice(rows):
            if not rows:
                return None
            n = len(rows)
            wins = sum(r["won"] for r in rows)
            fwds = [r["fwd"] for r in rows if r["fwd"] is not None]
            vspms = [r["vspm"] for r in rows if r["vspm"] is not None]
            dts = [r["draftMedDt"] for r in rows if r["draftMedDt"] is not None]
            sc_top = sum(r["sc_top"] for r in rows)
            sc_bot = sum(r["sc_bot"] for r in rows)
            pl_top = sum(r["pl_top"] for r in rows)
            pl_bot = sum(r["pl_bot"] for r in rows)
            leads = sum(r["majorLead"] for r in rows)
            throws = sum(1 for r in rows if r["majorLead"] and not r["won"])
            bpps = [r["bppGold"] for r in rows if r["bppCount"] > 0]
            sc_dist = collections.Counter(r["script"] for r in rows)
            sc_wr = {}
            for sc in SCRIPTS:
                sub = [r for r in rows if r["script"] == sc]
                sw = sum(r["won"] for r in sub)
                sc_wr[sc] = {
                    "n": len(sub),
                    "pct": round(len(sub) / n * 100, 1),
                    "wr": round(sw / len(sub) * 100, 1) if sub else None,
                    "ci": wilson_ci(sw, len(sub)) if sub else None,
                }
            return {
                "n": n,
                "wins": wins,
                "wr": round(wins / n * 100, 1),
                "ci": wilson_ci(wins, n),
                "fwd": round(statistics.mean(fwds), 1) if fwds else None,
                "vspm": round(statistics.mean(vspms), 2) if vspms else None,
                "draftMedDt": round(statistics.median(dts), 1) if dts else None,
                "scuttleTopPct": round(sc_top / max(1, sc_top + sc_bot) * 100, 1),
                "plateTopPct": round(pl_top / max(1, pl_top + pl_bot) * 100, 1),
                "leadThrowPct": round(throws / max(1, leads) * 100, 1) if leads else 0.0,
                "bppAvgGold": round(statistics.mean(bpps)) if bpps else 0,
                "scripts": sc_wr,
            }

        early_agg = agg_slice(early)
        deep_agg = agg_slice(deep)
        g45_agg = agg_slice(g45)
        all_agg = agg_slice(glist)

        # Macro Fracture Index (L1 distance between Early and Deep script distributions)
        fracture_l1 = 0.0
        if early_agg and deep_agg:
            fracture_l1 = round(
                0.5 * sum(abs(early_agg["scripts"][sc]["pct"] - deep_agg["scripts"][sc]["pct"]) for sc in SCRIPTS),
                1,
            )

        # Repeated pick/ban tendencies + Script-Break Ban Leverage (in G2+ Hard Fearless!)
        pick_cnt = collections.Counter()
        pick_wins = collections.Counter()
        pick_scripts = collections.defaultdict(collections.Counter)
        ban_by_team = collections.Counter()
        banned_against = collections.Counter()
        slow_pivots = collections.Counter()

        for g in glist:
            for p in g["picks"]:
                ch = p["champ"]
                pick_cnt[ch] += 1
                if g["won"]:
                    pick_wins[ch] += 1
                pick_scripts[ch][g["script"]] += 1
            for b in g["bans"]:
                ban_by_team[b] += 1
            for ob in g["oppBans"]:
                banned_against[ob] += 1
            for ss in g["slowSteps"]:
                if ss["action"] == "pick" and ss["champ"]:
                    slow_pivots[ss["champ"]] += 1

        # Script-Carrier Ban Leverage: compare G2+ games where Champ X is UNAVAILABLE (banned by opp or burned in earlier game) vs AVAILABLE (picked by team)
        g2plus = [g for g in glist if g["gameNumber"] >= 2]
        modal_script = max(SCRIPTS, key=lambda sc: all_agg["scripts"][sc]["n"])
        ban_targets = []
        for ch, cnt in pick_cnt.most_common(24):
            if cnt < 4:
                continue
            # Games where team picked ch
            with_ch = [g for g in glist if any(p["champ"] == ch for p in g["picks"])]
            # G2+ games where ch was denied (banned by opp or already burned)
            denied_g2 = [g for g in g2plus if (ch in g["oppBans"] or ch in g["burnedBefore"]) and not any(p["champ"] == ch for p in g["picks"])]
            if len(denied_g2) < 3:
                continue
            wr_with = eb_shrink(sum(g["won"] for g in with_ch), len(with_ch), all_agg["wr"] / 100.0, k=5.0) * 100
            wr_denied = eb_shrink(sum(g["won"] for g in denied_g2), len(denied_g2), all_agg["wr"] / 100.0, k=5.0) * 100
            delta_wr = round(wr_denied - wr_with, 1)
            dom_script = pick_scripts[ch].most_common(1)[0][0]
            dom_pct_with = round(sum(1 for g in with_ch if g["script"] == dom_script) / len(with_ch) * 100, 1)
            dom_pct_denied = round(sum(1 for g in denied_g2 if g["script"] == dom_script) / len(denied_g2) * 100, 1)
            ban_targets.append({
                "champ": ch,
                "picks": cnt,
                "rawWr": round(pick_wins[ch] / cnt * 100, 1),
                "deniedG2N": len(denied_g2),
                "wrWith": round(wr_with, 1),
                "wrDenied": round(wr_denied, 1),
                "deltaWr": delta_wr,
                "carriesScript": dom_script,
                "scriptWithPct": dom_pct_with,
                "scriptDeniedPct": dom_pct_denied,
                "scriptDropPts": round(dom_pct_with - dom_pct_denied, 1),
            })
        ban_targets.sort(key=lambda x: (x["deltaWr"], -x["scriptDropPts"]))

        # Halftime Between-Game Post-Loss Adaptation (Forced vs Chosen)
        post_loss_total = 0
        post_loss_script_flip = 0
        post_loss_ban_repeat = 0
        post_loss_ban_total = 0
        for s in team_series[tid]:
            gs = s["games"]
            for i in range(len(gs) - 1):
                g1 = next((t for t in gs[i]["teams"] if t["teamId"] == tid), None)
                g2 = next((t for t in gs[i + 1]["teams"] if t["teamId"] == tid), None)
                if not g1 or not g2 or g1["won"]:
                    continue
                post_loss_total += 1
                if g1["script"] != g2["script"]:
                    post_loss_script_flip += 1
                # Bans still legal in g2 (not picked in g1)
                g1_picked = {p["champ"] for tm in gs[i]["teams"] for p in tm["picks"]}
                legal_prev_bans = [b for b in g1["bans"] if b not in g1_picked]
                post_loss_ban_total += len(legal_prev_bans)
                post_loss_ban_repeat += sum(1 for b in legal_prev_bans if b in g2["bans"])

        # Top 3 Bo5/Bo3 proof series for this team (prefer >=4 games, newest first)
        t_series_sorted = sorted(
            team_series[tid],
            key=lambda s: (s["numGames"] >= 4, s["numGames"], s["scheduledStart"]),
            reverse=True,
        )
        proof_series = []
        for s in t_series_sorted[:3]:
            proof_series.append({
                "seriesId": s["seriesId"],
                "event": s["event"],
                "stage": s["stage"],
                "date": s["scheduledStart"][:10],
                "teamsLabel": s["teamsLabel"],
                "numGames": s["numGames"],
                "games": [
                    {
                        "gameNumber": g["gameNumber"],
                        "durationSec": g["durationSec"],
                        "patch": g["patch"],
                        "burnedBefore": g["burnedBefore"],
                        "draftSteps": g["draftSteps"],
                        "kills": g["kills"],
                        "objectives": g["objectives"],
                        "teams": [
                            {
                                "teamId": tm["teamId"],
                                "teamName": tm["teamName"],
                                "side": tm["side"],
                                "won": tm["won"],
                                "script": tm["script"],
                                "fwd": tm["fwd"],
                                "vspm": tm["vspm"],
                                "sc_top": tm["sc_top"],
                                "sc_bot": tm["sc_bot"],
                                "grubs": tm["grubs"],
                                "drakes": tm["drakes"],
                                "pl_top": tm["pl_top"],
                                "pl_mid": tm["pl_mid"],
                                "pl_bot": tm["pl_bot"],
                                "bppGold": tm["bppGold"],
                                "draftMedDt": tm["draftMedDt"],
                                "picks": tm["picks"],
                                "bans": tm["bans"],
                            }
                            for tm in g["teams"]
                        ],
                    }
                    for g in s["games"]
                ],
            })

        # Determine primary league
        ev_counts = collections.Counter(g["event"].split(" - ")[0] for g in glist)
        league = ev_counts.most_common(1)[0][0]

        teams_payload.append({
            "teamId": tid,
            "name": team_names[tid],
            "league": league,
            "seriesCount": len(team_series[tid]),
            "gamesCount": len(glist),
            "bo5Count": sum(1 for s in team_series[tid] if s["numGames"] >= 4),
            "modalScript": modal_script,
            "fractureL1": fracture_l1,
            "overall": all_agg,
            "early": early_agg,
            "deep": deep_agg,
            "g45": g45_agg,
            "wrDecayPts": round((deep_agg["wr"] - early_agg["wr"]), 1) if (early_agg and deep_agg) else 0.0,
            "fwdDecayPts": round((deep_agg["fwd"] - early_agg["fwd"]), 1) if (early_agg and deep_agg and early_agg["fwd"] is not None and deep_agg["fwd"] is not None) else 0.0,
            "topPicks": [
                {
                    "champ": ch,
                    "n": cnt,
                    "wr": round(pick_wins[ch] / cnt * 100, 1),
                    "script": pick_scripts[ch].most_common(1)[0][0],
                }
                for ch, cnt in pick_cnt.most_common(12)
            ],
            "topBansBy": [{"champ": ch, "n": cnt} for ch, cnt in ban_by_team.most_common(8)],
            "topBannedAgainst": [{"champ": ch, "n": cnt} for ch, cnt in banned_against.most_common(8)],
            "slowPivots": [{"champ": ch, "n": cnt} for ch, cnt in slow_pivots.most_common(6)],
            "banTargets": ban_targets[:10],
            "halftime": {
                "postLossGames": post_loss_total,
                "scriptFlipPct": round(post_loss_script_flip / max(1, post_loss_total) * 100, 1) if post_loss_total else None,
                "banRepeatPct": round(post_loss_ban_repeat / max(1, post_loss_ban_total) * 100, 1) if post_loss_ban_total else None,
            },
            "proofSeries": proof_series,
        })

    # Sort: Cloud9 Kia first, then LCS/LTA rivals, then by gamesCount
    teams_payload.sort(
        key=lambda x: (
            0 if x["teamId"] == "47351" else (1 if x["league"] in ("LCS", "LTA North") else 2),
            -x["gamesCount"],
        )
    )

    # Compact champion metadata for live draft simulator
    champions_payload = {}
    for ch, cnt in champ_games.most_common():
        sc_probs = {
            sc: round((champ_script_counts[ch][sc] + 2 * league_script_prior[sc]) / (cnt + 2), 3)
            for sc in SCRIPTS
        }
        champions_payload[ch] = {
            "n": cnt,
            "wr": round(champ_wins[ch] / cnt * 100, 1),
            "scripts": sc_probs,
            "primaryScript": max(sc_probs, key=sc_probs.get),
        }

    payload = {
        "generatedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "corpus": {
            "seriesCount": len(all_series),
            "gamesCount": total_games,
            "multiGameSeries": len(multi_series),
            "g3PlusSeries": len(g3plus_series),
            "bo5Series": len(bo5_series),
            "teamsTotal": len(team_names),
            "teamsProfiled": len(teams_payload),
            "championsTotal": len(champions_payload),
            "leagueScriptPrior": league_script_prior,
            "leagueScriptWr": league_script_wr,
        },
        "validation": validation,
        "teams": teams_payload,
        "champions": champions_payload,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"), ensure_ascii=False)
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"Wrote {OUT_PATH} ({size_kb:.1f} KB) | {len(teams_payload)} teams | {len(champions_payload)} champions")


if __name__ == "__main__":
    build()
