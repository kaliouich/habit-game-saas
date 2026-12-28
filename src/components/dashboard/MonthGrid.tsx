import { getTranslations } from "next-intl/server";
import type { HabitUnit, MonthStats } from "@/lib/stats";
import { isDueOn, type ISODate } from "@/lib/dates";
import { DayCheckbox } from "./DayCheckbox";
import { DayValueCell } from "./DayValueCell";
import { MoodCell } from "./MoodCell";
import { ScrollToToday } from "./ScrollToToday";

interface GridHabit {
  id: string;
  name: string;
  emoji: string | null;
  loggedDates: Set<ISODate>;
  /** Phase 1 roadmap — absent/"TIMES" = case à cocher classique (DayCheckbox). */
  unit?: HabitUnit;
  targetValue?: number | null;
  unitLabel?: string | null;
  logValues?: Map<ISODate, number>;
  scheduleDays?: number[];
}

interface MonthGridProps {
  stats: MonthStats;
  habits: GridHabit[];
  today: ISODate;
}

/** V3 + V10 : la grille du tableur — Week 1..N, We/Th/Fr + numéros, checkboxes, ligne mood. */
export async function MonthGrid({ stats, habits, today }: MonthGridProps) {
  const { weeks, days, perfectDays } = stats;
  const t = await getTranslations("Dashboard.grid");

  return (
    <div className="gridwrap">
      <ScrollToToday />
      <table className="grid">
        <thead>
          <tr className="grid__weeks">
            <th className="grid__corner" aria-label={t("habit")} />
            {weeks.map((w) => (
              <th key={w.label} colSpan={w.days.length} className="grid__week">
                {w.label}
              </th>
            ))}
          </tr>
          <tr className="grid__dows">
            <th />
            {days.map((d) => (
              <th key={d.date} className={d.date === today ? "grid__dow grid__dow--today" : "grid__dow"}>
                {d.dow}
              </th>
            ))}
          </tr>
          <tr className="grid__nums">
            <th />
            {days.map((d) => (
              <th
                key={d.date}
                data-today={d.date === today ? "1" : undefined}
                className={[
                  "grid__num",
                  d.date === today ? "grid__num--today" : "",
                  perfectDays.has(d.date) ? "grid__num--perfect" : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                {d.dayNum}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {habits.map((h) => (
            <tr key={h.id} className="grid__row">
              <th scope="row" className="grid__habit">
                {h.name} {h.emoji}
              </th>
              {days.map((d) => (
                <td
                  key={d.date}
                  className={[
                    "grid__cell",
                    d.date === today ? "grid__cell--today" : "",
                    isDueOn(h.scheduleDays, d.date) ? "" : "grid__cell--off",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                >
                  {!h.unit || h.unit === "TIMES" ? (
                    <DayCheckbox habitId={h.id} name={h.name} date={d.date} checked={h.loggedDates.has(d.date)} disabled={d.date > today} />
                  ) : (
                    <DayValueCell
                      habitId={h.id}
                      name={h.name}
                      date={d.date}
                      value={h.logValues?.get(d.date) ?? 0}
                      target={h.targetValue ?? 1}
                      unit={h.unit}
                      disabled={d.date > today}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={days.length + 1} className="grid__wellness">
              {t("overallWellness")}
            </th>
          </tr>
          <tr>
            <th scope="row" className="grid__habit grid__habit--mood">
              {t("mood")}
            </th>
            {days.map((d) => (
              <td key={d.date} className="grid__cell grid__cell--mood">
                <MoodCell date={d.date} value={stats.moodByDate.get(d.date) ?? null} disabled={d.date > today} />
              </td>
            ))}
          </tr>
          <tr>
            <th scope="row" className="grid__habit grid__habit--mood">
              {t("motivation")}
            </th>
            {days.map((d) => (
              <td key={d.date} className="grid__cell grid__cell--mood">
                <MoodCell
                  date={d.date}
                  value={stats.motivationByDate.get(d.date) ?? null}
                  disabled={d.date > today}
                  field="motivation"
                />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
