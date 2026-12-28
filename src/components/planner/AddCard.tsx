"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { createHabit } from "@/lib/actions/habits";
import { CARD_CONFIG, CARD_LOOKS, type CardLook } from "@/lib/config";
import styles from "./planner.module.css";

/** Tuile « + » : crée une habitude à visuel, visible ici et dans la grille. */
export function AddCard() {
  const t = useTranslations("Planner.card");
  const tl = useTranslations("Planner.looks");
  const tu = useTranslations("Dashboard.addHabit.units");
  const [open, setOpen] = useState(false);
  const [look, setLook] = useState<CardLook>("GLASS");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const config = CARD_CONFIG[look];

  if (!open) {
    return (
      <button type="button" className={styles.addTile} onClick={() => setOpen(true)} aria-label={t("add")} title={t("add")}>
        +
      </button>
    );
  }

  return (
    <form
      className={`${styles.card} ${styles.addForm}`}
      action={(data: FormData) => {
        const name = String(data.get("name") ?? "").trim();
        if (!name) return;
        const unit = String(data.get("unit") ?? config.units[0]);
        startTransition(async () => {
          const res = await createHabit({
            name,
            emoji: config.emoji,
            card: look,
            unit,
            targetValue: Number(data.get("target")) || config.target,
            unitLabel: String(data.get("unitLabel") ?? "").trim() || undefined,
          });
          if (res.ok) {
            setOpen(false);
            setError(null);
          } else {
            setError(res.error ?? t("error"));
          }
        });
      }}
    >
      <div className={styles.segment} role="group" aria-label={t("look")}>
        {CARD_LOOKS.map((key) => (
          <button key={key} type="button" aria-pressed={look === key} aria-label={tl(key)} title={tl(key)} onClick={() => setLook(key)}>
            {CARD_CONFIG[key].emoji}
          </button>
        ))}
      </div>
      <input name="name" aria-label={t("name")} placeholder={t("name")} maxLength={40} required autoComplete="off" />
      {config.units.length > 1 && (
        <select name="unit" aria-label={t("unit")}>
          {config.units.map((u) => (
            <option key={u} value={u}>
              {tu(u)}
            </option>
          ))}
        </select>
      )}
      <label>
        {t("target")}
        {/* key : l'objectif proposé suit le visuel choisi. */}
        <input key={look} name="target" type="number" inputMode="decimal" min={1} step="any" defaultValue={config.target} />
      </label>
      {look === "GLASS" || look === "BUTTON" ? (
        <input name="unitLabel" aria-label={t("unitLabel")} placeholder={t("unitLabel")} maxLength={20} autoComplete="off" />
      ) : null}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={styles.primary} disabled={isPending}>
        {t("create")}
      </button>
      <button type="button" className={styles.link} onClick={() => setOpen(false)}>
        {t("cancel")}
      </button>
    </form>
  );
}
