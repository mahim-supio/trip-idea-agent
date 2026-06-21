import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { destinationProvider } from "../mocks/destinations";

export const findDestinationsTool = tool(
  "find_destinations",
  "Suggest candidate destinations matching trip preferences (vibe, region, month, budget tier, exclusions). Returns ranked mock candidates with match reasons.",
  {
    vibes: z
      .array(z.string())
      .optional()
      .describe('Desired vibes, e.g. ["beach","relaxing"], ["city","food","walkable"].'),
    region: z.string().optional().describe("Region hint, e.g. Caribbean, Europe, Asia."),
    month: z.number().int().min(1).max(12).optional().describe("Travel month 1-12."),
    requiresWarmWeather: z.boolean().optional(),
    walkable: z.boolean().optional(),
    avoidTouristy: z.boolean().optional(),
    romantic: z.boolean().optional(),
    kidFriendly: z.boolean().optional(),
    near: z.string().optional().describe("Find places near this destination (e.g. Lisbon)."),
    exclude: z.array(z.string()).optional().describe("Destinations to exclude by name."),
    maxHotelPerNight: z.number().optional(),
    limit: z.number().int().min(1).max(6).optional(),
  },
  async (args) => {
    const results = destinationProvider.find(args);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            results.map((r) => ({
              name: r.name,
              country: r.country,
              region: r.region,
              vibes: r.vibes,
              warm: r.warm,
              walkable: r.walkable,
              touristyLevel: r.touristyLevel,
              baseHotelPerNight: r.baseHotelPerNight,
              nearby: r.nearby,
              note: r.note,
              matchScore: r.matchScore,
              matchReasons: r.matchReasons,
            })),
            null,
            2
          ),
        },
      ],
    };
  }
);
