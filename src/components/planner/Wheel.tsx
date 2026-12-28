"use client";

import { useRef, useState, type PointerEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { WHEEL_AREAS, WHEEL_MAX } from "@/lib/config";
import type { PlannerData } from "@/lib/plannerData";
import type { Change } from "./Planner";
import styles from "./planner.module.css";

const SLICE = 360 / WHEEL_AREAS.length;
const INNER = 24;
const OUTER = 100;
const radius = (v: number) => INNER + (v / WHEEL_MAX) * (OUTER - INNER);
const point = (r: number, deg: number) => {
  const a = (deg * Math.PI) / 180;
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`;
};
const sector = (r: number, i: number) =>
  `M 0 0 L ${point(r, i * SLICE)} A ${r} ${r} 0 0 1 ${point(r, (i + 1) * SLICE)} Z`;
const sum = (scores: number[]) => scores.reduce((a, b) => a + b, 0);

/** Roue de la vie : on tire chaque part de 0 à 10, le centre affiche le total.
 *  Les pointillés rappellent la saisie précédente. */
export function Wheel({
  scores,
  history,
  commit,
}: {
  scores: PlannerData["wheel"];
  history: PlannerData["wheelHistory"];
  commit: (c: Change) => void;
}) {
  const t = useTranslations("Planner.wheel");
  const locale = useLocale();
  const [draft, setDraft] = useState<number[] | null>(null);
  const live = useRef<{ index: number; scores: number[] } | null>(null);
  const shown = draft ?? scores;
  const previous = history[0]?.scores;
  const total = sum(shown);
  const lowest = WHEEL_AREAS.map((area, i) => ({ area, value: shown[i] }))
    .sort((a, b) => a.value - b.value)
    .slice(0, 2);
  const date = new Intl.DateTimeFormat(locale === "ar" ? "ar-u-nu-latn" : locale, { day: "numeric", month: "short", timeZone: "UTC" });

  function drag(e: PointerEvent<SVGSVGElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * 210 - 105;
    const y = ((e.clientY - box.top) / box.height) * 210 - 105;
    const angle = ((Math.atan2(x, -y) * 180) / Math.PI + 360) % 360;
    // La part saisie au premier contact reste la même pendant tout le geste.
    const index = live.current?.index ?? Math.floor(angle / SLICE);
    const next = [...(live.current?.scores ?? shown)];
    next[index] = Math.round(Math.min(Math.max((Math.hypot(x, y) - INNER) / (OUTER - INNER), 0), 1) * WHEEL_MAX);
    live.current = { index, scores: next };
    setDraft(next);
  }

  function release() {
    const next = live.current?.scores ?? draft;
    live.current = null;
    setDraft(null);
    if (next && next.join() !== scores.join()) commit({ type: "wheel", scores: next });
  }

  return (
    <section className={styles.life}>
      <div className={styles.panel}>
        <h1>{t("title")}</h1>
        <p className={styles.muted}>{t("hint")}</p>
        <svg
          viewBox="-105 -105 210 210"
          className={styles.wheel}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag(e);
          }}
          onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && drag(e)}
          onPointerUp={release}
          onPointerCancel={release}
          aria-hidden
        >
          {WHEEL_AREAS.map((area, i) => (
            <g key={area.key}>
              <path d={sector(OUTER, i)} className={styles.slot} />
              {shown[i] > 0 && <path d={sector(radius(shown[i]), i)} data-tone={i % 4} className={styles.slice} />}
              {previous && previous[i] > 0 && (
                <path
                  d={`M ${point(radius(previous[i]), i * SLICE)} A ${radius(previous[i])} ${radius(previous[i])} 0 0 1 ${point(radius(previous[i]), (i + 1) * SLICE)}`}
                  className={styles.previous}
                />
              )}
              <text
                x={point(84, (i + 0.5) * SLICE).split(" ")[0]}
                y={point(84, (i + 0.5) * SLICE).split(" ")[1]}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {area.emoji}
              </text>
            </g>
          ))}
          <circle r={INNER} fill="#fff" />
          <text className={styles.total} textAnchor="middle" dominantBaseline="central">{total}</text>
        </svg>
      </div>

      <div className={styles.panel}>
        <ul className={styles.ranges}>
          {WHEEL_AREAS.map((area, i) => (
            <li key={area.key}>
              <label>
                <span>{area.emoji} {t(`areas.${area.key}`)}</span>
                <input
                  type="range"
                  min={0}
                  max={WHEEL_MAX}
                  value={shown[i]}
                  onChange={(e) => setDraft(shown.map((v, j) => (j === i ? Number(e.target.value) : v)))}
                  onPointerUp={release}
                  onKeyUp={release}
                  onBlur={release}
                />
                <b>{shown[i]}</b>
              </label>
            </li>
          ))}
        </ul>
        {total > 0 && (
          <p className={styles.lowest}>
            {t("lowest")} <b>{lowest.map((l) => `${l.area.emoji} ${t(`areas.${l.area.key}`)}`).join(" · ")}</b>
          </p>
        )}
        {history.length > 0 && (
          <>
            <h2>{t("history")}</h2>
            <ul className={styles.weeks}>
              {history.slice(0, 8).map((w) => (
                <li key={w.weekStart}>
                  <span>{date.format(new Date(`${w.weekStart}T12:00:00Z`))}</span>
                  <b dir="ltr">{sum(w.scores)}/{WHEEL_AREAS.length * WHEEL_MAX}</b>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
