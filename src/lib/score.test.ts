import { describe, expect, it } from "vitest";
import { weekStartOf } from "./dates";
import { computeDayScore, habitsForDay, type DayScoreInput } from "./stats";

const empty: DayScoreInput = {
  tasksDone: 0, focusRounds: 0, sleepMinutes: 0, habitsDone: 0, habitsDue: 3, hasHabits: true, water: 0, moveMinutes: 0,
};
const full: DayScoreInput = {
  ...empty, tasksDone: 3, focusRounds: 4, sleepMinutes: 480, habitsDone: 3, water: 8, moveMinutes: 30,
};

describe("computeDayScore", () => {
  it("vaut 0 sans action et 100 quand tout est fait", () => {
    expect(computeDayScore(empty)).toBe(0);
    expect(computeDayScore(full)).toBe(100);
  });
  it("plafonne chaque part à son objectif", () => {
    expect(computeDayScore({ ...empty, water: 80 })).toBe(10);
    expect(computeDayScore({ ...empty, tasksDone: 9 })).toBe(30);
  });
  it("compte les parts partielles", () => {
    expect(computeDayScore({ ...empty, tasksDone: 1, sleepMinutes: 240 })).toBe(18);
  });
  it("donne les points d'habitudes un jour de repos, seulement si la journée est jouée", () => {
    const rest = { ...empty, habitsDue: 0 };
    expect(computeDayScore(rest)).toBe(0);
    expect(computeDayScore({ ...rest, water: 8 })).toBe(25);
  });
  it("ne donne rien pour les habitudes d'un compte qui n'en a pas", () => {
    expect(computeDayScore({ ...full, habitsDone: 0, habitsDue: 0, hasHabits: false })).toBe(85);
  });
});

describe("habitsForDay", () => {
  const h = {
    createdDay: "2027-01-02",
    archivedDay: null,
    loggedDates: new Set(["2027-01-03"]),
  };
  it("ignore une habitude pas encore créée ou archivée", () => {
    expect(habitsForDay([h], "2027-01-01")).toEqual({ habitsDue: 0, habitsDone: 0, hasHabits: false });
    expect(habitsForDay([{ ...h, archivedDay: "2027-01-03" }], "2027-01-03").hasHabits).toBe(false);
  });
  it("compte prévu et fait, sans les pauses", () => {
    expect(habitsForDay([h], "2027-01-03")).toEqual({ habitsDue: 1, habitsDone: 1, hasHabits: true });
    expect(habitsForDay([{ ...h, pausedDates: new Set(["2027-01-04"]) }], "2027-01-04").habitsDue).toBe(0);
  });
});

describe("jour difficile", () => {
  it("double le total, plafonné à 100", () => {
    expect(computeDayScore({ ...empty, water: 8, hardDay: true })).toBe(20);
    expect(computeDayScore({ ...full, habitsDone: 0, hardDay: true })).toBe(100);
    expect(computeDayScore({ ...empty, hardDay: true })).toBe(0);
  });
});

describe("weekStartOf", () => {
  it("remonte au premier jour de la semaine, à travers les années", () => {
    expect(weekStartOf("2027-01-01", 1)).toBe("2026-12-28");
    expect(weekStartOf("2027-01-03", 0)).toBe("2027-01-03");
    expect(weekStartOf("2027-01-03", 1)).toBe("2026-12-28");
  });
});
