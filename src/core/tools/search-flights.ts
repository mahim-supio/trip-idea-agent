import { tool } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { flightProvider } from "../mocks/flights";

export const searchFlightsTool = tool(
  "search_flights",
  "Estimate round-trip flight options between an origin and a destination for a number of passengers. Returns mock fares (not real bookings).",
  {
    origin: z.string().describe("Origin airport code or city, e.g. JFK, SFO."),
    destination: z.string().describe("Destination city/country name."),
    passengers: z.number().int().min(1).describe("Total travelers."),
    month: z.number().int().min(1).max(12).optional(),
  },
  async (args) => {
    const options = flightProvider.search(args);
    return {
      content: [{ type: "text", text: JSON.stringify(options, null, 2) }],
    };
  }
);
