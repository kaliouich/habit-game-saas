import { ensureStarterCards } from "@/lib/starterCards";
import { FREE_CARDS } from "@/lib/config";
import { redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/user";
import { getDashboardData, getTasksForDashboard } from "@/lib/data";
import { currentMonth, isValidMonthKey } from "@/lib/dates";
import { canAddHabit, maxHabits, canViewMonth } from "@/lib/quotas";
import { resolveBoardSkin } from "@/lib/config";
import { Dashboard } from "@/components/dashboard/Dashboard";
import { OnboardingBanner } from "@/components/dashboard/OnboardingBanner";
import { HabitReminderSync } from "@/components/dashboard/HabitReminderSync";
import { AdBanner } from "@/components/AdBanner";
import { Planner } from "@/components/planner/Planner";
import { getPlannerData } from "@/lib/plannerData";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string; view?: string }>;
}) {
  const { month: rawMonth, view } = await searchParams; // Next 16 : searchParams est une Promise
  const user = await getCurrentUser();

  const tp = await getTranslations("Planner");
  await ensureStarterCards(user, {
    GLASS: { name: tp("water.title"), unitLabel: tp("units.glasses") },
    MOON: { name: tp("sleep.title"), unitLabel: null },
    KETTLEBELL: { name: tp("move.title"), unitLabel: null },
    BUTTON: { name: tp("focus.title"), unitLabel: tp("units.rounds") },
  });

  // Accueil = le planner du jour ; la grille mensuelle reste sur ?view=grid et ?month=.
  if (!rawMonth && view !== "grid") {
    const data = await getPlannerData(user);
    return (
      <>
        <HabitReminderSync habits={data.reminders} />
        {!data.hasHabits && <OnboardingBanner />}
        <Planner data={data} />
        <AdBanner showAds={user.plan === "FREE"} slot="0000000000" />
      </>
    );
  }
  const current = currentMonth(user.timezone, user.dayStartHour);
  const month = isValidMonthKey(rawMonth) ? rawMonth : current;
  if (!canViewMonth(user.plan, month, current)) {
    redirect(`/app?month=${current}`);
  }
  const weekStartsOn = user.weekStartsOn === 0 ? 0 : 1;
  const locale = await getLocale();

  const { stats, habits, today, activeCards, billedCount, shieldedDates, quitStreaks } = await getDashboardData(
    user.id,
    month,
    user.timezone,
    weekStartsOn,
    locale,
    user.dayStartHour,
  );
  const tasks = await getTasksForDashboard(user.id, today);

  return (
    <>
      {habits.every((h) => h.card) && <OnboardingBanner />}
      <Dashboard
        month={month}
        stats={stats}
        habits={habits}
        today={today}
        canAdd={canAddHabit(user.plan, billedCount) || activeCards < FREE_CARDS}
        limit={maxHabits(user.plan)}
        userEmail={user.email}
        plan={user.plan}
        boardSkin={resolveBoardSkin(user.boardSkin, user.plan)}
        shieldsUsed={shieldedDates.length}
        quitStreaks={quitStreaks}
        tasks={tasks}
        referralCode={user.referralCode ?? ""}
        dayStartHour={user.dayStartHour}
      />
    </>
  );
}
