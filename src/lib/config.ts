/** Nom produit — jamais hardcodé ailleurs (AGENTS.md règle 8). */
export const APP_NAME = "Habitcade";

export const PLAN_LIMITS = {
  FREE: { maxHabits: 5, historyMonths: 0 }, // 0 = mois courant uniquement
  PRO: { maxHabits: Infinity, historyMonths: Infinity },
} as const;

/**
 * Thèmes du board (Midnight rebuild). L'ancienne famille "encre" (papier
 * clair désaturé, 8 skins) est retirée — remplacée par une seule base sombre
 * partagée (navy profond, voir .dashboard dans globals.css) déclinée en 6
 * paires check/accent. "midnight" reste la clé gratuite pour ne pas casser
 * les valeurs déjà stockées côté user (resolveBoardSkin retombe dessus de
 * toute façon pour toute clé inconnue, donc aucune migration n'est requise).
 *
 * Palettes tirées des réalisations du skill « hero mockups » : fond (ground),
 * coche, encre d'accent, puis les teintes claires des cases et des filets.
 * La coche porte une marque blanche : garder au moins 3:1 avec le blanc.
 */
export const BOARD_SKINS = [
  { key: "midnight", label: "Glacier", ground: null, on: null, check: "#e4002b", accent: "#0b1a2a", sunk: null, line: null, tier: "free" },
  { key: "graphite", label: "Graphite", ground: "#d9dbde", on: "#17181b", check: "#d7141f", accent: "#17181b", sunk: "#f0f1f2", line: "#d6d8dc", tier: "pro" },
  { key: "vermilion", label: "Vermilion", ground: "#12352c", on: "#f6f1e4", check: "#d93a1c", accent: "#12352c", sunk: "#f6f1e4", line: "#e4dccb", tier: "pro" },
  { key: "blush", label: "Blush", ground: "#f6b8cc", on: "#54071f", check: "#2a7d14", accent: "#54071f", sunk: "#fdeef3", line: "#f0cfda", tier: "pro" },
  { key: "mango", label: "Mango", ground: "#ee4b12", on: "#ffffff", check: "#0b5b40", accent: "#a8320a", sunk: "#f8f0df", line: "#ecdfc2", tier: "pro" },
  { key: "lavender", label: "Lavender", ground: "#7a5450", on: "#f8eefa", check: "#7c55b8", accent: "#3d2527", sunk: "#f3ecf7", line: "#e2d5ea", tier: "pro" },
  { key: "gold", label: "Gold", ground: "#4f3b22", on: "#f8f0de", check: "#99630c", accent: "#3a2a14", sunk: "#f8f0de", line: "#ecdcb8", tier: "pro" },
  { key: "night", label: "Night", ground: "#101a36", on: "#f6efe6", check: "#e0203a", accent: "#101a36", sunk: "#edf0f8", line: "#d3daec", tier: "pro" },
  { key: "pine", label: "Pine", ground: "#0d3b3a", on: "#f6f1e4", check: "#d63f1e", accent: "#0d3b3a", sunk: "#eaf3f0", line: "#c9ded8", tier: "pro" },
] as const;

export type BoardSkinKey = (typeof BOARD_SKINS)[number]["key"];

/** Thème imposé au plan Free (et repli pour toute valeur inconnue en base). */
export const DEFAULT_BOARD_SKIN: BoardSkinKey = "midnight";

/**
 * Thème réellement appliqué au rendu. Couvre deux cas que la valeur brute en
 * base ne couvre pas :
 *  - clé héritée d'une ancienne version (arcade, riso, …) → repli ;
 *  - utilisateur Pro repassé en Free → on force le thème gratuit sans toucher
 *    à sa préférence, qu'il retrouvera s'il se réabonne.
 */
/** Variables CSS d'un thème ; le thème gratuit garde le ciel du site. */
export function boardSkinVars(key: BoardSkinKey): Record<string, string> {
  const s = BOARD_SKINS.find((x) => x.key === key) ?? BOARD_SKINS[0];
  return {
    "--check": s.check,
    "--accent": s.accent,
    "--planner-ink": s.accent,
    ...(s.ground && { "--ground": s.ground, "--sunk": s.sunk, "--grid-line": s.line }),
  };
}

/** Habille toute la partie connectée ; vide pour le thème gratuit. */
export function boardThemeCss(key: BoardSkinKey): string {
  const s = BOARD_SKINS.find((x) => x.key === key);
  if (!s?.ground) return "";
  const vars = {
    "--ground": s.ground,
    "--on-ground": s.on,
    "--check": s.check,
    "--brand": s.check,
    "--accent": s.accent,
    "--planner-ink": s.accent,
    "--sunk": s.sunk,
    "--grid-line": s.line,
  };
  return `:root{${Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(";")}}`;
}

export function resolveBoardSkin(stored: string, plan: "FREE" | "PRO"): BoardSkinKey {
  const skin = BOARD_SKINS.find((s) => s.key === stored);
  if (!skin) return DEFAULT_BOARD_SKIN;
  if (skin.tier === "pro" && plan !== "PRO") return DEFAULT_BOARD_SKIN;
  return skin.key;
}

/**
 * Don libre (Sprint 6) — one-off, hors abonnement Pro. Les presets ne sont que
 * des raccourcis d'UI : le montant réel est libre, borné par MIN/MAX et
 * revalidé côté serveur (actions/billing.ts). MIN ≥ 1 € couvre le minimum
 * Stripe (0,50 €) ; MAX borne les fautes de frappe (200 au lieu de 20).
 */
export const DONATION_PRESETS = [3, 5, 10, 25] as const;
export const DONATION_MIN = 1;
export const DONATION_MAX = 500;

/**
 * Rangs guerriers dérivés du niveau (XP) — purement cosmétique et calculé à
 * l'affichage, comme les badges : rien à persister, donc rien à désynchroniser.
 */
export const RANKS = [
  { key: "recruit", label: "Recruit", emblem: "🗡️", minLevel: 1 },
  { key: "squire", label: "Squire", emblem: "🛡️", minLevel: 3 },
  { key: "warrior", label: "Warrior", emblem: "⚔️", minLevel: 6 },
  { key: "knight", label: "Knight", emblem: "🏹", minLevel: 10 },
  { key: "champion", label: "Champion", emblem: "🏆", minLevel: 16 },
  { key: "warlord", label: "Warlord", emblem: "👑", minLevel: 25 },
  { key: "legend", label: "Legend", emblem: "🐉", minLevel: 40 },
] as const;

/**
 * Streak Shields (Sprint 7) — un jour manqué est absorbé au lieu de casser la
 * série. Mécanique Duolingo « streak freeze » : -21 % de churn sur les users à
 * risque. Recharge au 1er du mois, quota selon le plan.
 */
export const SHIELDS_PER_MONTH = { FREE: 1, PRO: 3 } as const;

/**
 * Durée maximale d'une pause (vacation mode), bornes incluses.
 * Sans cette borne, une pause 1970 → 2999 rendait toute série définitivement
 * incassable — la mécanique de jeu entière contournée en un seul appel — et
 * faisait expanser des milliers de dates par habitude à chaque rendu du
 * dashboard. 90 jours couvre très largement le cas d'usage réel (congés).
 */
export const MAX_PAUSE_DAYS = 90;

export const MOODS = [
  { value: 1, emoji: "😞", label: "Awful" },
  { value: 2, emoji: "😕", label: "Bad" },
  { value: 3, emoji: "😐", label: "Okay" },
  { value: 4, emoji: "🙂", label: "Good" },
  { value: 5, emoji: "😄", label: "Great" },
] as const;

/** Seconde métrique de bien-être, parallèle à MOODS — même forme, échelle
 *  1..5, mais un jeu d'icônes distinct pour rester lisible côte à côte. */
export const MOTIVATIONS = [
  { value: 1, emoji: "😴", label: "Drained" },
  { value: 2, emoji: "😐", label: "Low" },
  { value: 3, emoji: "🙂", label: "Okay" },
  { value: 4, emoji: "💪", label: "Motivated" },
  { value: 5, emoji: "🔥", label: "Fired up" },
] as const;

/**
 * Phase 1 roadmap (socle quantifié). TIMES reste la case à cocher classique
 * (pas d'input supplémentaire) ; les autres unités affichent un stepper dans
 * la grille (DayValueCell) — `step` = incrément par clic, `defaultTarget` =
 * cible pré-remplie à la création (l'utilisateur peut l'ajuster).
 */
export const HABIT_UNITS = [
  { key: "TIMES", label: "Check", suffix: "", step: 1, defaultTarget: 1 },
  { key: "COUNT", label: "Count", suffix: "", step: 1, defaultTarget: 1 },
  { key: "MINUTES", label: "Minutes", suffix: "min", step: 5, defaultTarget: 30 },
  { key: "HOURS", label: "Hours", suffix: "h", step: 0.5, defaultTarget: 1 },
  { key: "STEPS", label: "Steps", suffix: "steps", step: 1000, defaultTarget: 10000 },
  { key: "KM", label: "Kilometers", suffix: "km", step: 1, defaultTarget: 5 },
  { key: "CALORIES", label: "Calories", suffix: "cal", step: 100, defaultTarget: 500 },
] as const;

export type HabitUnitKey = (typeof HABIT_UNITS)[number]["key"];

export function habitUnitConfig(key: string): (typeof HABIT_UNITS)[number] {
  return HABIT_UNITS.find((u) => u.key === key) ?? HABIT_UNITS[0];
}

/** Planner : objectifs d'une journée et barème sur 100 (voir computeDayScore). */
export const PLANNER_TARGETS = { tasks: 3 } as const;
/** Les tâches valent 30 ; les 70 restants se partagent entre les visuels présents et les habitudes. */
export const PLANNER_POINTS = { tasks: 30, rest: 70, habits: 15 } as const;

export const CARD_LOOKS = ["GLASS", "MOON", "KETTLEBELL", "BUTTON"] as const;
export type CardLook = (typeof CARD_LOOKS)[number];
/** `units[0]` = unité par défaut ; `points` = poids dans le score ; `key` = messages Planner.<key>. */
export const CARD_CONFIG = {
  GLASS: { key: "water", emoji: "💧", units: ["COUNT"], target: 8, points: 10 },
  MOON: { key: "sleep", emoji: "🌙", units: ["MINUTES"], target: 480, points: 15 },
  KETTLEBELL: { key: "move", emoji: "🏋️", units: ["MINUTES", "COUNT", "STEPS", "KM", "CALORIES"], target: 30, points: 10 },
  BUTTON: { key: "focus", emoji: "🎯", units: ["COUNT"], target: 4, points: 20 },
} as const satisfies Record<CardLook, { key: string; emoji: string; units: readonly HabitUnitKey[]; target: number; points: number }>;
/** Cartes hors quota : elles ne prennent pas la place d'une habitude. */
export const FREE_CARDS = 4;
export const FOCUS_PRESETS = [15, 25, 45] as const;
export const SUMMIT_STEPS = 7;
export const WHEEL_MAX = 10;
export const WHEEL_AREAS = [
  { key: "health", emoji: "💪" },
  { key: "mind", emoji: "🧠" },
  { key: "money", emoji: "💰" },
  { key: "work", emoji: "💼" },
  { key: "home", emoji: "🏠" },
  { key: "family", emoji: "👪" },
  { key: "love", emoji: "❤️" },
  { key: "fun", emoji: "🎲" },
] as const;
