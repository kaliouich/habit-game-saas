import { prisma } from "./prisma";
import { CARD_CONFIG, CARD_LOOKS, type CardLook } from "./config";

const cardId = (look: CardLook, userId: string) => `card-${look.toLowerCase()}-${userId}`;

/**
 * Crée les 4 cartes de départ d'un compte (nouveau ou antérieur aux cartes) et
 * reprend les saisies de DayLog dans leurs HabitLog. Les identifiants fixes rendent
 * l'appel rejouable sans doublon, et une carte archivée n'est jamais recréée.
 */
export async function ensureStarterCards(
  user: { id: string; createdAt: Date },
  labels: Record<CardLook, { name: string; unitLabel: string | null }>,
) {
  const ids = CARD_LOOKS.map((look) => cardId(look, user.id));
  if ((await prisma.habit.count({ where: { id: { in: ids } } })) > 0) return;

  const [days, last] = await Promise.all([
    prisma.dayLog.findMany({ where: { userId: user.id } }),
    prisma.habit.findFirst({ where: { userId: user.id }, orderBy: { position: "desc" }, select: { position: true } }),
  ]);
  const start = (last?.position ?? -1) + 1;

  await prisma.$transaction([
    prisma.habit.createMany({
      data: CARD_LOOKS.map((look, i) => ({
        id: cardId(look, user.id),
        userId: user.id,
        name: labels[look].name,
        unitLabel: labels[look].unitLabel,
        emoji: CARD_CONFIG[look].emoji,
        unit: CARD_CONFIG[look].units[0],
        targetValue: CARD_CONFIG[look].target,
        card: look,
        position: start + i,
        createdAt: user.createdAt,
      })),
      skipDuplicates: true,
    }),
    prisma.habitLog.createMany({
      data: days.flatMap((d) =>
        ([["GLASS", d.water], ["MOON", d.sleepMinutes], ["KETTLEBELL", d.moveMinutes], ["BUTTON", d.focusRounds]] as const)
          .filter(([, value]) => value > 0)
          .map(([look, value]) => ({ habitId: cardId(look, user.id), date: d.date, value })),
      ),
      skipDuplicates: true,
    }),
  ]);
}
