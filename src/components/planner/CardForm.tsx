"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { archiveHabit, createHabit, updateHabit } from "@/lib/actions/habits";
import { CARD_CONFIG, CARD_LOOKS, type CardLook } from "@/lib/config";
import type { PlannerCardRow } from "@/lib/plannerData";
import styles from "./planner.module.css";

/** Tuile « + » : crée une habitude à visuel, visible ici et dans la grille. */
export function AddCard() {
  const t = useTranslations("Planner.card");
  const [open, setOpen] = useState(false);

  if (!open) {
    return (
      <button type="button" className={styles.addTile} onClick={() => setOpen(true)} aria-label={t("add")} title={t("add")}>
        +
      </button>
    );
  }
  return <CardForm onClose={() => setOpen(false)} />;
}

/** Création, ou modification quand `card` est fournie. L'unité d'une carte
 *  existante ne change pas (son historique en dépend) : seuls les visuels qui
 *  savent l'afficher sont proposés. */
export function CardForm({ card, onClose }: { card?: PlannerCardRow; onClose: () => void }) {
  const t = useTranslations("Planner.card");
  const tl = useTranslations("Planner.looks");
  const tu = useTranslations("Dashboard.addHabit.units");
  const [look, setLook] = useState<CardLook>(card?.look ?? "GLASS");
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [isPending, startTransition] = useTransition();
  const config = CARD_CONFIG[look];
  const looks = card ? CARD_LOOKS.filter((key) => (CARD_CONFIG[key].units as readonly string[]).includes(card.unit)) : CARD_LOOKS;
  const labelled = card ? card.unit === "COUNT" : look === "GLASS" || look === "BUTTON";

  function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    startTransition(async () => {
      const res = await action();
      if (res.ok) onClose();
      else setError(t("error"));
    });
  }

  return (
    <form
      className={`${styles.card} ${styles.addForm}`}
      data-card={card?.id}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      action={(data: FormData) => {
        const name = String(data.get("name") ?? "").trim();
        if (!name) return;
        const targetValue = Number(data.get("target")) || config.target;
        const unitLabel = String(data.get("unitLabel") ?? "").trim();
        run(() =>
          card
            ? updateHabit({
                habitId: card.id,
                name,
                card: look,
                targetValue,
                ...(labelled && { unitLabel }),
                ...(look !== card.look && { emoji: config.emoji }),
              })
            : createHabit({
                name,
                emoji: config.emoji,
                card: look,
                unit: String(data.get("unit") ?? config.units[0]),
                targetValue,
                unitLabel: unitLabel || undefined,
              }),
        );
      }}
    >
      {looks.length > 1 && (
        <div className={styles.segment} role="group" aria-label={t("look")}>
          {looks.map((key) => (
            <button key={key} type="button" aria-pressed={look === key} aria-label={tl(key)} title={tl(key)} onClick={() => setLook(key)}>
              {CARD_CONFIG[key].emoji}
            </button>
          ))}
        </div>
      )}
      <input name="name" aria-label={t("name")} placeholder={t("name")} defaultValue={card?.name} maxLength={40} required autoComplete="off" />
      {!card && config.units.length > 1 && (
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
        {/* key : à la création, l'objectif proposé suit le visuel choisi. */}
        <input key={card ? card.id : look} name="target" type="number" inputMode="decimal" min={1} step="any" defaultValue={card?.target ?? config.target} />
      </label>
      {labelled && (
        <input name="unitLabel" aria-label={t("unitLabel")} placeholder={t("unitLabel")} defaultValue={card?.unitLabel ?? ""} maxLength={20} autoComplete="off" />
      )}
      {error && <p role="alert">{error}</p>}
      <button type="submit" className={styles.primary} disabled={isPending}>
        {card ? t("save") : t("create")}
      </button>
      <button type="button" className={styles.link} onClick={onClose}>
        {t("cancel")}
      </button>
      {card && (
        // Deux temps : le premier clic demande, le second supprime (archive).
        <button type="button" className={styles.link} disabled={isPending} onClick={() => (confirming ? run(() => archiveHabit({ habitId: card.id })) : setConfirming(true))}>
          {confirming ? t("confirmDelete") : t("delete")}
        </button>
      )}
    </form>
  );
}
