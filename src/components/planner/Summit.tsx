"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SUMMIT_STEPS } from "@/lib/config";
import type { PlannerData } from "@/lib/plannerData";
import type { Change } from "./Planner";
import styles from "./planner.module.css";

/** Le texte du sommet ; le chemin et le drapeau sont dessinés sur la montagne. */
export function SummitPanel({ summit, commit }: { summit: PlannerData["summit"]; commit: (c: Change) => void }) {
  const t = useTranslations("Planner.summit");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const reached = !!summit && summit.steps >= SUMMIT_STEPS;
  const form = !summit || editing;

  return (
    <aside className={styles.summit}>
      <h2>
        {!summit ? t("title") : reached ? t("reached") : t("progress", { steps: summit.steps, total: SUMMIT_STEPS })}
      </h2>
      {form ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const label = draft.trim();
            if (!label) return;
            commit({ type: "summit", label });
            setDraft("");
            setEditing(false);
          }}
        >
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={80} placeholder={t("placeholder")} aria-label={t("placeholder")} />
          <button type="submit" className={styles.primary}>{t("start")}</button>
        </form>
      ) : (
        <>
          <p>{summit.label}</p>
          {reached ? (
            <button type="button" className={styles.primary} onClick={() => setEditing(true)}>{t("next")}</button>
          ) : (
            <div>
              <button
                type="button"
                className={styles.primary}
                aria-pressed={summit.doneToday}
                onClick={() => commit({ type: "summitDay", done: !summit.doneToday })}
              >
                {summit.doneToday ? t("undo") : t("done")}
              </button>
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  setDraft(summit.label);
                  setEditing(true);
                }}
              >
                {t("edit")}
              </button>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
