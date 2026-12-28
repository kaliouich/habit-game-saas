"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type HTMLAttributes, type PointerEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { FOCUS_PRESETS, PLANNER_TARGETS } from "@/lib/config";
import type { PlannerHabitRow, PlannerTask } from "@/lib/plannerData";
import type { Change } from "./Planner";
import { Object3D } from "./Object3D";
import { play } from "./sound";
import styles from "./planner.module.css";

type Commit = (change: Change) => void;

function Card({ id, title, note, wide, children }: { id: string; title: string; note?: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <section data-card={id} className={wide ? `${styles.card} ${styles.wide}` : styles.card}>
      <header>
        <h2>{title}</h2>
        <span>{note}</span>
      </header>
      {children}
    </section>
  );
}

export function TasksCard({ tasks, commit }: { tasks: PlannerTask[]; commit: Commit }) {
  const t = useTranslations("Planner.tasks");
  const [tab, setTab] = useState<"today" | "tomorrow">("today");
  const [draft, setDraft] = useState("");
  const slot = tasks.filter((x) => x.slot === tab);
  const inbox = tasks.filter((x) => x.slot === "inbox");

  return (
    <Card
      id="tasks"
      wide
      title={t("title", { count: PLANNER_TARGETS.tasks })}
      note={
        <span className={styles.segment}>
          {(["today", "tomorrow"] as const).map((k) => (
            <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)}>
              {t(k)}
            </button>
          ))}
        </span>
      }
    >
      <div className={styles.scroll}>
        <ul className={styles.checks}>
          {slot.map((x) => (
            <li key={x.id}>
              <label>
                <input type="checkbox" checked={x.done} onChange={() => commit({ type: "toggleTask", id: x.id })} />
                <span>{x.title}</span>
              </label>
            </li>
          ))}
          {slot.length === 0 && <li className={styles.muted}>{t("empty")}</li>}
        </ul>
        <form
          className={styles.add}
          onSubmit={(e) => {
            e.preventDefault();
            const title = draft.trim();
            if (!title) return;
            setDraft("");
            commit({ type: "addTask", title, slot: tab === "tomorrow" ? "tomorrow" : "inbox" });
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={140} placeholder={t("placeholder")} aria-label={t("placeholder")} />
          <button type="submit" aria-label={t("add")}>+</button>
        </form>
        <ul className={styles.inbox}>
          {inbox.map((x) => (
            <li key={x.id}>
              <span>{x.title}</span>
              <button type="button" aria-label={t("moveUp")} title={t("moveUp")} onClick={() => commit({ type: "slot", id: x.id, slot: tab })}>↑</button>
              <button type="button" aria-label={t("delete")} title={t("delete")} onClick={() => commit({ type: "deleteTask", id: x.id })}>×</button>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

/** Zone qui suit un glissement du doigt : `onMove` en direct, `onEnd` au lâcher. */
function DragArea({
  onMove,
  onEnd,
  ...props
}: Omit<HTMLAttributes<HTMLDivElement>, "onPointerMove"> & {
  onMove: (e: PointerEvent<HTMLDivElement>) => void;
  onEnd: () => void;
}) {
  return (
    <div
      {...props}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        onMove(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) onMove(e);
      }}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
    />
  );
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

export function WaterCard({ water, commit }: { water: number; commit: Commit }) {
  const t = useTranslations("Planner.water");
  const target = PLANNER_TARGETS.water;
  const [preview, setPreview] = useState<number | null>(null);
  const live = useRef<number | null>(null);
  const shown = preview ?? water;
  const [burst, setBurst] = useState(0);
  const set = (value: number) => {
    if (value > water) setBurst((n) => n + 1);
    commit({ type: "water", value: clamp(value, 0, 30) });
  };

  return (
    <Card id="water" title={t("title")} note={t("of", { value: shown, target })}>
      <DragArea
        className={styles.object}
        role="slider"
        tabIndex={0}
        aria-label={t("title")}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={shown}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") set(water + 1);
          else if (e.key === "ArrowDown") set(water - 1);
          else return;
          e.preventDefault();
        }}
        onMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            live.current = clamp(Math.round(((r.bottom - e.clientY) / r.height) * target), 0, target);
            setPreview(live.current);
          }}
        onEnd={() => {
            if (live.current !== null && live.current !== water) set(live.current);
            live.current = null;
            setPreview(null);
          }}
      >
        <Object3D kind="glass" value={shown / target} />
        {burst > 0 && (
          <span key={burst} className={styles.splash} aria-hidden>
            <b dir="ltr">+1</b>
            {Array.from({ length: 9 }, (_, i) => (
              <i key={i} style={{ left: `${30 + ((i * 17) % 42)}%`, animationDelay: `${(i % 4) * 0.06}s`, width: 5 + (i % 3) * 3, height: 5 + (i % 3) * 3 }} />
            ))}
          </span>
        )}
      </DragArea>
      <div className={styles.steps}>
        <button type="button" aria-label={t("less")} onClick={() => set(water - 1)}>−</button>
        <button type="button" onClick={() => set(water + 1)}>{t("more")}</button>
      </div>
    </Card>
  );
}

const SLEEP_MAX = 600; // l'anneau couvre 10 h sur 270°
const arc = (ratio: number) => {
  const a = ((-135 + 270 * ratio) * Math.PI) / 180;
  return [60 + 52 * Math.sin(a), 60 - 52 * Math.cos(a)] as const;
};
const arcPath = (ratio: number) => {
  const [x0, y0] = arc(0);
  const [x1, y1] = arc(ratio);
  return `M ${x0} ${y0} A 52 52 0 ${270 * ratio > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};

export function SleepCard({ minutes, commit }: { minutes: number; commit: Commit }) {
  const t = useTranslations("Planner.sleep");
  const target = PLANNER_TARGETS.sleepMinutes;
  const [preview, setPreview] = useState<number | null>(null);
  const live = useRef<number | null>(null);
  const shown = preview ?? minutes;
  const ratio = clamp(shown / SLEEP_MAX, 0, 1);
  const [hx, hy] = arc(ratio);
  const clock = `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, "0")}`;
  const set = (value: number) => commit({ type: "sleepMinutes", value: clamp(value, 0, 960) });

  return (
    <Card id="sleep" title={t("title")} note={t("goal", { hours: target / 60 })}>
      <DragArea
        className={`${styles.object} ${styles.dial}`}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={t("title")}
        aria-valuemin={0}
        aria-valuemax={SLEEP_MAX}
        aria-valuenow={shown}
        aria-valuetext={clock}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") set(minutes + 15);
          else if (e.key === "ArrowDown" || e.key === "ArrowLeft") set(minutes - 15);
          else return;
          e.preventDefault();
        }}
        onMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const angle = (Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180) / Math.PI;
            live.current = Math.round((clamp((angle + 135) / 270, 0, 1) * SLEEP_MAX) / 15) * 15;
            setPreview(live.current);
          }}
        onEnd={() => {
            if (live.current !== null && live.current !== minutes) set(live.current);
            live.current = null;
            setPreview(null);
          }}
      >
        <div className={styles.moon}>
          <Object3D kind="moon" value={shown / target} />
        </div>
        <svg viewBox="0 0 120 120" aria-hidden>
          <path d={arcPath(1)} className={styles.track} />
          {ratio > 0 && <path d={arcPath(ratio)} className={styles.progress} />}
          <circle cx={hx} cy={hy} r="7" className={styles.handle} />
        </svg>
      </DragArea>
      <p className={styles.big}>{clock}</p>
      <p className={styles.muted}>{shown >= target ? t("good") : t("hint")}</p>
    </Card>
  );
}

export function MoveCard({ minutes, commit }: { minutes: number; commit: Commit }) {
  const t = useTranslations("Planner.move");
  const target = PLANNER_TARGETS.moveMinutes;
  const [lift, setLift] = useState(0);
  const origin = useRef<number | null>(null);
  const reached = useRef(false);
  const set = (value: number) => commit({ type: "moveMinutes", value: clamp(value, 0, 600) });

  return (
    <Card id="move" title={t("title")} note={t("of", { value: minutes, target })}>
      <p className={styles.line}>{t("lift")}</p>
      <DragArea
        className={`${styles.object} ${styles.draggable}`}
        aria-hidden
        style={{ transform: `translateY(${-lift}px)` }}
        onMove={(e) => {
            origin.current ??= e.clientY;
            const next = clamp(origin.current - e.clientY, 0, 48);
            if (next >= 40) reached.current = true;
            setLift(next);
          }}
        onEnd={() => {
            if (reached.current) set(minutes + 10);
            reached.current = false;
            origin.current = null;
            setLift(0);
          }}
      >
        <Object3D kind="kettlebell" value={0} label={String(minutes)} />
      </DragArea>
      <div className={styles.steps}>
        <button type="button" aria-label={t("less")} onClick={() => set(minutes - 10)}>−</button>
        <button type="button" onClick={() => set(minutes + 10)}>{t("more")}</button>
      </div>
    </Card>
  );
}

/* La fin du tour vit dans localStorage : un rechargement ne perd pas le minuteur. */
const FOCUS_KEY = "planner.focusEnd";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
function storeEnd(end: number) {
  if (end) localStorage.setItem(FOCUS_KEY, String(end));
  else localStorage.removeItem(FOCUS_KEY);
  listeners.forEach((fn) => fn());
}

export function FocusCard({ rounds, commit, muted }: { rounds: number; commit: Commit; muted: boolean }) {
  const t = useTranslations("Planner.focus");
  const [preset, setPreset] = useState<number>(25);
  const end = useSyncExternalStore(subscribe, () => Number(localStorage.getItem(FOCUS_KEY)) || 0, () => 0);
  const [now, setNow] = useState(0);
  const left = end && now ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;

  const done = useRef(commit);
  useEffect(() => {
    done.current = commit;
  });
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (at < end) return;
      clearInterval(id);
      storeEnd(0);
      // Un minuteur oublié depuis des heures ne doit pas créditer aujourd'hui.
      if (at - end < 6 * 3_600_000) {
        done.current({ type: "focus" });
        play("win", muted);
      }
    };
    const id = setInterval(tick, 500);
    tick();
    return () => clearInterval(id);
  }, [end, muted]);

  const target = PLANNER_TARGETS.focusRounds;
  return (
    <Card id="focus" title={t("title")} note={t("of", { value: rounds, target })}>
      <button
        type="button"
        className={`${styles.object} ${styles.press}`}
        aria-label={t("start", { minutes: preset })}
        onClick={() => {
          play("tick", muted);
          setNow(Date.now());
          storeEnd(Date.now() + preset * 60_000);
        }}
      >
        <Object3D kind="button" value={end ? 1 : 0} />
      </button>
      <div className={styles.dashes} aria-hidden>
        {Array.from({ length: target }, (_, i) => (
          <i key={i} data-on={i < rounds} />
        ))}
      </div>
      <div className={styles.presets} dir="ltr">
        {FOCUS_PRESETS.map((m) => (
          <button key={m} type="button" aria-pressed={preset === m} onClick={() => setPreset(m)}>
            {m}
          </button>
        ))}
      </div>
      {end > 0 && (
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={t("title")} onKeyDown={(e) => e.key === "Escape" && storeEnd(0)}>
          <p dir="ltr">
            {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
          </p>
          <span>{t("running")}</span>
          <button type="button" autoFocus onClick={() => storeEnd(0)}>
            {t("stop")}
          </button>
        </div>
      )}
    </Card>
  );
}

export function HabitsCard({ habits, hasHabits, commit }: { habits: PlannerHabitRow[]; hasHabits: boolean; commit: Commit }) {
  const t = useTranslations("Planner.habits");
  return (
    <Card id="habits" title={t("title")} note={<Link href="/app?view=grid">{t("edit")}</Link>}>
      <ul className={`${styles.checks} ${styles.scroll}`}>
        {habits.map((h) => (
          <li key={h.id}>
            <label>
              <input
                type="checkbox"
                checked={h.done}
                onChange={() => commit({ type: "habit", id: h.id, value: h.done ? 0 : h.target })}
              />
              <span>
                {h.emoji} {h.name}
                {h.unit !== "TIMES" && (
                  <small dir="ltr">
                    {" "}
                    {h.value}/{h.target}
                  </small>
                )}
              </span>
            </label>
          </li>
        ))}
        {habits.length === 0 && <li className={styles.muted}>{hasHabits ? t("rest") : t("none")}</li>}
      </ul>
    </Card>
  );
}
