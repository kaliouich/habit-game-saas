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
 * Les valeurs doivent rester synchro avec les blocs .dashboard[data-skin=…]
 * de globals.css — ici ce sont les pastilles du picker, là-bas le rendu réel.
 */
export const BOARD_SKINS = [
  // ── Gratuit : imposé à tout le monde sur le plan Free ──
  { key: "midnight", label: "Summit", check: "#e4002b", accent: "#0d0d0d", tier: "free" },

  // ── Pro ──
  { key: "aurora", label: "Aurora", check: "#007a66", accent: "#1b62a8", tier: "pro" },
  { key: "ember", label: "Ember", check: "#a14f00", accent: "#c4001f", tier: "pro" },
  { key: "orchid", label: "Orchid", check: "#7c3aad", accent: "#b4246e", tier: "pro" },
  { key: "lime", label: "Lime", check: "#2c741c", accent: "#007a66", tier: "pro" },
  { key: "crimson", label: "Cobalt", check: "#1d3a8a", accent: "#c4001f", tier: "pro" },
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
