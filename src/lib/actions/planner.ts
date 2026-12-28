"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/user";
import { nextDay, todayInTz, weekStartOf } from "@/lib/dates";
import { SUMMIT_STEPS, WHEEL_AREAS, WHEEL_MAX } from "@/lib/config";

const SetDayValueSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("water"), value: z.number().int().min(0).max(30) }),
  z.object({ field: z.literal("sleepMinutes"), value: z.number().int().min(0).max(960) }),
  z.object({ field: z.literal("moveMinutes"), value: z.number().int().min(0).max(600) }),
]);

/** Le jour est toujours calculé côté serveur : on ne réécrit pas le passé. */
export async function setDayValue(input: unknown): Promise<{ ok: boolean }> {
  const { field, value } = SetDayValueSchema.parse(input);
  const user = await getCurrentUser();
  const date = todayInTz(user.timezone, user.dayStartHour);

  await prisma.dayLog.upsert({
    where: { userId_date: { userId: user.id, date } },
    create: { userId: user.id, date, [field]: value },
    update: { [field]: value },
  });

  revalidatePath("/app");
  return { ok: true };
}

export async function addFocusRound(): Promise<{ ok: boolean }> {
  const user = await getCurrentUser();
  const date = todayInTz(user.timezone, user.dayStartHour);

  await prisma.dayLog.upsert({
    where: { userId_date: { userId: user.id, date } },
    create: { userId: user.id, date, focusRounds: 1 },
    update: { focusRounds: { increment: 1 } },
  });

  revalidatePath("/app");
  return { ok: true };
}

const SetTaskSlotSchema = z.object({
  taskId: z.string().min(1),
  slot: z.enum(["today", "tomorrow", "inbox"]),
});

export async function setTaskSlot(input: unknown): Promise<{ ok: boolean }> {
  const { taskId, slot } = SetTaskSlotSchema.parse(input);
  const user = await getCurrentUser();
  const today = todayInTz(user.timezone, user.dayStartHour);
  const dueDate = slot === "today" ? today : slot === "tomorrow" ? nextDay(today) : null;

  const { count } = await prisma.task.updateMany({ where: { id: taskId, userId: user.id }, data: { dueDate } });
  if (count === 0) throw new Error("NOT_FOUND");

  revalidatePath("/app");
  return { ok: true };
}

export async function setHardDay(input: unknown): Promise<{ ok: boolean }> {
  const hardDay = z.boolean().parse(input);
  const user = await getCurrentUser();
  const date = todayInTz(user.timezone, user.dayStartHour);

  await prisma.dayLog.upsert({
    where: { userId_date: { userId: user.id, date } },
    create: { userId: user.id, date, hardDay },
    update: { hardDay },
  });

  revalidatePath("/app");
  return { ok: true };
}

const LabelSchema = z.string().trim().min(1).max(80);
const currentSummit = (userId: string) =>
  prisma.summit.findFirst({ where: { userId }, orderBy: { createdAt: "desc" } });

/** Crée le premier sommet ou le suivant ; tant qu'il n'est pas atteint, renomme. */
export async function saveSummit(input: unknown): Promise<{ ok: boolean }> {
  const label = LabelSchema.parse(input);
  const user = await getCurrentUser();
  const current = await currentSummit(user.id);

  if (current && current.days.length < SUMMIT_STEPS) {
    await prisma.summit.update({ where: { id: current.id }, data: { label } });
  } else {
    await prisma.summit.create({ data: { userId: user.id, label } });
  }

  revalidatePath("/app");
  return { ok: true };
}

/** Valide (ou annule) le pas d'aujourd'hui. Jamais celui d'un autre jour. */
export async function setSummitToday(input: unknown): Promise<{ ok: boolean }> {
  const done = z.boolean().parse(input);
  const user = await getCurrentUser();
  const today = todayInTz(user.timezone, user.dayStartHour);
  const current = await currentSummit(user.id);
  if (!current) throw new Error("NOT_FOUND");

  if (!done) {
    await prisma.summit.update({ where: { id: current.id }, data: { days: current.days.filter((d) => d !== today) } });
  } else if (current.days.length < SUMMIT_STEPS) {
    // Condition dans la requête : un double envoi n'ajoute qu'un pas.
    await prisma.summit.updateMany({
      where: { id: current.id, NOT: { days: { has: today } } },
      data: { days: { push: today } },
    });
  }

  revalidatePath("/app");
  return { ok: true };
}

const WheelSchema = z.array(z.number().int().min(0).max(WHEEL_MAX)).length(WHEEL_AREAS.length);

export async function saveWheel(input: unknown): Promise<{ ok: boolean }> {
  const scores = WheelSchema.parse(input);
  const user = await getCurrentUser();
  const weekStart = weekStartOf(todayInTz(user.timezone, user.dayStartHour), user.weekStartsOn === 0 ? 0 : 1);

  await prisma.wheelEntry.upsert({
    where: { userId_weekStart: { userId: user.id, weekStart } },
    create: { userId: user.id, weekStart, scores },
    update: { scores },
  });

  revalidatePath("/app");
  return { ok: true };
}
