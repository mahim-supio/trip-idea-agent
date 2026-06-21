import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { hotelProvider } from "../mocks/hotels";

export const searchAccommodationTool = tool(
  "search_accommodation",
  "Find mock lodging options for a destination given nights, party size, amenities (e.g. pool), and an optional nightly cap. Returns mock properties (not real bookings).",
  {
    destination: z.string().describe("Destination city/country name."),
    nights: z.number().int().min(1),
    adults: z.number().int().min(1),
    children: z.number().int().min(0).default(0),
    amenities: z
      .array(z.string())
      .optional()
      .describe('Required amenities, e.g. ["pool"], ["boutique"].'),
    maxPerNight: z.number().optional().describe("Max nightly rate in USD."),
  },
  async (args) => {
    const options = hotelProvider.search({
      destination: args.destination,
      nights: args.nights,
      adults: args.adults,
      children: args.children ?? 0,
      amenities: args.amenities,
      maxPerNight: args.maxPerNight,
    });
    return {
      content: [{ type: "text", text: JSON.stringify(options, null, 2) }],
    };
  }
);
