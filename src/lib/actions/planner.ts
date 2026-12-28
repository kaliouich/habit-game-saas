"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/user";
import { nextDay, todayInTz } from "@/lib/dates";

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
