"use client";

import { useEffect, useRef, useState } from "react";
import type { Model } from "./three/stage";
import type { ModelKind } from "./three/models";
import type { Motion } from "./three/motion";
import styles from "./planner.module.css";

/** Canvas d'un objet 3D. three.js est chargé à la demande ; sans WebGL, une
 *  forme CSS prend la place et toutes les commandes restent utilisables. */
export function Object3D({ kind, value = 0, label }: { kind: ModelKind; value?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const model = useRef<{ model: Model; draw: () => void; motion: Motion } | null>(null);
  const shown = useRef(value);
  const latest = useRef({ value, label });
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | null = null;
    let motion: Motion | null = null;
    Promise.all([import("./three/stage"), import("./three/models"), import("./three/motion")])
      .then(([stage, models, motions]) => {
        const canvas = ref.current;
        if (cancelled || !canvas) return;
        const m = models.MODELS[kind]();
        const draw = () => stage.draw(m, canvas);
        m.update(latest.current.value, latest.current.label);
        shown.current = latest.current.value;
        draw();
        motion = motions.animate(m, canvas, draw);
        model.current = { model: m, draw, motion };
        observer = new ResizeObserver(draw);
        observer.observe(canvas);
        setState("ready");
      })
      .catch(() => !cancelled && setState("failed"));
    return () => {
      cancelled = true;
      observer?.disconnect();
      motion?.stop();
      model.current = null;
    };
  }, [kind]);

  useEffect(() => {
    latest.current = { value, label };
    const current = model.current;
    if (!current) return;
    const from = shown.current;
    if (from !== value) current.motion.kick();
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const t = still ? 1 : Math.min((now - start) / 320, 1);
      shown.current = from + (value - from) * (1 - (1 - t) ** 3);
      current.model.update(shown.current, label);
      current.draw();
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, label]);

  return (
    <>
      <canvas ref={ref} className={styles.canvas} aria-hidden data-state={state} />
      {state === "failed" && <span className={`${styles.fallback} ${styles[`fallback_${kind}`]}`} aria-hidden />}
    </>
  );
}
