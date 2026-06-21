import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";

const FlightEstimate = z.object({
  carrierMock: z.string().describe("Mock carrier label. Clearly not a real booking."),
  roundTripPrice: z.number().describe("Round-trip price total for all travelers, USD."),
  pax: z.number().int().describe("Number of travelers priced."),
});

const StayEstimate = z.object({
  hotelMock: z.string().describe("Mock hotel/property label. Clearly not a real booking."),
  perNight: z.number().describe("Nightly rate in USD."),
  nights: z.number().int().describe("Number of nights."),
  amenities: z.array(z.string()).describe("Notable amenities, e.g. pool, walkable, boutique."),
});

const Destination = z.object({
  name: z.string(),
  country: z.string(),
  whyRecommended: z.string().describe("Why this destination fits the request."),
  bestForThisRequest: z.string().describe("The single strongest reason it matches this user."),
  estimatedFlight: FlightEstimate.optional(),
  estimatedStay: StayEstimate.optional(),
});

const Budget = z.object({
  currency: z.string().describe("ISO currency code. Always USD in this mock."),
  stated: z.number().optional().describe("Budget the user stated, if any."),
  estimatedTotal: z.number().describe("Best-effort total for the top suggestion."),
  breakdown: z.object({
    flights: z.number(),
    lodging: z.number(),
    foodActivitiesBuffer: z.number().describe("Rough buffer for food, local transit, activities."),
  }),
  verdict: z
    .enum(["within", "over", "flexible-flagged", "unknown"])
    .describe(
      "within = fits stated budget; over = exceeds it; flexible-flagged = no hard cap but worth flagging; unknown = no budget basis."
    ),
});

export const TripSuggestionSchema = z.object({
  status: z
    .enum(["ok", "needs_clarification", "degraded"])
    .describe(
      "ok = confident answer; needs_clarification = critical info missing, see clarifyingQuestions; degraded = answered on labeled assumptions."
    ),
  summary: z.string().describe("One-line headline of the suggestion."),
  destinations: z
    .array(Destination)
    .describe("Ranked candidate destinations. May be empty when status is needs_clarification."),
  reasoning: z.string().describe("How the request was interpreted and weighed."),
  budget: Budget,
  assumptions: z
    .array(z.string())
    .describe("Explicit assumptions made when info was missing (the degrade path)."),
  caveats: z.array(z.string()).describe("Risks, flags, and mock-data disclaimers."),
  clarifyingQuestions: z
    .array(z.string())
    .describe("Questions to ask the user when critical info is missing (the ask path)."),
});

export type TripSuggestion = z.infer<typeof TripSuggestionSchema>;

// JSON Schema handed to the agent via outputFormat. Refs inlined so the
// Anthropic structured-output validator receives a self-contained schema.
export const tripSuggestionJsonSchema = zodToJsonSchema(TripSuggestionSchema, {
  $refStrategy: "none",
  target: "jsonSchema7",
}) as Record<string, unknown>;
