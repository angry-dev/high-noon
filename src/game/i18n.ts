// UI text in English and Korean.
export type Lang = "en" | "ko";

const en = {
  you: "You",
  bot: "Bot",
  duelRound: (d: number, r: number) => `Duel ${d} · Round ${r}`,
  thinking: "He's thinking…",
  decided: "He's decided",
  load: "Load",
  fire: "Fire",
  cover: "Cover",
  keyFire: "Click / F",
  hint: "R · Click · Space",
  vs: "vs",
  act: { load: "LOAD", shoot: "FIRE", cover: "COVER", none: "FROZE" },
  duel: (n: number) => `Duel ${n}`,
  finalDuel: "Final duel",
  hesDown: "He's down",
  youreHit: "You're hit",
  standoff: "Standoff",
  waitForIt: "Wait for it…",
  draw: "DRAW!",
  bothMissed: "Both missed",
  backToIt: "Back to it",
  tooEarly: "You drew too early",
  yourDraw: (ms: number) => `Your draw: ${ms} ms`,
  tooSlow: "Too slow",
  heDucked: "He ducked your shot",
  coverHeld: "Your cover held",
  tag: "Read your opponent. Choose at the same time. Only one walks away.",
  rules: [
    ["Load", "+1 bullet (max 3)"],
    ["Fire", "Hits unless they take cover"],
    ["Cover", "Blocks a shot"],
  ],
  note: "Both fire at once → <b>DRAW!</b> Aim and click first. One hit ends a duel. Best of 3.<br>Watch his gun hand — it may give him away. Or not.",
  start: "Start duel",
  small: "Prototype · you vs bot",
  victory: "Victory",
  defeat: "Defeat",
  wonBy: (a: number, b: number) => `You won ${a}–${b}. The town is yours.`,
  lostBy: (a: number, b: number) => `He won ${a}–${b}. Dust yourself off.`,
  again: "Duel again",
  locked: "LOCKED",
  noAmmo: "No ammo",
  full: "Full",
};

export type Dict = typeof en;

const ko: Dict = {
  you: "나",
  bot: "봇",
  duelRound: (d, r) => `결투 ${d} · 라운드 ${r}`,
  thinking: "상대가 고민 중…",
  decided: "상대가 결정했다",
  load: "장전",
  fire: "사격",
  cover: "엄폐",
  keyFire: "클릭 / F",
  hint: "R · 클릭 · Space",
  vs: "vs",
  act: { load: "장전", shoot: "사격", cover: "엄폐", none: "얼어붙음" },
  duel: (n) => `결투 ${n}`,
  finalDuel: "마지막 결투",
  hesDown: "쓰러뜨렸다",
  youreHit: "총에 맞았다",
  standoff: "대치",
  waitForIt: "신호를 기다려라…",
  draw: "DRAW!",
  bothMissed: "둘 다 빗나갔다",
  backToIt: "다시 대치",
  tooEarly: "너무 일찍 뽑았다",
  yourDraw: (ms) => `반응 속도: ${ms}ms`,
  tooSlow: "너무 느렸다",
  heDucked: "상대가 피했다",
  coverHeld: "엄폐 성공",
  tag: "상대의 수를 읽고, 동시에 행동하라. 살아남는 건 한 명뿐.",
  rules: [
    ["장전", "탄 +1 (최대 3발)"],
    ["사격", "엄폐하지 않으면 명중"],
    ["엄폐", "총알을 막는다"],
  ],
  note: "둘 다 쏘면 → <b>DRAW!</b> 신호 후 먼저 조준해 맞히는 쪽이 승리. 한 방이면 끝, 3판 2선승.<br>상대의 총 쥔 손을 보라. 속내가 드러날 수도, 속임수일 수도 있다.",
  start: "결투 시작",
  small: "프로토타입 · 봇과 대결",
  victory: "승리",
  defeat: "패배",
  wonBy: (a, b) => `${a}:${b} 승리. 이 마을은 이제 당신 것이다.`,
  lostBy: (a, b) => `${a}:${b} 패배. 먼지 털고 다시 일어서라.`,
  again: "다시 결투",
  locked: "확정",
  noAmmo: "탄 없음",
  full: "가득 참",
};

export const STRINGS: Record<Lang, Dict> = { en, ko };

export function initialLang(): Lang {
  try {
    const saved = localStorage.getItem("hn-lang");
    if (saved === "en" || saved === "ko") return saved;
  } catch {}
  return navigator.language?.toLowerCase().startsWith("ko") ? "ko" : "en";
}

export function saveLang(l: Lang) {
  try {
    localStorage.setItem("hn-lang", l);
  } catch {}
}
