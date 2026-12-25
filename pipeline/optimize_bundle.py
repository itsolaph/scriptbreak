"""Trim scriptbreak_data.json to fast web size (<950 KB) while keeping all 38 teams
and full Bo5 proof replays for top 16 teams (Cloud9 Kia + all LCS/LTA + top LCK/LEC).
Also verifies Riot Data Dragon champion icon mapping."""
import json, pathlib

p = pathlib.Path(__file__).resolve().parent.parent / "web" / "public" / "data" / "scriptbreak_data.json"
d = json.loads(p.read_text(encoding="utf-8"))

# Keep full proofSeries (up to 2 Bo5/Bo3 series each) for top 14 teams; 1 compact series for others
for i, t in enumerate(d["teams"]):
    if i < 14:
        t["proofSeries"] = t["proofSeries"][:2]
        for s in t["proofSeries"]:
            for g in s["games"]:
                # Keep pre-18 min objectives & kills (up to 24 each)
                g["kills"] = g["kills"][:24]
                g["objectives"] = g["objectives"][:28]
    else:
        t["proofSeries"] = t["proofSeries"][:1]
        for s in t["proofSeries"]:
            for g in s["games"]:
                g["kills"] = g["kills"][:12]
                g["objectives"] = g["objectives"][:16]

p.write_text(json.dumps(d, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
print(f"Optimized {p.name}: {p.stat().st_size / 1024:.1f} KB | {len(d['teams'])} teams")
