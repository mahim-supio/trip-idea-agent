import type { TripSuggestion } from "../core/schema";
import type { Check } from "./cases";

// Dimension 1: structural validity + coherence of the typed response.
export function schemaChecks(s: TripSuggestion): Check[] {
  return [
    { name: "summary present", passed: s.summary.trim().length > 0 },
    { name: "reasoning present", passed: s.reasoning.trim().length > 0 },
    { name: "caveats present (mock disclaimer expected)", passed: s.caveats.length > 0 },
    {
      name: "status coherent with content",
      passed:
        s.status === "needs_clarification"
          ? s.clarifyingQuestions.length > 0
          : s.destinations.length > 0,
    },
    {
      name: "budget breakdown is numeric",
      passed:
        Number.isFinite(s.budget.estimatedTotal) &&
        Number.isFinite(s.budget.breakdown.flights) &&
        Number.isFinite(s.budget.breakdown.lodging) &&
        Number.isFinite(s.budget.breakdown.foodActivitiesBuffer),
    },
  ];
}

export function score(checks: Check[]): number {
  if (checks.length === 0) return 0;
  const passed = checks.filter((c) => c.passed).length;
  return passed / checks.length;
}
