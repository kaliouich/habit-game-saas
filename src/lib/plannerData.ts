import { prisma } from "./prisma";
import { expandDateRange, isDueOn, nextDay, prevDay, todayInTz, type ISODate } from "./dates";
import { computeDayScore, deriveLoggedDates, habitsForDay, type HabitUnit, type PlannerHabit } from "./stats";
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

export interface PlannerData {
  today: ISODate;
  water: number;
  sleepMinutes: number;
  moveMinutes: number;
  focusRounds: number;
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

  const [habitRows, dayLogs, tasks, shields] = await Promise.all([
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
  ]);

  const shielded = shields.map((s) => s.date);
  const habits = habitRows.map((h) => ({
    row: h,
    createdDay: day(h.createdAt),
    archivedDay: h.archivedAt ? day(h.archivedAt) : null,
    scheduleDays: h.scheduleDays,
    loggedDates: deriveLoggedDates(h.logs, h.targetValue),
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
      focusRounds: log?.focusRounds ?? 0,
      sleepMinutes: log?.sleepMinutes ?? 0,
      water: log?.water ?? 0,
      moveMinutes: log?.moveMinutes ?? 0,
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
  const active = habits.filter((h) => !h.row.archivedAt);
  return {
    today,
    water: log?.water ?? 0,
    sleepMinutes: log?.sleepMinutes ?? 0,
    moveMinutes: log?.moveMinutes ?? 0,
    focusRounds: log?.focusRounds ?? 0,
    tasksDoneToday: doneByDay.get(today) ?? 0,
    tasks: plannerTasks,
    habits: active
      .filter((h) => isDueOn(h.scheduleDays, today) && !h.pausedDates.has(today))
      .map((h) => ({
        id: h.row.id,
        name: h.row.name,
        emoji: h.row.emoji,
        unit: h.row.unit,
        value: h.row.logs.find((l) => l.date === today)?.value ?? 0,
        target: h.row.targetValue ?? 1,
        done: h.loggedDates.has(today),
      })),
    hasHabits: active.length > 0,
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
