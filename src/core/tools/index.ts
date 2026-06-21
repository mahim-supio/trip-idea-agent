import { createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { findDestinationsTool } from "./find-destinations";
import { searchFlightsTool } from "./search-flights";
import { searchAccommodationTool } from "./search-accommodation";
import { estimateBudgetTool } from "./estimate-budget";

export const TRIP_TOOLS_SERVER_NAME = "trip-tools";

export const tripToolsServer = createSdkMcpServer({
  name: TRIP_TOOLS_SERVER_NAME,
  version: "0.1.0",
  tools: [
    findDestinationsTool,
    searchFlightsTool,
    searchAccommodationTool,
    estimateBudgetTool,
  ],
});

const toolNames = [
  "find_destinations",
  "search_flights",
  "search_accommodation",
  "estimate_budget",
];

// Fully-qualified MCP tool names used by allowedTools.
export const allowedTripTools = toolNames.map(
  (name) => `mcp__${TRIP_TOOLS_SERVER_NAME}__${name}`
);
