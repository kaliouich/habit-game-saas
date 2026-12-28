"use client";

import { useRef, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createHabit } from "@/lib/actions/habits";
import { HABIT_UNITS , CARD_CONFIG, CARD_LOOKS, type CardLook } from "@/lib/config";
import { WeekdayPicker } from "./WeekdayPicker";

/** V2 : ajout inline dans la sidebar, comme une nouvelle ligne du tableur. */
export function AddHabitForm({ canAdd, limit }: { canAdd: boolean; limit: number }) {
  const t = useTranslations("Dashboard.addHabit");
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [type, setType] = useState<"BUILD" | "QUIT">("BUILD");
  const [unit, setUnit] = useState<string>("TIMES");
  const [days, setDays] = useState<number[]>([]);
  const [card, setCard] = useState<CardLook | "">("");
  const [target, setTarget] = useState("");

  if (!canAdd) {
    return <p className="sidebar__limit">{t("limitReached", { limit })}</p>;
  }

  // Phase 1 roadmap : QUIT n'a pas d'unité (chronomètre), et TIMES reste la
  // case à cocher classique — la cible/l'unité libre ne s'affichent que pour
  // les unités quantifiées d'une habitude BUILD.
  const showQuantified = type === "BUILD" && unit !== "TIMES";

  return (
    <form
      ref={formRef}
      className="addhabit"
      action={(formData: FormData) => {
        const name = String(formData.get("name") ?? "").trim();
        const emoji = String(formData.get("emoji") ?? "").trim();
        const formType = formData.get("type") === "QUIT" ? "QUIT" : "BUILD";
        const formUnit = String(formData.get("unit") ?? "TIMES");
        const targetRaw = String(formData.get("targetValue") ?? "").trim();
        const unitLabel = String(formData.get("unitLabel") ?? "").trim();
        if (!name) return;
        startTransition(async () => {
          const res = await createHabit({
            name,
            emoji: emoji || undefined,
            type: formType,
            card: formType === "BUILD" && card ? card : null,
            unit: formType === "BUILD" ? formUnit : "TIMES",
            targetValue: targetRaw === "" ? undefined : Number(targetRaw),
            unitLabel: unitLabel || undefined,
            scheduleDays: formType === "BUILD" ? days : [],
          });
          if (res.ok) {
            formRef.current?.reset();
            setType("BUILD");
            setUnit("TIMES");
            setDays([]);
            setCard("");
            setTarget("");
            setError(null);
          } else {
            setError(res.error ?? t("genericError"));
          }
        });
      }}
    >
      <input name="emoji" className="addhabit__emoji" aria-label="Emoji" placeholder="✨" maxLength={8} autoComplete="off" />
      <input name="name" className="addhabit__name" aria-label={t("namePlaceholder")} placeholder={t("namePlaceholder")} maxLength={40} required autoComplete="off" />
      <select
        name="type"
        className="addhabit__type"
        value={type}
        onChange={(e) => setType(e.target.value as "BUILD" | "QUIT")}
        title={t("typeTitle")}
        aria-label={t("typeTitle")}
      >
        <option value="BUILD">{t("build")}</option>
        <option value="QUIT">{t("quit")}</option>
      </select>
      <button type="submit" className="addhabit__submit" disabled={isPending} aria-label={t("addHabit")}>
        +
      </button>
      {type === "BUILD" && (
        <div className="addhabit__extra">
          <select
            className="addhabit__unit"
            aria-label={t("look")}
            title={t("look")}
            value={card}
            onChange={(e) => {
              const next = e.target.value as CardLook | "";
              setCard(next);
              // Le visuel impose son unité et propose son objectif.
              setUnit(next ? CARD_CONFIG[next].units[0] : "TIMES");
              setTarget(next ? String(CARD_CONFIG[next].target) : "");
            }}
          >
            <option value="">{t("noLook")}</option>
            {CARD_LOOKS.map((key) => (
              <option key={key} value={key}>
                {CARD_CONFIG[key].emoji} {t(`looks.${key}`)}
              </option>
            ))}
          </select>
          <select
            name="unit"
            className="addhabit__unit"
            value={unit}
            onChange={(e) => setUnit(e.target.value)}
            title={t("unitTitle")}
            aria-label={t("unitTitle")}
          >
            {HABIT_UNITS.filter((u) => !card || (CARD_CONFIG[card].units as readonly string[]).includes(u.key)).map((u) => (
              <option key={u.key} value={u.key}>
                {t(`units.${u.key}`)}
              </option>
            ))}
          </select>
          {showQuantified && (
            <>
              <input
                name="targetValue"
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                type="number"
                step="any"
                min={0}
                className="addhabit__target"
                aria-label={t("targetPlaceholder", { suffix: HABIT_UNITS.find((u) => u.key === unit)?.suffix || "…" })}
                placeholder={t("targetPlaceholder", { suffix: HABIT_UNITS.find((u) => u.key === unit)?.suffix || "…" })}
              />
              {unit === "COUNT" && (
                <input name="unitLabel" className="addhabit__unitlabel" aria-label={t("unitLabelPlaceholder")} placeholder={t("unitLabelPlaceholder")} maxLength={20} autoComplete="off" />
              )}
            </>
          )}
        </div>
      )}
      {type === "BUILD" && <WeekdayPicker value={days} onChange={setDays} disabled={isPending} />}
      {error && <p className="addhabit__error" role="alert">{error}</p>}
    </form>
  );
}
