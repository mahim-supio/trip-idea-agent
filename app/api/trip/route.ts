import { runTripAgent, type AgentEvent } from "@/core/agent";

export const runtime = "nodejs";
export const maxDuration = 300;

// Streams newline-delimited JSON events so the UI can show live progress:
//   { type: "token" | "thinking" | "text" | "tool_use" | "tool_result", ... }
//   { type: "result", suggestion, meta }
//   { type: "error", error }
export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json(
      { error: "Server is missing ANTHROPIC_API_KEY. Add it to .env." },
      { status: 500 }
    );
  }

  let body: { request?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const request = typeof body.request === "string" ? body.request.trim() : "";
  if (!request) {
    return Response.json(
      { error: "Field 'request' is required and must be a non-empty string." },
      { status: 400 }
    );
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(JSON.stringify(obj) + "\n"));

      try {
        const result = await runTripAgent(request, {
          includePartialMessages: true,
          onEvent: (event: AgentEvent) => send({ type: event.kind, ...event }),
        });
        send({
          type: "result",
          suggestion: result.suggestion,
          meta: {
            costUsd: result.costUsd,
            numTurns: result.numTurns,
            durationMs: result.durationMs,
          },
        });
      } catch (err) {
        send({ type: "error", error: err instanceof Error ? err.message : "Agent failed." });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
