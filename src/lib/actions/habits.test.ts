import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("next/cache", () => ({
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    habit: { findMany: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  },
}));

vi.mock("@/lib/user", () => ({
  getCurrentUser: vi.fn(),
}));

import { createHabit, updateHabit } from "./habits";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/user";

const mockedPrisma = vi.mocked(prisma, { deep: true });
const mockedGetCurrentUser = vi.mocked(getCurrentUser);

/** n habitudes actives sans visuel. */
const plain = (n: number) => Array.from({ length: n }, () => ({ card: null }));
const withCards = (cards: number, others: number) => [...Array.from({ length: cards }, () => ({ card: "GLASS" })), ...plain(others)];

describe("cartes et quota", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetCurrentUser.mockResolvedValue({ id: "user_1", plan: "FREE" } as never);
    mockedPrisma.habit.findFirst.mockResolvedValue(null);
  });

  it("les 4 cartes de départ ne prennent pas la place des 5 habitudes", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(withCards(4, 4) as never);
    expect(await createHabit({ name: "Gym" })).toEqual({ ok: true });
  });

  it("une cinquième carte compte dans le quota", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(withCards(4, 5) as never);
    const res = await createHabit({ name: "Pages", card: "GLASS", unit: "COUNT" });
    expect(res.ok).toBe(false);
    expect(mockedPrisma.habit.create).not.toHaveBeenCalled();
  });

  it("une carte libre reste possible quand les 5 habitudes sont prises, avec l'objectif du visuel", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(withCards(3, 5) as never);
    expect(await createHabit({ name: "Sieste", card: "MOON", unit: "MINUTES" })).toEqual({ ok: true });
    expect(mockedPrisma.habit.create).toHaveBeenCalledWith({ data: expect.objectContaining({ card: "MOON", targetValue: 480 }) });
  });

  it("refuse une unité que le visuel ne sait pas afficher", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue([]);
    expect(await createHabit({ name: "Eau", card: "GLASS", unit: "MINUTES" })).toEqual({ ok: false, error: "BAD_UNIT" });
  });
});

describe("createHabit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetCurrentUser.mockResolvedValue({ id: "user_1", plan: "FREE" } as never);
    mockedPrisma.habit.findFirst.mockResolvedValue(null);
  });

  it("crée une habitude BUILD classique en position 0 pour un compte sans habitude", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(plain(0) as never);

    const res = await createHabit({ name: "Gym", emoji: "🏋" });

    expect(res).toEqual({ ok: true });
    expect(mockedPrisma.habit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user_1",
        name: "Gym",
        emoji: "🏋",
        type: "BUILD",
        position: 0,
        quitStartedAt: null,
        unit: "TIMES",
        targetValue: null,
      }),
    });
  });

  it("place la nouvelle habitude juste après la dernière position existante", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(plain(2) as never);
    mockedPrisma.habit.findFirst.mockResolvedValue({ position: 4 } as never);

    await createHabit({ name: "Reading" });

    expect(mockedPrisma.habit.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ position: 5 }) }),
    );
  });

  it("une habitude QUIT démarre son compteur d'abstinence à la création", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(plain(0) as never);
    const before = Date.now();

    await createHabit({ name: "No smoking", type: "QUIT" });

    const call = mockedPrisma.habit.create.mock.calls[0][0];
    expect(call.data.type).toBe("QUIT");
    expect((call.data.quitStartedAt as Date).getTime()).toBeGreaterThanOrEqual(before);
  });

  it("refuse la création au-delà du quota du plan FREE, sans toucher la base", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(plain(5) as never); // FREE = 5 habitudes actives max

    const res = await createHabit({ name: "Une de trop" });

    expect(res.ok).toBe(false);
    expect(res.error).toContain("FREE");
    expect(mockedPrisma.habit.create).not.toHaveBeenCalled();
  });

  it("un compte PRO n'est pas plafonné à la même limite qu'un compte FREE", async () => {
    mockedGetCurrentUser.mockResolvedValue({ id: "user_1", plan: "PRO" } as never);
    mockedPrisma.habit.findMany.mockResolvedValue(plain(5) as never); // aurait bloqué un FREE

    const res = await createHabit({ name: "Habitude PRO" });

    expect(res).toEqual({ ok: true });
    expect(mockedPrisma.habit.create).toHaveBeenCalled();
  });

  it("rejette un nom vide avant tout appel à la base", async () => {
    await expect(createHabit({ name: "" })).rejects.toThrow();
    expect(mockedPrisma.habit.findMany).not.toHaveBeenCalled();
  });

  it("une habitude COUNT garde son unitLabel, les autres unités l'ignorent", async () => {
    mockedPrisma.habit.findMany.mockResolvedValue(plain(0) as never);

    await createHabit({ name: "Verres d'eau", unit: "COUNT", unitLabel: "verres", targetValue: 8 });
    expect(mockedPrisma.habit.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ unitLabel: "verres", targetValue: 8 }) }),
    );

    await createHabit({ name: "Pas", unit: "STEPS", unitLabel: "ignoré", targetValue: 10000 });
    expect(mockedPrisma.habit.create).toHaveBeenLastCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ unitLabel: null, targetValue: 10000 }) }),
    );
  });
});

describe("updateHabit — reminderTime", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedGetCurrentUser.mockResolvedValue({ id: "user_1", plan: "FREE" } as never);
    mockedPrisma.habit.findFirst.mockResolvedValue({ id: "h1" } as never);
  });

  it("enregistre une heure valide", async () => {
    await updateHabit({ habitId: "h1", reminderTime: "07:30" });
    expect(mockedPrisma.habit.update).toHaveBeenCalledWith({
      where: { id: "h1" },
      data: expect.objectContaining({ reminderTime: "07:30" }),
    });
  });

  it("null efface le rappel", async () => {
    await updateHabit({ habitId: "h1", reminderTime: null });
    expect(mockedPrisma.habit.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ reminderTime: null }) }),
    );
  });

  it("laisse le rappel intact s'il n'est pas fourni", async () => {
    await updateHabit({ habitId: "h1", name: "Gym 2" });
    const data = mockedPrisma.habit.update.mock.calls[0][0].data as Record<string, unknown>;
    expect("reminderTime" in data).toBe(false);
  });

  it("rejette une heure invalide avant toute écriture", async () => {
    await expect(updateHabit({ habitId: "h1", reminderTime: "25:00" })).rejects.toThrow();
    expect(mockedPrisma.habit.update).not.toHaveBeenCalled();
  });
});
