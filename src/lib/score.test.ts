import { describe, expect, it } from "vitest";
import { weekStartOf } from "./dates";
import { computeDayScore, habitsForDay, type DayScoreInput } from "./stats";

const cards = (water = 0, sleep = 0, move = 0, focus = 0): DayScoreInput["cards"] => [
  { look: "GLASS", ratio: water },
  { look: "MOON", ratio: sleep },
  { look: "KETTLEBELL", ratio: move },
  { look: "BUTTON", ratio: focus },
];
const empty: DayScoreInput = { tasksDone: 0, cards: cards(), habitsDone: 0, habitsDue: 3, hasHabits: true };
const full: DayScoreInput = { ...empty, tasksDone: 3, cards: cards(1, 1, 1, 1), habitsDone: 3 };

describe("computeDayScore", () => {
  it("vaut 0 sans action et 100 quand tout est fait", () => {
    expect(computeDayScore(empty)).toBe(0);
    expect(computeDayScore(full)).toBe(100);
  });
  it("plafonne chaque part à son objectif", () => {
    expect(computeDayScore({ ...empty, cards: cards(10) })).toBe(10);
    expect(computeDayScore({ ...empty, tasksDone: 9 })).toBe(30);
  });
  it("compte les parts partielles", () => {
    expect(computeDayScore({ ...empty, tasksDone: 1, cards: cards(0, 0.5) })).toBe(18);
  });
  it("donne les points d'habitudes un jour de repos, seulement si la journée est jouée", () => {
    const rest = { ...empty, habitsDue: 0 };
    expect(computeDayScore(rest)).toBe(0);
    expect(computeDayScore({ ...rest, cards: cards(1) })).toBe(25);
  });
  it("ne donne rien pour les habitudes d'un compte qui n'en a pas", () => {
    expect(computeDayScore({ ...full, habitsDone: 0, habitsDue: 0, hasHabits: false })).toBe(85);
  });
  it("répartit les points d'une carte retirée sur le reste", () => {
    expect(computeDayScore({ ...full, cards: [] })).toBe(100);
    expect(computeDayScore({ ...empty, cards: [{ look: "GLASS", ratio: 1 }] })).toBe(28);
  });
  it("partage le poids d'un visuel entre ses cartes", () => {
    const two: DayScoreInput["cards"] = [{ look: "GLASS", ratio: 1 }, { look: "GLASS", ratio: 0 }];
    expect(computeDayScore({ ...empty, cards: [...two, ...cards().slice(1)] })).toBe(5);
  });
});

describe("habitsForDay", () => {
  const h = {
    createdDay: "2027-01-02",
    archivedDay: null,
    loggedDates: new Set(["2027-01-03"]),
  };
  it("ignore une habitude pas encore créée ou archivée", () => {
    expect(habitsForDay([h], "2027-01-01")).toEqual({ habitsDue: 0, habitsDone: 0, hasHabits: false, cards: [] });
    expect(habitsForDay([{ ...h, archivedDay: "2027-01-03" }], "2027-01-03").hasHabits).toBe(false);
  });
  it("compte prévu et fait, sans les pauses", () => {
    expect(habitsForDay([h], "2027-01-03")).toEqual({ habitsDue: 1, habitsDone: 1, hasHabits: true, cards: [] });
    expect(habitsForDay([{ ...h, pausedDates: new Set(["2027-01-04"]) }], "2027-01-04").habitsDue).toBe(0);
  });
});

describe("cartes d'une journée", () => {
  it("sort la carte du groupe des habitudes et donne son avancement", () => {
    const card = { createdDay: "2027-01-01", archivedDay: null, loggedDates: new Set<string>(), card: "GLASS" as const, target: 8, values: new Map([["2027-01-03", 4]]) };
    expect(habitsForDay([card], "2027-01-03")).toEqual({ habitsDue: 0, habitsDone: 0, hasHabits: false, cards: [{ look: "GLASS", ratio: 0.5 }] });
  });
});

describe("jour difficile", () => {
  it("double le total, plafonné à 100", () => {
    expect(computeDayScore({ ...empty, cards: cards(1), hardDay: true })).toBe(20);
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
