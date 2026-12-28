"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type HTMLAttributes, type PointerEvent, type ReactNode, createContext, useContext } from "react";
import { useTranslations } from "next-intl";
import { FOCUS_PRESETS, PLANNER_TARGETS, habitUnitConfig } from "@/lib/config";
import type { PlannerHabitRow, PlannerTask } from "@/lib/plannerData";
import type { Change } from "./Planner";
import { Object3D } from "./Object3D";
import { play } from "./sound";
import { CardForm } from "./CardForm";
import type { PlannerCardRow } from "@/lib/plannerData";
import styles from "./planner.module.css";

type Commit = (change: Change) => void;

/** Fourni autour des cartes modifiables : ajoute le bouton « ⋯ ». */
const EditCard = createContext<(() => void) | null>(null);

function Card({ id, title, note, wide, children }: { id: string; title: string; note?: ReactNode; wide?: boolean; children: ReactNode }) {
  const edit = useContext(EditCard);
  const t = useTranslations("Planner.card");
  return (
    <section data-card={id} className={wide ? `${styles.card} ${styles.wide}` : styles.card}>
      <header>
        <h2>{title}</h2>
        <span>{note}</span>
        {edit && (
          <button type="button" className={styles.more} onClick={edit} aria-label={`${t("edit")} — ${title}`} title={t("edit")}>
            ⋯
          </button>
        )}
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
  vertical,
  accept,
  ...props
}: Omit<HTMLAttributes<HTMLDivElement>, "onPointerMove"> & {
  onMove: (e: PointerEvent<HTMLDivElement>) => void;
  onEnd: () => void;
  /** Seul un glissé vertical saisit : l'horizontal fait tourner l'objet. */
  vertical?: boolean;
  /** Refuse la saisie selon le point de départ (le reste fait tourner). */
  accept?: (e: PointerEvent<HTMLDivElement>) => boolean;
}) {
  const start = useRef<{ x: number; y: number; taken: boolean | null } | null>(null);
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const from = start.current;
    if (!from) return;
    if (from.taken === null) {
      const dx = Math.abs(e.clientX - from.x);
      const dy = Math.abs(e.clientY - from.y);
      if (Math.max(dx, dy) < 8) return;
      from.taken = dy > dx;
    }
    if (from.taken) onMove(e);
  };
  const end = () => {
    start.current = null;
    onEnd();
  };

  return (
    <div
      {...props}
      onPointerDown={(e) => {
        if (accept && !accept(e)) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY, taken: vertical ? null : true };
        move(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    />
  );
}

const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

interface LookProps {
  card: PlannerCardRow;
  commit: Commit;
  muted: boolean;
}

/** Une carte par habitude à visuel : le visuel choisit la manipulation. */
export function LookCard(props: LookProps) {
  const [editing, setEditing] = useState(false);
  const Look = { GLASS: GlassCard, MOON: MoonCard, KETTLEBELL: WeightCard, BUTTON: ButtonCard }[props.card.look];
  if (editing) return <CardForm card={props.card} onClose={() => setEditing(false)} />;
  return (
    <EditCard.Provider value={() => setEditing(true)}>
      <Look {...props} />
    </EditCard.Provider>
  );
}

function useLook({ card, commit }: LookProps) {
  const t = useTranslations("Planner");
  const tu = useTranslations("Dashboard.addHabit.units");
  const set = (value: number) => commit({ type: "habit", id: card.id, value: clamp(Math.round(value * 100) / 100, 0, 1_000_000) });
  const unit = card.unit === "COUNT" ? (card.unitLabel ?? "") : habitUnitConfig(card.unit).suffix || tu(card.unit);
  return { t, set, note: (value: number) => t("card.of", { value, target: card.target, unit }).trim() };
}

function GlassCard(props: LookProps) {
  const { card } = props;
  const { t, set, note } = useLook(props);
  const { value, target } = card;
  const [preview, setPreview] = useState<number | null>(null);
  const live = useRef<number | null>(null);
  const shown = preview ?? value;
  const [burst, setBurst] = useState(0);
  const change = (next: number) => {
    if (next > value) setBurst((n) => n + 1);
    set(next);
  };

  return (
    <Card id={card.id} title={card.name} note={note(shown)}>
      <DragArea
        className={styles.object}
        role="slider"
        tabIndex={0}
        aria-label={card.name}
        aria-valuemin={0}
        aria-valuemax={target}
        aria-valuenow={shown}
        vertical
        onKeyDown={(e) => {
          if (e.key === "ArrowUp") change(value + 1);
          else if (e.key === "ArrowDown") change(value - 1);
          else return;
          e.preventDefault();
        }}
        onMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          live.current = clamp(Math.round(((r.bottom - e.clientY) / r.height) * target), 0, target);
          setPreview(live.current);
        }}
        onEnd={() => {
          if (live.current !== null && live.current !== value) change(live.current);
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
        <button type="button" aria-label={t("card.less")} onClick={() => change(value - 1)}>−</button>
        <button type="button" aria-label={`${t("card.more")} — ${card.name}`} onClick={() => change(value + 1)}>+1</button>
      </div>
    </Card>
  );
}

const arc = (ratio: number) => {
  const a = ((-135 + 270 * ratio) * Math.PI) / 180;
  return [60 + 52 * Math.sin(a), 60 - 52 * Math.cos(a)] as const;
};
const arcPath = (ratio: number) => {
  const [x0, y0] = arc(0);
  const [x1, y1] = arc(ratio);
  return `M ${x0} ${y0} A 52 52 0 ${270 * ratio > 180 ? 1 : 0} 1 ${x1} ${y1}`;
};
const hours = (minutes: number) => `${Math.floor(minutes / 60)}:${String(Math.round(minutes % 60)).padStart(2, "0")}`;

function MoonCard(props: LookProps) {
  const { card } = props;
  const { t, set } = useLook(props);
  const { value, target } = card;
  // L'anneau couvre au moins 10 h sur 270°, plus si l'objectif le dépasse.
  const max = Math.max(600, Math.ceil((target * 1.25) / 60) * 60);
  const [preview, setPreview] = useState<number | null>(null);
  const live = useRef<number | null>(null);
  const shown = preview ?? value;
  const ratio = clamp(shown / max, 0, 1);
  const [hx, hy] = arc(ratio);
  const change = (next: number) => set(Math.min(next, 1440));

  return (
    <Card id={card.id} title={card.name} note={t("sleep.goal", { hours: Math.round((target / 60) * 10) / 10 })}>
      <DragArea
        className={`${styles.object} ${styles.dial}`}
        dir="ltr"
        role="slider"
        tabIndex={0}
        aria-label={card.name}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={shown}
        aria-valuetext={hours(shown)}
        // Sur l'anneau on règle l'heure ; au centre on fait tourner la lune.
        accept={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const ring = (Math.min(r.width, r.height) * 52) / 120;
          return Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2) > ring * 0.7;
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowUp" || e.key === "ArrowRight") change(value + 15);
          else if (e.key === "ArrowDown" || e.key === "ArrowLeft") change(value - 15);
          else return;
          e.preventDefault();
        }}
        onMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const angle = (Math.atan2(e.clientX - r.left - r.width / 2, -(e.clientY - r.top - r.height / 2)) * 180) / Math.PI;
          live.current = Math.round((clamp((angle + 135) / 270, 0, 1) * max) / 15) * 15;
          setPreview(live.current);
        }}
        onEnd={() => {
          if (live.current !== null && live.current !== value) change(live.current);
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
      <p className={styles.big}>{hours(shown)}</p>
      <p className={styles.muted}>{shown >= target ? t("sleep.good") : t("sleep.hint")}</p>
    </Card>
  );
}

function WeightCard(props: LookProps) {
  const { card } = props;
  const { t, set, note } = useLook(props);
  const { value } = card;
  const step = card.unit === "MINUTES" ? 10 : habitUnitConfig(card.unit).step;
  const [lift, setLift] = useState(0);
  const origin = useRef<number | null>(null);
  const reached = useRef(false);

  return (
    <Card id={card.id} title={card.name} note={note(value)}>
      <p className={styles.line}>{t("move.lift")}</p>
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
          if (reached.current) set(value + step);
          reached.current = false;
          origin.current = null;
          setLift(0);
        }}
      >
        <Object3D kind="kettlebell" value={0} label={String(value)} />
      </DragArea>
      <div className={styles.steps}>
        <button type="button" aria-label={t("card.less")} onClick={() => set(value - step)}>−</button>
        <button type="button" aria-label={`${t("card.more")} — ${card.name}`} onClick={() => set(value + step)}>+{step}</button>
      </div>
    </Card>
  );
}

/* La fin du tour vit dans localStorage : un rechargement ne perd pas le minuteur. */
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
function storeEnd(key: string, end: number) {
  if (end) localStorage.setItem(key, String(end));
  else localStorage.removeItem(key);
  listeners.forEach((fn) => fn());
}

function ButtonCard(props: LookProps) {
  const { card, commit, muted } = props;
  const { t, note } = useLook(props);
  const focusKey = `planner.focusEnd.${card.id}`;
  const [preset, setPreset] = useState<number>(25);
  const end = useSyncExternalStore(subscribe, () => Number(localStorage.getItem(focusKey)) || 0, () => 0);
  const [now, setNow] = useState(0);
  const left = end && now ? Math.max(0, Math.ceil((end - now) / 1000)) : 0;

  const done = useRef(() => {});
  useEffect(() => {
    done.current = () => commit({ type: "habit", id: card.id, value: card.value + 1 });
  });
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      const at = Date.now();
      setNow(at);
      if (at < end) return;
      clearInterval(id);
      storeEnd(focusKey, 0);
      // Un minuteur oublié depuis des heures ne doit pas créditer aujourd'hui.
      if (at - end < 6 * 3_600_000) {
        done.current();
        play("win", muted);
      }
    };
    const id = setInterval(tick, 500);
    tick();
    return () => clearInterval(id);
  }, [end, muted, focusKey]);

  return (
    <Card id={card.id} title={card.name} note={note(card.value)}>
      <button
        type="button"
        className={`${styles.object} ${styles.press}`}
        aria-label={t("focus.start", { minutes: preset })}
        onClick={() => {
          play("tick", muted);
          setNow(Date.now());
          storeEnd(focusKey, Date.now() + preset * 60_000);
        }}
      >
        <Object3D kind="button" value={end ? 1 : 0} />
      </button>
      <div className={styles.dashes} aria-hidden>
        {Array.from({ length: Math.min(card.target, 12) }, (_, i) => (
          <i key={i} data-on={i < card.value} />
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
        <div className={styles.overlay} role="dialog" aria-modal="true" aria-label={card.name} onKeyDown={(e) => e.key === "Escape" && storeEnd(focusKey, 0)}>
          <p dir="ltr">
            {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
          </p>
          <span>{t("focus.running")}</span>
          <button type="button" autoFocus onClick={() => storeEnd(focusKey, 0)}>
            {t("focus.stop")}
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
