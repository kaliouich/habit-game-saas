"use client";

import { useLocale, useTranslations } from "next-intl";
import { expandDateRange } from "@/lib/dates";
import styles from "./planner.module.css";

interface YearProps {
  today: string;
  history: Record<string, number>;
  score: number;
}

function useYear({ today, history, score }: YearProps) {
  const year = today.slice(0, 4);
  const days = expandDateRange(`${year}-01-01`, `${year}-12-31`);
  return {
    year,
    days,
    left: days.filter((d) => d > today).length,
    scoreOf: (d: string) => (d === today ? score : (history[d] ?? 0)),
  };
}

/** Une barre par jour, haute comme le score. */
export function YearStrip(props: YearProps) {
  const t = useTranslations("Planner.year");
  const { year, days, left, scoreOf } = useYear(props);
  return (
    <section className={styles.strip}>
      <div>
        <strong>{year}</strong>
        <span>{t("left", { days: left })}</span>
      </div>
      <svg viewBox={`0 0 ${days.length * 3} 40`} preserveAspectRatio="none" role="img" aria-label={t("chart")}>
        {days.map((d, i) => {
          const s = scoreOf(d);
          const h = s ? Math.max(3, (s / 100) * 40) : 2;
          return <rect key={d} x={i * 3} y={40 - h} width="2" height={h} data-on={s > 0} />;
        })}
      </svg>
    </section>
  );
}

export function YearView(props: YearProps) {
  const t = useTranslations("Planner.year");
  const locale = useLocale();
  const { year, days, left, scoreOf } = useYear(props);
  const month = new Intl.DateTimeFormat(locale, { month: "long", timeZone: "UTC" });

  return (
    <section className={styles.year}>
      <h1>{year}</h1>
      <p>{t("left", { days: left })}</p>
      {Array.from({ length: 12 }, (_, m) => {
        const key = `${year}-${String(m + 1).padStart(2, "0")}`;
        return (
          <div key={key} className={styles.month}>
            <h2>{month.format(new Date(`${key}-15T12:00:00Z`))}</h2>
            <div>
              {days
                .filter((d) => d.startsWith(key))
                .map((d) => (
                  <i
                    key={d}
                    title={`${d} : ${scoreOf(d)}`}
                    data-today={d === props.today}
                    style={{ opacity: scoreOf(d) ? 0.2 + (scoreOf(d) / 100) * 0.8 : undefined }}
                    data-on={scoreOf(d) > 0}
                  />
                ))}
            </div>
          </div>
        );
      })}
    </section>
  );
}
