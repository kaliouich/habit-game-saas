import { prisma } from "./prisma";
import { expandDateRange, isDueOn, nextDay, prevDay, todayInTz, weekStartOf, type ISODate } from "./dates";
import { computeDayScore, deriveLoggedDates, habitsForDay, type HabitUnit, type PlannerHabit } from "./stats";
import { WHEEL_AREAS, type CardLook } from "./config";
import { canViewMonth } from "./quotas";
import type { ReminderHabit } from "./reminders";

export interface PlannerTask {
  id: string;
  title: string;
  slot: "today" | "tomorrow" | "inbox";
  done: boolean;
}

export interface PlannerHabitRow {
  id: string;
  name: string;
  emoji: string | null;
  unit: HabitUnit;
  value: number;
  target: number;
  done: boolean;
}

export interface PlannerCardRow {
  id: string;
  name: string;
  look: CardLook;
  unit: HabitUnit;
  unitLabel: string | null;
  value: number;
  target: number;
}

export interface PlannerData {
  today: ISODate;
  /** Cartes prévues aujourd'hui. */
  cards: PlannerCardRow[];
  hardDay: boolean;
  summit: { label: string; steps: number; doneToday: boolean } | null;
  /** Notes de la semaine en cours (zéros tant que rien n'est saisi). */
  wheel: number[];
  /** Semaines passées, la plus récente d'abord. */
  wheelHistory: { weekStart: string; scores: number[] }[];
  tasksDoneToday: number;
  tasks: PlannerTask[];
  habits: PlannerHabitRow[];
  hasHabits: boolean;
  /** Pour la synchro des rappels natifs. */
  reminders: ReminderHabit[];
  yesterdayScore: number;
  /** Scores des jours passés de l'année (aujourd'hui exclu), selon le plan. */
  history: Record<ISODate, number>;
}

export async function getPlannerData(user: {
  id: string;
  plan: "FREE" | "PRO";
  timezone: string;
  dayStartHour: number;
  weekStartsOn: number;
}): Promise<PlannerData> {
  const day = (d: Date) => todayInTz(user.timezone, user.dayStartHour, d);
  const today = day(new Date());
  const yesterday = prevDay(today);
  const tomorrow = nextDay(today);
  const yearStart = `${today.slice(0, 4)}-01-01`;
  // La veille du 1er janvier reste nécessaire pour « hier ».
  const from = yesterday < yearStart ? yesterday : yearStart;
  // Marge d'un jour : le fuseau du user peut précéder UTC.
  const fromInstant = new Date(`${prevDay(from)}T00:00:00Z`);

  const [habitRows, dayLogs, tasks, shields, summit, wheels] = await Promise.all([
    prisma.habit.findMany({
      where: { userId: user.id, type: "BUILD" },
      include: {
        logs: { where: { date: { gte: from } }, select: { date: true, value: true } },
        pauses: { select: { from: true, to: true } },
      },
      orderBy: { position: "asc" },
    }),
    prisma.dayLog.findMany({ where: { userId: user.id, date: { gte: from } } }),
    prisma.task.findMany({
      where: { userId: user.id, OR: [{ completedAt: null }, { completedAt: { gte: fromInstant } }] },
      orderBy: [{ position: "asc" }],
    }),
    prisma.streakShield.findMany({ where: { userId: user.id }, select: { date: true } }),
    prisma.summit.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }),
    prisma.wheelEntry.findMany({ where: { userId: user.id }, orderBy: { weekStart: "desc" }, take: 53 }),
  ]);

  const shielded = shields.map((s) => s.date);
  const habits = habitRows.map((h) => ({
    row: h,
    createdDay: day(h.createdAt),
    archivedDay: h.archivedAt ? day(h.archivedAt) : null,
    scheduleDays: h.scheduleDays,
    loggedDates: deriveLoggedDates(h.logs, h.targetValue),
    card: h.card,
    target: h.targetValue ?? 1,
    values: new Map(h.logs.map((l) => [l.date, l.value])),
    pausedDates: new Set([...h.pauses.flatMap((p) => expandDateRange(p.from, p.to)), ...shielded]),
  })) satisfies (PlannerHabit & { row: unknown })[];

  const doneByDay = new Map<ISODate, number>();
  for (const t of tasks) {
    if (!t.completedAt) continue;
    const d = day(t.completedAt);
    doneByDay.set(d, (doneByDay.get(d) ?? 0) + 1);
  }
  const logByDay = new Map(dayLogs.map((l) => [l.date, l]));

  const scoreOf = (date: ISODate) => {
    const log = logByDay.get(date);
    return computeDayScore({
      tasksDone: doneByDay.get(date) ?? 0,
      hardDay: log?.hardDay,
      ...habitsForDay(habits, date),
    });
  };

  const history: Record<ISODate, number> = {};
  const month = today.slice(0, 7);
  for (const date of expandDateRange(yearStart, yesterday)) {
    if (canViewMonth(user.plan, date.slice(0, 7), month)) history[date] = scoreOf(date);
  }

  const plannerTasks: PlannerTask[] = [];
  for (const t of tasks) {
    const done = !!t.completedAt;
    if (done && day(t.completedAt!) !== today) continue;
    const slot = done || (t.dueDate && t.dueDate <= today) ? "today" : t.dueDate === tomorrow ? "tomorrow" : t.dueDate ? null : "inbox";
    if (slot) plannerTasks.push({ id: t.id, title: t.title, slot, done });
  }

  const log = logByDay.get(today);
  const weekStart = weekStartOf(today, user.weekStartsOn === 0 ? 0 : 1);
  const active = habits.filter((h) => !h.row.archivedAt);
  const dueToday = active.filter((h) => isDueOn(h.scheduleDays, today) && !h.pausedDates.has(today));
  const regular = active.filter((h) => !h.card);
  return {
    today,
    cards: dueToday.flatMap((h) =>
      h.card
        ? [{ id: h.row.id, name: h.row.name, look: h.card, unit: h.row.unit, unitLabel: h.row.unitLabel, value: h.values.get(today) ?? 0, target: h.target }]
        : [],
    ),
    hardDay: log?.hardDay ?? false,
    summit: summit && { label: summit.label, steps: summit.days.length, doneToday: summit.days.includes(today) },
    wheel: wheels.find((w) => w.weekStart === weekStart)?.scores ?? WHEEL_AREAS.map(() => 0),
    wheelHistory: wheels
      .filter((w) => w.weekStart < weekStart && canViewMonth(user.plan, w.weekStart.slice(0, 7), month))
      .map(({ weekStart, scores }) => ({ weekStart, scores })),
    tasksDoneToday: doneByDay.get(today) ?? 0,
    tasks: plannerTasks,
    habits: dueToday
      .filter((h) => !h.card)
      .map((h) => ({
        id: h.row.id,
        name: h.row.name,
        emoji: h.row.emoji,
        unit: h.row.unit,
        value: h.row.logs.find((l) => l.date === today)?.value ?? 0,
        target: h.row.targetValue ?? 1,
        done: h.loggedDates.has(today),
      })),
    hasHabits: regular.length > 0,
    reminders: active.map(({ row }) => ({
      id: row.id,
      name: row.name,
      emoji: row.emoji,
      type: row.type,
      reminderTime: row.reminderTime,
      scheduleDays: row.scheduleDays,
    })),
    yesterdayScore: scoreOf(yesterday),
    history,
  };
}
