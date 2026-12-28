/**
 * TOUTES les formules du dashboard (PLAN.md §5). Fonctions pures, unit-testées.
 * Aucun composant ne recalcule quoi que ce soit : il consomme `MonthStats`.
 */
import {
  isDueOn,
  countDueDays,
  type ISODate,
  type MonthKey,
  type WeekGroup,
  monthDays,
  weeksOf,
  prevDay,
  monthOf,
} from "./dates";
import { CARD_CONFIG, CARD_LOOKS, PLANNER_POINTS, PLANNER_TARGETS, RANKS, type CardLook } from "./config";

export type HabitUnit = "TIMES" | "MINUTES" | "HOURS" | "COUNT" | "STEPS" | "KM" | "CALORIES";

export interface HabitWithLogs {
  id: string;
  name: string;
  emoji: string | null;
  type: "BUILD" | "QUIT";
  goal: number | null; // null = auto (nb de jours du mois)
  position: number;
  /** Jours dont la valeur atteint la cible — peut contenir des dates hors mois
   *  (utilisées pour les streaks). Dérivé via `deriveLoggedDates`, jamais
   *  recalculé ailleurs. */
  loggedDates: Set<ISODate>;
  /** Jours en pause / vacation mode (Pro) — n'entrent ni ne cassent un streak. */
  pausedDates?: Set<ISODate>;
  /** Jours prévus (0=dim..6=sam) — vide/absent = tous les jours. Les autres jours
   *  se comportent comme une pause pour les séries, sortent du dénominateur de
   *  la progression quotidienne et du but mensuel par défaut. */
  scheduleDays?: number[];
  /** Rappel "HH:MM" (notification locale de l'app native) — non utilisé par les formules. */
  reminderTime?: string | null;
  /** Tags libres (Pro) — non utilisés par les formules ci-dessous, portés pour l'UI. */
  tags?: string[];
  /** QUIT uniquement (Phase 2 roadmap) — début de l'abstinence en cours. */
  quitStartedAt?: Date | null;
  /** Phase 1 roadmap — non utilisés par les formules ci-dessous, portés pour l'UI. */
  unit?: HabitUnit;
  targetValue?: number | null;
  unitLabel?: string | null;
  /** Valeur brute par jour (même hors `loggedDates`, ex. 6250/10000 pas — un
   *  jour incomplet reste affiché avec sa progression). */
  logValues?: Map<ISODate, number>;
  card?: CardLook | null;
}

export interface HabitAnalysis {
  habitId: string;
  name: string;
  emoji: string | null;
  goal: number;
  actual: number;
  left: number;
  pct: number; // 0..1
}

export interface HabitStreak {
  habitId: string;
  current: number;
  best: number;
  /** Force de l'habitude, 0..1 (voir `habitStrength`). */
  strength: number;
}

export interface MonthStats {
  month: MonthKey;
  days: ReturnType<typeof monthDays>;
  weeks: WeekGroup[];
  /** % par jour (0..1), null pour les jours futurs (V4). */
  dailyProgress: (number | null)[];
  /** % par semaine calendaire (V5). */
  weeklyProgress: { label: string; pct: number | null }[];
  goalTotal: number; // V6
  completedTotal: number; // V6
  leftTotal: number; // V6
  overallPct: number; // V7 (0..1)
  analysis: HabitAnalysis[]; // V8, ordre = position sidebar
  top10: HabitAnalysis[]; // V9
  streaks: Map<string, HabitStreak>; // B1
  perfectDays: Set<ISODate>; // B5
  moodByDate: Map<ISODate, number>; // V10
  motivationByDate: Map<ISODate, number>; // second métrique, parallèle à mood
}

/**
 * Phase 1 roadmap (socle quantifié). `HabitLog.value` remplace l'ancien
 * `completed: Boolean` — TIMES vaut toujours 1 (comme `completed: true`),
 * les autres unités stockent la valeur du jour (ex. 6250 pas). Un jour
 * "compte" (rejoint `loggedDates`, donc les streaks/analysis/badges) dès que
 * sa valeur atteint la cible. Règle écrite ICI UNIQUEMENT (convention n°4) :
 * ni data.ts ni un composant ne doivent réimplémenter ce seuil.
 */
export function deriveLoggedDates(logs: { date: ISODate; value: number }[], targetValue: number | null): Set<ISODate> {
  const target = targetValue ?? 1; // défaut TIMES : un log = un jour fait
  return new Set(logs.filter((l) => l.value >= target).map((l) => l.date));
}

/**
 * Série en cours : jours consécutifs cochés en remontant depuis `today` (ou hier
 * si today pas coché). `paused` (vacation mode, Pro) : les jours dans cet
 * ensemble sont traversés sans compter ET sans casser la série. Un jour où
 * l'habitude n'est pas prévue (`scheduleDays`) est traité exactement pareil.
 */
export function currentStreak(
  logged: Set<ISODate>,
  today: ISODate,
  paused: Set<ISODate> = new Set(),
  scheduleDays?: readonly number[],
): number {
  const skip = (d: ISODate) => paused.has(d) || !isDueOn(scheduleDays, d);
  let cursor = logged.has(today) ? today : prevDay(today);
  let count = 0;
  while (logged.has(cursor) || skip(cursor)) {
    if (logged.has(cursor)) count++;
    cursor = prevDay(cursor);
  }
  return count;
}

/**
 * Force d'une habitude (0..1) : moyenne mobile exponentielle sur les jours
 * prévus. Contrairement à la série, un jour raté après des semaines de
 * régularité ne remet pas tout à zéro — le score baisse un peu puis remonte.
 * Les jours en pause ou hors planning sont ignorés (ni points, ni pénalité) ;
 * aujourd'hui ne pénalise pas tant qu'il n'est pas coché. La demi-vie vaut
 * ~14 occurrences pour une habitude quotidienne, moins si elle est hebdomadaire
 * (chaque occurrence pèse alors plus lourd).
 */
export function habitStrength(
  logged: Set<ISODate>,
  today: ISODate,
  paused: Set<ISODate> = new Set(),
  scheduleDays?: readonly number[],
): number {
  if (logged.size === 0) return 0;
  let first: ISODate | null = null;
  for (const d of logged) if (d <= today && (first === null || d < first)) first = d;
  if (first === null) return 0;

  const dueDaysPerWeek = !scheduleDays || scheduleDays.length === 0 ? 7 : new Set(scheduleDays).size;
  const halfLife = Math.max(4, 14 * (dueDaysPerWeek / 7));
  const keep = Math.pow(0.5, 1 / halfLife);

  // Remonte de today vers la première coche (bornée à ~2 ans), puis rejoue dans l'ordre.
  const days: ISODate[] = [];
  let cursor = today;
  for (let i = 0; i < 730; i++) {
    days.push(cursor);
    if (cursor <= first) break;
    cursor = prevDay(cursor);
  }
  let score = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    const d = days[i];
    if (paused.has(d) || !isDueOn(scheduleDays, d)) continue;
    const done = logged.has(d);
    if (d === today && !done) continue;
    score = score * keep + (done ? 1 - keep : 0);
  }
  return Math.min(1, Math.max(0, score));
}

/** Vrai si `date` ouvre une série : en remontant à travers les jours ignorés
 *  (pause / non prévus), on ne retombe pas sur un jour coché. Borné pour ne
 *  jamais boucler si tout l'historique est ignoré. */
function isChainStart(date: ISODate, logged: Set<ISODate>, skip: (d: ISODate) => boolean): boolean {
  let cursor = prevDay(date);
  for (let i = 0; i < 1200 && !logged.has(cursor) && skip(cursor); i++) cursor = prevDay(cursor);
  return !logged.has(cursor);
}

/** Record absolu de jours consécutifs (mêmes règles de pause que currentStreak). */
export function bestStreak(
  logged: Set<ISODate>,
  paused: Set<ISODate> = new Set(),
  scheduleDays?: readonly number[],
): number {
  const skip = (d: ISODate) => paused.has(d) || !isDueOn(scheduleDays, d);
  let best = 0;
  for (const date of logged) {
    if (!isChainStart(date, logged, skip)) continue;
    let len = 0;
    let cursor = date;
    while (logged.has(cursor) || skip(cursor)) {
      if (logged.has(cursor)) len++;
      const y = Number(cursor.slice(0, 4));
      const m = Number(cursor.slice(5, 7));
      const d = Number(cursor.slice(8, 10));
      const t = new Date(Date.UTC(y, m - 1, d + 1));
      cursor = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}-${String(t.getUTCDate()).padStart(2, "0")}`;
    }
    if (len > best) best = len;
  }
  return best;
}

export function computeMonthStats(params: {
  month: MonthKey;
  habits: HabitWithLogs[];
  moods: { date: ISODate; value: number | null; motivation?: number | null }[];
  today: ISODate;
  weekStartsOn?: 0 | 1;
  locale?: string;
}): MonthStats {
  const { month, habits, moods, today, weekStartsOn = 1, locale = "en" } = params;
  const days = monthDays(month, locale);
  const weeks = weeksOf(month, weekStartsOn, locale);
  const habitCount = habits.length;

  const inMonth = (d: ISODate) => monthOf(d) === month;
  const isPastOrToday = (d: ISODate) => d <= today;

  // V4 — Daily Progress
  const dailyProgress = days.map((day) => {
    if (!isPastOrToday(day.date) || habitCount === 0) return null;
    // Seules les habitudes prévues ce jour-là comptent au dénominateur : un
    // jour de repos d'une habitude M/Me/V ne doit pas faire chuter la barre.
    let due = 0;
    let done = 0;
    for (const h of habits) {
      if (!isDueOn(h.scheduleDays, day.date)) continue;
      due++;
      if (h.loggedDates.has(day.date)) done++;
    }
    return due === 0 ? null : done / due;
  });

  // V5 — Weekly Progress (moyenne des jours écoulés de la semaine)
  const weeklyProgress = weeks.map((w) => {
    const vals = w.days
      .map((d) => dailyProgress[d.dayNum - 1])
      .filter((v): v is number => v !== null);
    return { label: w.label, pct: vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null };
  });

  // V8 — Analysis par habitude
  const analysis: HabitAnalysis[] = habits.map((h) => {
    const goal = h.goal ?? countDueDays(h.scheduleDays, days.map((d) => d.date));
    let actual = 0;
    for (const d of h.loggedDates) if (inMonth(d)) actual++;
    const left = Math.max(0, goal - actual);
    return {
      habitId: h.id,
      name: h.name,
      emoji: h.emoji,
      goal,
      actual,
      left,
      pct: goal > 0 ? Math.min(1, actual / goal) : 0,
    };
  });

  // V6 + V7 — totaux et % global
  const goalTotal = analysis.reduce((a, x) => a + x.goal, 0);
  const completedTotal = analysis.reduce((a, x) => a + x.actual, 0);
  const leftTotal = Math.max(0, goalTotal - completedTotal);
  const overallPct = goalTotal > 0 ? completedTotal / goalTotal : 0;

  // V9 — Top 10
  const top10 = [...analysis].sort((a, b) => b.pct - a.pct || a.name.localeCompare(b.name)).slice(0, 10);

  // B1 — Streaks (utilisent les logs hors mois si fournis, pauses = Sprint 6)
  const streaks = new Map<string, HabitStreak>();
  for (const h of habits) {
    streaks.set(h.id, {
      habitId: h.id,
      current: currentStreak(h.loggedDates, today, h.pausedDates, h.scheduleDays),
      best: bestStreak(h.loggedDates, h.pausedDates, h.scheduleDays),
      strength: habitStrength(h.loggedDates, today, h.pausedDates, h.scheduleDays),
    });
  }

  // B5 — Perfect days
  const perfectDays = new Set<ISODate>();
  days.forEach((day, i) => {
    if (dailyProgress[i] === 1) perfectDays.add(day.date);
  });

  // V10 — Mood (+ motivation, seconde métrique parallèle)
  const moodByDate = new Map<ISODate, number>();
  const motivationByDate = new Map<ISODate, number>();
  for (const m of moods) {
    if (!inMonth(m.date)) continue;
    if (m.value !== null) moodByDate.set(m.date, m.value);
    if (m.motivation != null) motivationByDate.set(m.date, m.motivation);
  }

  return {
    month,
    days,
    weeks,
    dailyProgress,
    weeklyProgress,
    goalTotal,
    completedTotal,
    leftTotal,
    overallPct,
    analysis,
    top10,
    streaks,
    perfectDays,
    moodByDate,
    motivationByDate,
  };
}

export interface QuitStreak {
  /** ms écoulées depuis `quitStartedAt` — le client fait ensuite ticker localement. */
  currentMs: number;
  /** ms du plus long intervalle jamais tenu, rechute en cours comprise si elle
   *  dépasse déjà les intervalles passés (motivant, et cohérent avec la façon
   *  dont currentStreak/bestStreak traitent déjà la série en cours ailleurs). */
  bestMs: number;
  relapseCount: number;
}

/**
 * Phase 2 roadmap — QUIT n'est plus une case à cocher mais un chronomètre
 * depuis la dernière rechute. `relapses` = dates de rechute triées ou non
 * (triées ici), bornées par la création de l'habitude et l'instant présent.
 */
export function computeQuitStreak(habitCreatedAt: Date, relapses: Date[], now: Date): QuitStreak {
  const sorted = [...relapses].sort((a, b) => a.getTime() - b.getTime());
  const boundaries = [habitCreatedAt, ...sorted, now];
  let bestMs = 0;
  for (let i = 1; i < boundaries.length; i++) {
    const gap = boundaries[i].getTime() - boundaries[i - 1].getTime();
    if (gap > bestMs) bestMs = gap;
  }
  const lastBoundary = sorted.length > 0 ? sorted[sorted.length - 1] : habitCreatedAt;
  return {
    currentMs: now.getTime() - lastBoundary.getTime(),
    bestMs,
    relapseCount: sorted.length,
  };
}

export interface WeeklyRecap {
  completed: number;
  goal: number;
  pct: number; // 0..1
  daysActive: number; // jours des 7 derniers où au moins une habitude a été cochée
  bestStreakHabit: { name: string; emoji: string | null; streak: number } | null;
}

/**
 * Récap glissant des 7 derniers jours (peut chevaucher deux mois) — utilisé par
 * le pipeline d'email hebdomadaire (Sprint 5), indépendant de `computeMonthStats`.
 */
export function computeWeeklyRecap(habits: HabitWithLogs[], today: ISODate): WeeklyRecap {
  const last7: ISODate[] = [];
  let cursor = today;
  for (let i = 0; i < 7; i++) {
    last7.push(cursor);
    cursor = prevDay(cursor);
  }

  let completed = 0;
  let daysActive = 0;
  let goal = 0;
  for (const day of last7) {
    let any = false;
    for (const h of habits) {
      const due = isDueOn(h.scheduleDays, day);
      if (due) goal++;
      if (h.loggedDates.has(day)) {
        if (due) completed++;
        any = true;
      }
    }
    if (any) daysActive++;
  }

  let bestStreakHabit: WeeklyRecap["bestStreakHabit"] = null;
  for (const h of habits) {
    const streak = currentStreak(h.loggedDates, today, h.pausedDates, h.scheduleDays);
    if (streak > 0 && (!bestStreakHabit || streak > bestStreakHabit.streak)) {
      bestStreakHabit = { name: h.name, emoji: h.emoji, streak };
    }
  }

  return { completed, goal, pct: goal > 0 ? completed / goal : 0, daysActive, bestStreakHabit };
}

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  description: string;
  /** FREE voit les badges "free", PRO voit tout (Sprint 6 — monétisation). */
  tier: "free" | "pro";
}

const STREAK_THRESHOLDS = [
  { days: 100, emoji: "💎", key: "streak100", tier: "pro" as const },
  { days: 30, emoji: "🔥", key: "streak30", tier: "pro" as const },
  { days: 7, emoji: "🔥", key: "streak7", tier: "free" as const },
];

/** next-intl `useTranslations`/`getTranslations` renvoient une fonction de
 *  cette forme — pas d'import direct de next-intl ici (lib/stats.ts est du
 *  pur calcul, testé sans provider React) : le composant appelant passe la
 *  sienne. */
export type Translator = (key: string, params?: Record<string, string | number>) => string;

/**
 * Badges dérivés de `MonthStats` + de l'historique complet des habitudes —
 * rien n'est stocké en base (règle projet : aucune duplication des stats),
 * tout est recalculé à l'affichage. B1/B5 (Sprint 5) + badges lifetime (Sprint 6).
 */
export function computeBadges(stats: MonthStats, habits: { loggedDates: Set<ISODate> }[], t: Translator): Badge[] {
  const badges: Badge[] = [];

  // Perfect week(s) : toutes les semaines entièrement écoulées à 100% (un jour
  // futur ou incomplet exclut naturellement la semaine, via perfectDays).
  const perfectWeeks = stats.weeks.filter((w) => w.days.every((d) => stats.perfectDays.has(d.date)));
  if (perfectWeeks.length > 0) {
    badges.push({
      id: "perfect_week",
      emoji: "🏅",
      title:
        perfectWeeks.length === 1
          ? t("perfectWeek")
          : t("perfectWeeks", { count: perfectWeeks.length }),
      description: t("perfectWeekDesc"),
      tier: "pro",
    });
  }

  // Perfect days (seuil pour éviter le bruit en tout début de mois)
  if (stats.perfectDays.size >= 3) {
    badges.push({
      id: "perfect_days",
      emoji: "🌟",
      title: t("perfectDays", { count: stats.perfectDays.size }),
      description: t("perfectDaysDesc"),
      tier: "free",
    });
  }

  // Mois parfait
  if (stats.goalTotal > 0 && stats.completedTotal === stats.goalTotal) {
    badges.push({
      id: "full_month",
      emoji: "👑",
      title: t("perfectMonth"),
      description: t("perfectMonthDesc"),
      tier: "pro",
    });
  }

  // Streaks par habitude — un seul badge (le plus haut palier atteint) par habitude
  for (const analysis of stats.analysis) {
    const streak = stats.streaks.get(analysis.habitId);
    if (!streak) continue;
    const tier = STREAK_THRESHOLDS.find((th) => streak.current >= th.days);
    if (tier) {
      badges.push({
        id: `streak_${analysis.habitId}`,
        emoji: tier.emoji,
        title: `${t(tier.key)} — ${analysis.name}`,
        description: t("streakDesc", { count: streak.current }),
        tier: tier.tier,
      });
    }
  }

  // Lifetime — utilisent `habits[].loggedDates` (historique complet, pas juste le mois affiché).
  const totalTicks = habits.reduce((sum, h) => sum + h.loggedDates.size, 0);
  if (totalTicks >= 100) {
    badges.push({
      id: "century",
      emoji: "💯",
      title: t("century"),
      description: t("centuryDesc", { count: totalTicks }),
      tier: "pro",
    });
  }

  const everBest = habits.reduce((best, h) => Math.max(best, bestStreak(h.loggedDates)), 0);
  if (everBest >= 60) {
    badges.push({
      id: "dedication",
      emoji: "🏔",
      title: t("dedication"),
      description: t("dedicationDesc", { count: everBest }),
      tier: "pro",
    });
  }

  return badges;
}

export type PctTone = "danger" | "warning" | "success";

/**
 * Midnight rebuild (plan design, phase 1) — mappe un pourcentage vers une
 * couleur sémantique (rouge/ambre/vert) au lieu d'une barre neutre. C'est
 * cette règle, écrite une seule fois ici, que consomment l'Analysis table et
 * les futurs anneaux par jour — jamais recalculée côté composant.
 */
export function pctTone(pct: number): PctTone {
  if (pct < 0.4) return "danger";
  if (pct < 0.75) return "warning";
  return "success";
}

export interface Rank {
  key: string;
  label: string;
  emblem: string;
  minLevel: number;
}

export interface LifetimeProgress {
  xp: number;
  level: number;
  xpIntoLevel: number;
  xpForNextLevel: number;
  rank: Rank;
  /** Prochain rang à atteindre — null quand le rang max est déjà tenu. */
  nextRank: Rank | null;
}

const XP_PER_TICK = 10;
const XP_PER_LEVEL = 500;

/** Rang le plus élevé dont `minLevel` est atteint. */
export function rankForLevel(level: number): Rank {
  let current: Rank = RANKS[0];
  for (const r of RANKS) {
    if (level >= r.minLevel) current = r;
  }
  return current;
}

function nextRankForLevel(level: number): Rank | null {
  return RANKS.find((r) => r.minLevel > level) ?? null;
}

/**
 * XP et niveau dérivés du nombre total de logs, toutes habitudes et tous mois
 * confondus — pas de compteur persisté (mêmes raisons que les badges : un
 * compteur incrémental pourrait diverger si un log est supprimé/une habitude
 * archivée, alors que `loggedDates.size` ne peut jamais être faux).
 */
export function computeLifetimeProgress(habits: { loggedDates: Set<ISODate> }[]): LifetimeProgress {
  const totalTicks = habits.reduce((sum, h) => sum + h.loggedDates.size, 0);
  const xp = totalTicks * XP_PER_TICK;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  return {
    xp,
    level,
    xpIntoLevel: xp % XP_PER_LEVEL,
    xpForNextLevel: XP_PER_LEVEL,
    rank: rankForLevel(level),
    nextRank: nextRankForLevel(level),
  };
}

/* ─── Planner : score du jour sur 100 ─────────────────────────────────────── */

export interface DayScoreInput {
  tasksDone: number;
  /** Cartes prévues ce jour-là, avec leur avancement de 0 à 1. */
  cards: readonly { look: CardLook; ratio: number }[];
  habitsDone: number;
  /** Habitudes prévues ce jour-là (hors cartes et pauses). */
  habitsDue: number;
  /** Faux tant que le compte n'a aucune habitude : les points restent à gagner. */
  hasHabits: boolean;
  /** Jour difficile : la moitié du travail vaut une journée entière. */
  hardDay?: boolean;
}

/** Tâches : 30 points. Les 70 autres vont aux visuels présents (deux cartes du même
 *  visuel se partagent son poids) et aux habitudes : retirer une carte répartit ses
 *  points sur le reste. Un jour de repos donne les points d'habitudes. */
export function computeDayScore(d: DayScoreInput): number {
  const part = (done: number, target: number) => Math.min(Math.max(done / target, 0), 1);
  const habits = d.habitsDue > 0 ? part(d.habitsDone, d.habitsDue) : d.hasHabits ? 1 : 0;
  const active = d.tasksDone > 0 || d.habitsDone > 0 || d.cards.some((c) => c.ratio > 0);
  // Sans aucune action, un jour de repos vaut 0 : rien n'a été joué.
  if (!active) return 0;

  let weight: number = PLANNER_POINTS.habits;
  let earned = habits * PLANNER_POINTS.habits;
  for (const look of CARD_LOOKS) {
    const ratios = d.cards.filter((c) => c.look === look).map((c) => part(c.ratio, 1));
    if (ratios.length === 0) continue;
    weight += CARD_CONFIG[look].points;
    earned += (ratios.reduce((a, b) => a + b, 0) / ratios.length) * CARD_CONFIG[look].points;
  }
  const total = part(d.tasksDone, PLANNER_TARGETS.tasks) * PLANNER_POINTS.tasks + (earned / weight) * PLANNER_POINTS.rest;
  return Math.round(d.hardDay ? Math.min(total * 2, 100) : total);
}

export interface PlannerHabit {
  createdDay: ISODate;
  archivedDay: ISODate | null;
  scheduleDays?: readonly number[];
  loggedDates: Set<ISODate>;
  pausedDates?: Set<ISODate>;
  /** Carte du planner : comptée à part, avec sa valeur du jour. */
  card?: CardLook | null;
  target?: number;
  values?: Map<ISODate, number>;
}

/** Habitudes qui comptent pour le score d'un jour donné. Une habitude existe à
 *  partir de sa création (ou d'un jour coché antérieur) jusqu'à son archivage. */
export function habitsForDay(habits: readonly PlannerHabit[], date: ISODate) {
  let due = 0;
  let done = 0;
  let has = false;
  const cards: { look: CardLook; ratio: number }[] = [];
  for (const h of habits) {
    if (h.archivedDay && date >= h.archivedDay) continue;
    if (date < h.createdDay && !h.loggedDates.has(date) && !h.values?.has(date)) continue;
    if (h.card) {
      if (isDueOn(h.scheduleDays, date) && !h.pausedDates?.has(date)) {
        cards.push({ look: h.card, ratio: Math.min((h.values?.get(date) ?? 0) / (h.target || 1), 1) });
      }
      continue;
    }
    has = true;
    if (!isDueOn(h.scheduleDays, date) || h.pausedDates?.has(date)) continue;
    due++;
    if (h.loggedDates.has(date)) done++;
  }
  return { habitsDue: due, habitsDone: done, hasHabits: has, cards };
}
