import type { ScriptKey } from "../types";

const DDRAGON_VER = "15.20.1";

const SPECIAL_IDS: Record<string, string> = {
  "Wukong": "MonkeyKing",
  "Cho'Gath": "Chogath",
  "Kai'Sa": "Kaisa",
  "Kha'Zix": "Khazix",
  "Vel'Koz": "Velkoz",
  "Kog'Maw": "KogMaw",
  "Rek'Sai": "RekSai",
  "Bel'Veth": "Belveth",
  "K'Sante": "KSante",
  "LeBlanc": "Leblanc",
  "Dr. Mundo": "DrMundo",
  "Jarvan IV": "JarvanIV",
  "Lee Sin": "LeeSin",
  "Master Yi": "MasterYi",
  "Miss Fortune": "MissFortune",
  "Nunu & Willump": "Nunu",
  "Renata Glasc": "Renata",
  "Tahm Kench": "TahmKench",
  "Twisted Fate": "TwistedFate",
  "Xin Zhao": "XinZhao",
  "Aurelion Sol": "AurelionSol",
};

export function champIconUrl(name: string): string {
  const mapped =
    SPECIAL_IDS[name] || name.replace(/[^A-Za-z0-9]/g, "");
  return `https://ddragon.leagueoflegends.com/cdn/${DDRAGON_VER}/img/champion/${mapped}.png`;
}

export const SCRIPT_META: Record<
  ScriptKey,
  { label: string; short: string; color: string; desc: string; counterCall: string }
> = {
  TOPSIDE_SNOWBALL: {
    label: "Topside Snowball",
    short: "TOPSIDE",
    color: "#009EE0",
    desc: "Top Scuttler (3:30) → Voidgrubs (6:00) → Top plates + high Forward%",
    counterCall:
      "Cross-map Bot Scuttler & 5:00 Drake, trade bot plates, and ward top river entrance at 2:55 to blunt Herald/Grub snowball.",
  },
  BOT_DRAKE_STACK: {
    label: "Bot-Drake Stack",
    short: "BOT-DRAKE",
    color: "#146B43",
    desc: "Bot Scuttler → Early Drakes → Bot plates & soul-point tempo",
    counterCall:
      "Draft push-prio mid/top, secure 6:00 Voidgrubs uncontested, and force top-side dive before 10:00 to break their dragon setup.",
  },
  MID_SKIRMISH_TEMPO: {
    label: "Mid Skirmish Tempo",
    short: "MID-TEMPO",
    color: "#D9381E",
    desc: "Aggressive Forward% (>35%) → Mid plates & early river skirmishes",
    counterCall:
      "Deny mid-jungle engage carriers, concede first river skirmish cleanly, and punish overextended mid wave states after level 6.",
  },
  SCALE_CONCEDE: {
    label: "Scale & Concede",
    short: "SCALE",
    color: "#4A4A46",
    desc: "Low Forward% (<26.5%) → Concedes early plates/objectives for late flips",
    counterCall:
      "Stack 6 Voidgrubs + early Rift Herald to crack outer towers before 14:00 and choke Baron vision before their 2-item spike.",
  },
};

export const SCRIPT_ORDER: ScriptKey[] = [
  "TOPSIDE_SNOWBALL",
  "BOT_DRAKE_STACK",
  "MID_SKIRMISH_TEMPO",
  "SCALE_CONCEDE",
];
