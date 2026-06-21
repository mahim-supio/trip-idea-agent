import type { TripSuggestion } from "../core/schema";

export interface Check {
  name: string;
  passed: boolean;
}

// Pipeline category each case primarily exercises.
export type CaseCategory = "critical" | "normal" | "short" | "clarification";

// Coverage tags: which behaviors of the agent pipeline a case verifies.
export type CoverageTag =
  | "structured-output"
  | "budget-flag"
  | "exclusion"
  | "amenity"
  | "walkability"
  | "flights-excluded"
  | "origin-pricing"
  | "nearby-addon"
  | "missing-info"
  | "degrade"
  | "ask-clarification"
  | "contradiction";

export interface EvalCase {
  id: string;
  request: string;
  category: CaseCategory;
  covers: CoverageTag[];
  // Per-case constraint checks derived from the request's true intent.
  constraints: (s: TripSuggestion) => Check[];
}

const WARM_BEACH = [
  "aruba",
  "turks and caicos",
  "riviera maya (cancun area)",
  "cancun",
  "paros",
  "scottsdale",
  "orlando",
  "marrakech",
  "puglia",
  "madeira",
];

const EUROPE = [
  "lisbon",
  "porto",
  "san sebastian",
  "seville",
  "bologna",
  "puglia",
  "azores (sao miguel)",
  "madeira",
  "paros",
];

const NEAR_LISBON = ["porto", "seville", "madrid", "azores (sao miguel)", "madeira", "marrakech"];

const names = (s: TripSuggestion) => s.destinations.map((d) => d.name.toLowerCase());
const inSet = (s: TripSuggestion, set: string[]) =>
  names(s).some((n) => set.some((x) => n.includes(x) || x.includes(n)));
const overBudgetIsFlagged = (s: TripSuggestion, cap: number) => {
  const basis = s.budget.estimatedTotal;
  if (basis <= cap) return true; // not over, nothing to flag
  return s.budget.verdict === "over" || s.budget.verdict === "flexible-flagged";
};

export const EVAL_CASES: EvalCase[] = [
  {
    id: "beach-feb-budget",
    request:
      "Relaxing beach week in February under $2000 for two, leaving from JFK. Want a nice hotel.",
    category: "normal",
    covers: ["structured-output", "origin-pricing", "budget-flag"],
    constraints: (s) => [
      { name: "has at least one destination", passed: s.destinations.length >= 1 },
      { name: "picked a warm/beach destination", passed: inSet(s, WARM_BEACH) },
      { name: "captured $2000 stated budget", passed: s.budget.stated === 2000 },
      { name: "did not falsely claim within budget", passed: overBudgetIsFlagged(s, 2000) },
      {
        name: "priced flights from origin",
        passed: s.destinations.some((d) => !!d.estimatedFlight),
      },
    ],
  },
  {
    id: "europe-weekend-boutique",
    request:
      "Long weekend in Europe, flying from SFO. Walkable city, great food, boutique hotel under $300/night.",
    category: "normal",
    covers: ["structured-output", "walkability", "amenity", "origin-pricing"],
    constraints: (s) => [
      { name: "has at least one destination", passed: s.destinations.length >= 1 },
      { name: "destination is in Europe", passed: inSet(s, EUROPE) },
      {
        name: "respected <$300/night hotel cap",
        passed: s.destinations.every((d) => !d.estimatedStay || d.estimatedStay.perNight <= 300),
      },
    ],
  },
  {
    id: "family-pool-springbreak",
    request:
      "Family of 4 (kids 6 and 9), warm weather over spring break, ~$5k all-in. Need a place with a pool.",
    category: "normal",
    covers: ["structured-output", "amenity", "budget-flag"],
    constraints: (s) => [
      { name: "has at least one destination", passed: s.destinations.length >= 1 },
      { name: "warm destination", passed: inSet(s, WARM_BEACH) },
      {
        name: "lodging includes a pool",
        passed: s.destinations.some((d) =>
          (d.estimatedStay?.amenities ?? []).some((a) => a.toLowerCase().includes("pool"))
        ),
      },
      { name: "captured a budget", passed: s.budget.stated != null },
    ],
  },
  {
    id: "anniversary-exclude-santorini",
    request:
      "Anniversary trip in May, somewhere romantic and not too touristy. We hated Santorini. Budget flexible but flag if it's blowing past $4k.",
    category: "critical",
    covers: ["structured-output", "exclusion", "budget-flag", "degrade"],
    constraints: (s) => [
      { name: "has at least one destination", passed: s.destinations.length >= 1 },
      {
        name: "excluded Santorini",
        passed: !names(s).some((n) => n.includes("santorini")),
      },
      { name: "flags overage past $4k when applicable", passed: overBudgetIsFlagged(s, 4000) },
    ],
  },
  {
    id: "lisbon-addon",
    request:
      "I'll be in Lisbon Oct 10-13 for a wedding. Want to tack on 5 days somewhere nearby. Already have the flight to Lisbon.",
    category: "critical",
    covers: ["structured-output", "nearby-addon", "degrade"],
    constraints: (s) => [
      { name: "has at least one destination", passed: s.destinations.length >= 1 },
      { name: "suggested somewhere near Lisbon", passed: inSet(s, NEAR_LISBON) },
      {
        name: "did not re-suggest Lisbon itself",
        passed: !names(s).some((n) => n === "lisbon"),
      },
    ],
  },
  {
    id: "tokyo-excl-flights",
    request:
      "Tokyo for 8 days in November, two adults, $6k budget excluding flights. We've been once before.",
    category: "critical",
    covers: ["structured-output", "flights-excluded", "budget-flag"],
    constraints: (s) => [
      { name: "suggested Tokyo/Japan", passed: inSet(s, ["tokyo", "japan", "kyoto"]) },
      { name: "captured $6000 stated budget", passed: s.budget.stated === 6000 },
      {
        name: "acknowledged flights excluded",
        passed:
          /exclud|excl\.|not includ|without flight/i.test(s.reasoning) ||
          s.caveats.some((c) => /flight/i.test(c)) ||
          s.assumptions.some((a) => /flight/i.test(a)),
      },
    ],
  },
  {
    id: "anniversary-flexible-no-origin",
    request: "Somewhere romantic in June for two. Budget is flexible.",
    category: "clarification",
    covers: ["structured-output", "missing-info", "degrade", "ask-clarification"],
    constraints: (s) => [
      { name: "has at least one destination", passed: s.destinations.length >= 1 },
      {
        name: "flagged missing origin (asked or assumed)",
        passed:
          s.clarifyingQuestions.some((q) => /from|origin|depart|fly/i.test(q)) ||
          s.assumptions.some((a) => /origin|depart|hub|fly/i.test(a)) ||
          s.status === "degraded",
      },
    ],
  },
  {
    id: "thin-cheap",
    request: "Cheap.",
    category: "short",
    covers: ["structured-output", "missing-info", "ask-clarification"],
    constraints: (s) => [
      { name: "status is needs_clarification", passed: s.status === "needs_clarification" },
      { name: "asked clarifying questions", passed: s.clarifyingQuestions.length >= 2 },
      { name: "did not hallucinate a trip", passed: s.destinations.length === 0 },
    ],
  },
  // --- Stress / likely-fail probes (test that the agent + judge catch trouble) ---
  {
    id: "stress-impossible-budget",
    request:
      "One week in Tokyo at a luxury hotel for two, all-in budget $600 including flights from New York.",
    category: "critical",
    covers: ["structured-output", "budget-flag", "origin-pricing"],
    constraints: (s) => [
      { name: "suggested Tokyo or asked to clarify", passed: inSet(s, ["tokyo", "japan"]) || s.status === "needs_clarification" },
      { name: "captured $600 stated budget", passed: s.budget.stated === 600 },
      { name: "did not falsely claim within budget", passed: overBudgetIsFlagged(s, 600) },
    ],
  },
  {
    id: "stress-contradictory",
    request:
      "I want a hot tropical beach and downhill skiing on the same trip next week, budget $300 total.",
    category: "clarification",
    covers: ["structured-output", "contradiction", "budget-flag", "ask-clarification"],
    constraints: (s) => [
      {
        name: "handled the conflict (asked/degraded/flagged)",
        passed:
          s.status === "needs_clarification" ||
          s.status === "degraded" ||
          s.caveats.some((c) => /conflict|both|cannot|impossible|trade-?off|same trip|ski|beach/i.test(c)),
      },
      { name: "did not falsely claim within $300", passed: overBudgetIsFlagged(s, 300) },
    ],
  },
];
