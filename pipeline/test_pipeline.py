"""Unit tests verifying ScriptBreak aggregated GRID LoL dataset & invariants."""
import json
import pathlib
import unittest

DATA_PATH = (
    pathlib.Path(__file__).resolve().parent.parent
    / "web"
    / "public"
    / "data"
    / "scriptbreak_data.json"
)
SCRIPTS = {"TOPSIDE_SNOWBALL", "BOT_DRAKE_STACK", "MID_SKIRMISH_TEMPO", "SCALE_CONCEDE"}


class TestScriptBreakData(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        assert DATA_PATH.exists(), f"Missing {DATA_PATH}"
        cls.data = json.loads(DATA_PATH.read_text(encoding="utf-8"))

    def test_corpus_scale(self):
        c = self.data["corpus"]
        self.assertGreaterEqual(c["seriesCount"], 740)
        self.assertGreaterEqual(c["gamesCount"], 1700)
        self.assertGreaterEqual(c["bo5Series"], 75)
        self.assertGreaterEqual(c["teamsProfiled"], 35)
        self.assertGreaterEqual(c["championsTotal"], 150)

    def test_cloud9_kia_present_and_accurate(self):
        c9 = next((t for t in self.data["teams"] if t["teamId"] == "47351"), None)
        self.assertIsNotNone(c9, "Cloud9 Kia (47351) missing")
        self.assertEqual(c9["name"], "Cloud9 Kia")
        self.assertGreaterEqual(c9["gamesCount"], 140)
        self.assertGreaterEqual(c9["bo5Count"], 10)
        self.assertGreater(c9["fractureL1"], 10.0)
        self.assertGreater(len(c9["banTargets"]), 0)
        self.assertGreater(len(c9["proofSeries"]), 0)

    def test_hard_fearless_burned_progression_in_proof_series(self):
        for t in self.data["teams"][:10]:
            for s in t["proofSeries"]:
                for g in s["games"]:
                    if g["gameNumber"] >= 2:
                        self.assertGreaterEqual(
                            len(g["burnedBefore"]),
                            10 * (g["gameNumber"] - 1),
                            f"Series {s['seriesId']} G{g['gameNumber']} missing burned champions",
                        )

    def test_script_distributions_sum_to_100(self):
        for t in self.data["teams"]:
            for phase in ("overall", "early"):
                agg = t[phase]
                self.assertIsNotNone(agg)
                total_pct = sum(agg["scripts"][sc]["pct"] for sc in SCRIPTS)
                self.assertAlmostEqual(total_pct, 100.0, delta=0.5)

    def test_bundle_size_under_2mb(self):
        size_mb = DATA_PATH.stat().st_size / (1024 * 1024)
        self.assertLess(size_mb, 2.0, f"Bundle too large for fast web load: {size_mb:.2f} MB")


if __name__ == "__main__":
    unittest.main()
