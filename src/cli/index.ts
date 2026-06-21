import { loadEnvFiles } from "../core/env";
import { runTripAgent } from "../core/agent";

loadEnvFiles();

async function readStdin(): Promise<string> {
  if (process.stdin.isTTY) return "";
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8").trim();
}

async function main() {
  const argRequest = process.argv.slice(2).join(" ").trim();
  const request = argRequest || (await readStdin());

  if (!request) {
    console.error('Usage: npm run trip "your travel request"');
    console.error('   or: echo "your travel request" | npm run trip');
    process.exit(1);
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Missing ANTHROPIC_API_KEY. Add it to .env (see .env.example).");
    process.exit(1);
  }

  const jsonOnly = process.env.TRIP_JSON_ONLY === "1";
  if (!jsonOnly) console.error(`\nRequest: ${request}\nThinking...\n`);

  const { suggestion, costUsd, numTurns, durationMs } = await runTripAgent(request, {
    onEvent: (event) => {
      if (jsonOnly) return;
      if (event.kind === "tool_use") {
        const shortName = event.name.replace(/^mcp__trip-tools__/, "");
        console.error(`  → tool: ${shortName}`);
      }
    },
  });

  process.stdout.write(JSON.stringify(suggestion, null, 2) + "\n");

  if (!jsonOnly) {
    console.error(
      `\n[meta] status=${suggestion.status} turns=${numTurns ?? "?"} ` +
        `cost=$${(costUsd ?? 0).toFixed(4)} time=${((durationMs ?? 0) / 1000).toFixed(1)}s`
    );
  }
}

main().catch((err) => {
  console.error("\nError:", err instanceof Error ? err.message : err);
  process.exit(1);
});
