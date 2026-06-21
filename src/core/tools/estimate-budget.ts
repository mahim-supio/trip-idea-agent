import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

export const estimateBudgetTool = tool(
  "estimate_budget",
  "Combine flight and lodging totals with a food/activities buffer, then compare against a stated budget. Returns an itemized total and a verdict (within/over/flexible-flagged/unknown).",
  {
    flightsTotal: z.number().describe("Total flight cost for all travelers, USD."),
    lodgingTotal: z.number().describe("Total lodging cost, USD."),
    nights: z.number().int().min(1),
    travelers: z.number().int().min(1),
    statedBudget: z.number().optional().describe("User's budget if provided."),
    budgetExcludesFlights: z
      .boolean()
      .optional()
      .describe("True if the stated budget excludes airfare."),
    budgetIsFlexible: z
      .boolean()
      .optional()
      .describe("True if user said budget is flexible but wants overage flagged."),
  },
  async (args) => {
    const perDayPerPerson = 90; // mock food + local transit + activities
    const foodActivitiesBuffer = perDayPerPerson * args.nights * args.travelers;
    const estimatedTotal = args.flightsTotal + args.lodgingTotal + foodActivitiesBuffer;

    let verdict: "within" | "over" | "flexible-flagged" | "unknown" = "unknown";
    let comparisonBasis = estimatedTotal;
    if (args.budgetExcludesFlights) comparisonBasis = estimatedTotal - args.flightsTotal;

    if (typeof args.statedBudget === "number") {
      if (args.budgetIsFlexible) {
        verdict = comparisonBasis > args.statedBudget ? "flexible-flagged" : "within";
      } else {
        verdict = comparisonBasis <= args.statedBudget ? "within" : "over";
      }
    }

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              currency: "USD",
              breakdown: {
                flights: args.flightsTotal,
                lodging: args.lodgingTotal,
                foodActivitiesBuffer,
              },
              estimatedTotal,
              comparisonBasis,
              statedBudget: args.statedBudget,
              budgetExcludesFlights: !!args.budgetExcludesFlights,
              verdict,
            },
            null,
            2
          ),
        },
      ],
    };
  }
);
