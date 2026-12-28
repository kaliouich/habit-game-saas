"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/user";
import { fitsQuota, maxHabits } from "@/lib/quotas";
import { CARD_CONFIG, CARD_LOOKS, type CardLook } from "@/lib/config";
import { normalizeScheduleDays } from "@/lib/dates";

const NameSchema = z.string().trim().min(1).max(40);
const EmojiSchema = z.string().trim().max(8).optional();
const HabitUnitSchema = z.enum(["TIMES", "MINUTES", "HOURS", "COUNT", "STEPS", "KM", "CALORIES"]);
const UnitLabelSchema = z.string().trim().max(20).optional();
// Jours prévus 0=dim..6=sam ; vide/absent = tous les jours. Normalisé côté serveur (normalizeScheduleDays).
const ScheduleDaysSchema = z.array(z.number().int().min(0).max(6)).max(7).optional();

// "HH:MM" 24h ; null efface le rappel.
const ReminderTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
  .nullable()
  .optional();

const CreateHabitSchema = z.object({
  name: NameSchema,
  emoji: EmojiSchema,
  type: z.enum(["BUILD", "QUIT"]).default("BUILD"),
  // Phase 1 roadmap — socle quantifié. TIMES = ancienne case à cocher.
  unit: HabitUnitSchema.default("TIMES"),
  targetValue: z.number().positive().max(1_000_000).nullable().optional(),
  unitLabel: UnitLabelSchema,
  scheduleDays: ScheduleDaysSchema,
  card: z.enum(CARD_LOOKS).nullable().optional(),
});

/** Un visuel n'accepte que les unités qu'il sait afficher. */
const cardFits = (card: CardLook, unit: string) => (CARD_CONFIG[card].units as readonly string[]).includes(unit);

export async function createHabit(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const data = CreateHabitSchema.parse(input);
  const user = await getCurrentUser();

  const card = data.type === "BUILD" ? data.card ?? null : null;
  if (card && !cardFits(card, data.unit)) return { ok: false, error: "BAD_UNIT" };

  const active = await prisma.habit.findMany({ where: { userId: user.id, archivedAt: null }, select: { card: true } });
  if (!fitsQuota(user.plan, active, card)) {
    return { ok: false, error: `Limite du plan ${user.plan} atteinte (${maxHabits(user.plan)} habitudes)` };
  }

  const last = await prisma.habit.findFirst({
    where: { userId: user.id },
    orderBy: { position: "desc" },
    select: { position: true },
  });

  await prisma.habit.create({
    data: {
      userId: user.id,
      name: data.name,
      emoji: data.emoji || null,
      type: data.type,
      position: (last?.position ?? -1) + 1,
      // QUIT démarre son compteur d'abstinence dès la création.
      quitStartedAt: data.type === "QUIT" ? new Date() : null,
      unit: data.unit,
      card,
      targetValue: data.unit === "TIMES" ? null : data.targetValue ?? (card ? CARD_CONFIG[card].target : null),
      unitLabel: data.unit === "COUNT" ? data.unitLabel || null : null,
      // QUIT = chronomètre, pas de jours prévus.
      scheduleDays: data.type === "QUIT" ? [] : normalizeScheduleDays(data.scheduleDays),
    },
  });

  revalidatePath("/app");
  return { ok: true };
}

const TagSchema = z.string().trim().min(1).max(20);

const UpdateHabitSchema = z.object({
  habitId: z.string().min(1),
  name: NameSchema.optional(),
  emoji: EmojiSchema,
  goal: z.number().int().min(1).max(31).nullable().optional(),
  tags: z.array(TagSchema).max(5).optional(),
  targetValue: z.number().positive().max(1_000_000).nullable().optional(),
  unitLabel: UnitLabelSchema,
  scheduleDays: ScheduleDaysSchema,
  reminderTime: ReminderTimeSchema,
  card: z.enum(CARD_LOOKS).nullable().optional(),
});

export async function updateHabit(input: unknown): Promise<{ ok: boolean; error?: string }> {
  const { habitId, ...data } = UpdateHabitSchema.parse(input);
  const user = await getCurrentUser();

  const habit = await prisma.habit.findFirst({
    where: { id: habitId, userId: user.id },
    select: { id: true, unit: true, type: true, card: true },
  });
  if (!habit) throw new Error("NOT_FOUND");

  if (data.card && (habit.type !== "BUILD" || !cardFits(data.card, habit.unit))) return { ok: false, error: "BAD_UNIT" };
  // Retirer le visuel rend l'habitude au quota.
  if (data.card === null && habit.card) {
    const others = await prisma.habit.findMany({ where: { userId: user.id, archivedAt: null, id: { not: habitId } }, select: { card: true } });
    if (!fitsQuota(user.plan, others, null)) return { ok: false, error: "QUOTA" };
  }

  // Tags = organisation, réservée à Pro (voir PRO-PLAN.md).
  if (data.tags !== undefined && user.plan !== "PRO") {
    return { ok: false, error: "PRO_REQUIRED" };
  }

  await prisma.habit.update({
    where: { id: habitId },
    data: {
      ...(data.name !== undefined && { name: data.name }),
      ...(data.emoji !== undefined && { emoji: data.emoji || null }),
      ...(data.goal !== undefined && { goal: data.goal }),
      ...(data.tags !== undefined && { tags: data.tags }),
      ...(data.targetValue !== undefined && { targetValue: data.targetValue }),
      ...(data.unitLabel !== undefined && { unitLabel: data.unitLabel || null }),
      ...(data.scheduleDays !== undefined && { scheduleDays: normalizeScheduleDays(data.scheduleDays) }),
      ...(data.reminderTime !== undefined && { reminderTime: data.reminderTime }),
      ...(data.card !== undefined && { card: data.card }),
    },
  });

  revalidatePath("/app");
  return { ok: true };
}

const ArchiveSchema = z.object({ habitId: z.string().min(1) });

export async function archiveHabit(input: unknown): Promise<{ ok: boolean }> {
  const { habitId } = ArchiveSchema.parse(input);
  const user = await getCurrentUser();

  const habit = await prisma.habit.findFirst({
    where: { id: habitId, userId: user.id, archivedAt: null },
    select: { id: true },
  });
  if (!habit) throw new Error("NOT_FOUND");

  await prisma.habit.update({
    where: { id: habitId },
    data: { archivedAt: new Date() },
  });

  revalidatePath("/app");
  return { ok: true };
}
