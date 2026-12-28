"use client";

import Link from "next/link";
import { useEffect, useOptimistic, useRef, useState, useSyncExternalStore, useTransition, type CSSProperties } from "react";
import { useLocale, useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { APP_NAME } from "@/lib/config";
import { nextDay } from "@/lib/dates";
import { computeDayScore } from "@/lib/stats";
import type { PlannerData } from "@/lib/plannerData";
import { setDayValue, addFocusRound, setTaskSlot } from "@/lib/actions/planner";
import { createTask, deleteTask, toggleTaskComplete } from "@/lib/actions/tasks";
import { setLogValue, toggleLog } from "@/lib/actions/logs";
import { Object3D } from "./Object3D";
import { FocusCard, HabitsCard, MoveCard, SleepCard, TasksCard, WaterCard } from "./cards";
import { YearStrip, YearView } from "./Year";
import { play } from "./sound";
import styles from "./planner.module.css";

export type Change =
  | { type: "water" | "sleepMinutes" | "moveMinutes"; value: number }
  | { type: "focus" }
  | { type: "toggleTask"; id: string }
  | { type: "slot"; id: string; slot: "today" | "tomorrow" | "inbox" }
  | { type: "deleteTask"; id: string }
  | { type: "addTask"; title: string; slot: "tomorrow" | "inbox" }
  | { type: "habit"; id: string; value: number };

function reduce(data: PlannerData, c: Change): PlannerData {
  switch (c.type) {
    case "focus":
      return { ...data, focusRounds: data.focusRounds + 1 };
    case "toggleTask": {
      const task = data.tasks.find((t) => t.id === c.id);
      if (!task) return data;
      return {
        ...data,
        tasksDoneToday: data.tasksDoneToday + (task.done ? -1 : 1),
        tasks: data.tasks.map((t) => (t.id === c.id ? { ...t, done: !t.done, slot: "today" } : t)),
      };
    }
    case "slot":
      return { ...data, tasks: data.tasks.map((t) => (t.id === c.id ? { ...t, slot: c.slot } : t)) };
    case "deleteTask":
      return { ...data, tasks: data.tasks.filter((t) => t.id !== c.id) };
    case "addTask":
      return { ...data, tasks: [...data.tasks, { id: `tmp-${data.tasks.length}`, title: c.title, slot: c.slot, done: false }] };
    case "habit":
      return {
        ...data,
        habits: data.habits.map((h) => (h.id === c.id ? { ...h, value: c.value, done: c.value >= h.target } : h)),
      };
    default:
      return { ...data, [c.type]: c.value };
  }
}

const MUTE_KEY = "planner.muted";
const muteListeners = new Set<() => void>();
const subscribeMute = (fn: () => void) => {
  muteListeners.add(fn);
  return () => muteListeners.delete(fn);
};

export function Planner({ data }: { data: PlannerData }) {
  const t = useTranslations("Planner");
  const locale = useLocale();
  const [state, apply] = useOptimistic(data, reduce);
  const [, startTransition] = useTransition();
  const [view, setView] = useState<"today" | "year">("today");
  const [toast, setToast] = useState<{ text: string; confetti: boolean } | null>(null);
  const muted = useSyncExternalStore(subscribeMute, () => localStorage.getItem(MUTE_KEY) === "1", () => false);

  const score = computeDayScore({
    tasksDone: state.tasksDoneToday,
    focusRounds: state.focusRounds,
    sleepMinutes: state.sleepMinutes,
    water: state.water,
    moveMinutes: state.moveMinutes,
    habitsDue: state.habits.length,
    habitsDone: state.habits.filter((h) => h.done).length,
    hasHabits: state.hasHabits,
  });
  const yesterday = state.yesterdayScore;

  // Fête seulement au franchissement, pas au chargement d'une journée déjà gagnée.
  const previous = useRef(score);
  useEffect(() => {
    const before = previous.current;
    previous.current = score;
    let next: typeof toast = null;
    if (score === 100 && before < 100) next = { text: t("toastFull"), confetti: true };
    else if (yesterday > 0 && score > yesterday && before <= yesterday) next = { text: t("toastPassed"), confetti: false };
    if (!next) return;
    setToast(next);
    play("win", muted);
  }, [score, yesterday, muted, t]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  function commit(change: Change) {
    play(change.type === "water" ? "drop" : change.type === "moveMinutes" ? "lift" : "tick", muted);
    startTransition(async () => {
      apply(change);
      switch (change.type) {
        case "focus":
          await addFocusRound();
          break;
        case "toggleTask":
          await toggleTaskComplete({ taskId: change.id });
          break;
        case "slot":
          await setTaskSlot({ taskId: change.id, slot: change.slot });
          break;
        case "deleteTask":
          await deleteTask({ taskId: change.id });
          break;
        case "addTask":
          await createTask({ title: change.title, dueDate: change.slot === "tomorrow" ? nextDay(state.today) : null });
          break;
        case "habit": {
          const habit = state.habits.find((h) => h.id === change.id);
          if (!habit) break;
          if (habit.unit === "TIMES") await toggleLog({ habitId: change.id, date: state.today });
          else await setLogValue({ habitId: change.id, date: state.today, value: change.value });
          break;
        }
        default:
          await setDayValue({ field: change.type, value: change.value });
      }
    });
  }

  const headline = score === 100 ? "full" : score === 0 ? "night" : yesterday > 0 && score > yesterday ? "ahead" : "rising";
  const sub =
    score === 100 ? t("sub.full") : yesterday > score ? t("sub.toBeat", { points: yesterday - score + 1 }) : t(`sub.${headline}`);
  const dateLabel = new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${state.today}T12:00:00Z`));
  const year = state.today.slice(0, 4);

  return (
    <div className={styles.planner} dir={locale === "ar" ? "rtl" : "ltr"} data-full={score === 100}>
      <header className={styles.top}>
        <span className={styles.brand}>
          {APP_NAME}
          <span>.</span>
        </span>
        <nav className={styles.tabs}>
          <button type="button" aria-pressed={view === "today"} onClick={() => setView("today")}>
            {t("tabs.today")}
          </button>
          <Link href="/app?view=grid">{t("tabs.habits")}</Link>
          <button type="button" aria-pressed={view === "year"} onClick={() => setView("year")}>
            {year}
          </button>
        </nav>
        <div className={styles.tools}>
          <LanguageSwitcher className={styles.lang} compact />
          <button
            type="button"
            aria-pressed={!muted}
            aria-label={t("sound")}
            onClick={() => {
              localStorage.setItem(MUTE_KEY, muted ? "0" : "1");
              muteListeners.forEach((fn) => fn());
            }}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        </div>
      </header>

      {view === "year" ? (
        <YearView today={state.today} history={state.history} score={score} />
      ) : (
        <>
          <section className={styles.hero} style={{ "--score": score / 100 } as CSSProperties}>
            <div className={styles.rays} aria-hidden />
            {yesterday > 0 && (
              <div className={styles.ghost} style={{ "--score": yesterday / 100 } as CSSProperties}>
                <span>{t("yesterday", { score: yesterday })}</span>
              </div>
            )}
            <div className={styles.sun} role="img" aria-label={t("scoreLabel", { score })}>
              {score}
            </div>
            <div className={styles.mountain}>
              <Object3D kind="mountain" />
            </div>
            <div className={styles.headline}>
              <p>{dateLabel}</p>
              <h1>{t(`headline.${headline}`)}</h1>
              <p>{sub}</p>
            </div>
          </section>

          <div className={styles.cards}>
            <TasksCard tasks={state.tasks} commit={commit} />
            <WaterCard water={state.water} commit={commit} />
            <SleepCard minutes={state.sleepMinutes} commit={commit} />
            <MoveCard minutes={state.moveMinutes} commit={commit} />
            <FocusCard rounds={state.focusRounds} commit={commit} muted={muted} />
            <HabitsCard habits={state.habits} hasHabits={state.hasHabits} commit={commit} />
          </div>

          <YearStrip today={state.today} history={state.history} score={score} />
        </>
      )}

      {toast && (
        <>
          <p className={styles.toast} role="status">
            {toast.text}
          </p>
          {toast.confetti && (
            <div className={styles.confetti} aria-hidden>
              {Array.from({ length: 60 }, (_, i) => (
                <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 12) * 0.12}s` }} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
