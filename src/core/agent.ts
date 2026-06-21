import { query, type SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import {
  TripSuggestionSchema,
  tripSuggestionJsonSchema,
  type TripSuggestion,
} from "./schema";
import { allowedTripTools, TRIP_TOOLS_SERVER_NAME, tripToolsServer } from "./tools";
import { TRIP_AGENT_SYSTEM_PROMPT } from "./system-prompt";

// Built-in tools we explicitly remove so the agent is constrained to trip tools.
const BLOCKED_BUILTIN_TOOLS = [
  "Bash",
  "Read",
  "Write",
  "Edit",
  "MultiEdit",
  "NotebookEdit",
  "Glob",
  "Grep",
  "WebSearch",
  "WebFetch",
  "Task",
  "TodoWrite",
];

export type TraceItem =
  | { step: number; role: "user"; kind: "request"; text: string }
  | { step: number; role: "assistant"; kind: "text"; text: string }
  | { step: number; role: "assistant"; kind: "tool_use"; name: string; input: unknown }
  | { step: number; role: "tool"; kind: "tool_result"; name?: string; content: string };

export interface RunResult {
  suggestion: TripSuggestion;
  raw: unknown;
  trace: TraceItem[];
  transcript: string;
  costUsd?: number;
  numTurns?: number;
  durationMs?: number;
}

export interface RunOptions {
  model?: string;
  maxTurns?: number;
  onEvent?: (event: AgentEvent) => void;
  includePartialMessages?: boolean;
}

export type AgentEvent =
  | { kind: "token"; text: string } // partial assistant text delta (live streaming)
  | { kind: "thinking"; text: string } // partial reasoning delta (live streaming)
  | { kind: "text"; text: string } // a completed assistant text block
  | { kind: "tool_use"; name: string; input: unknown }
  | { kind: "tool_result"; name?: string; content: string };

function toolResultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((block) =>
        block && typeof block === "object" && "text" in block
          ? String((block as { text: unknown }).text)
          : JSON.stringify(block)
      )
      .join("\n");
  }
  return JSON.stringify(content);
}

// Renders the trace into a compact transcript for the LLM judge.
export function renderTranscript(trace: TraceItem[]): string {
  return trace
    .map((item) => {
      switch (item.kind) {
        case "request":
          return `[USER REQUEST]\n${item.text}`;
        case "text":
          return `[ASSISTANT]\n${item.text}`;
        case "tool_use":
          return `[TOOL CALL] ${item.name}\ninput: ${JSON.stringify(item.input)}`;
        case "tool_result":
          return `[TOOL RESULT]${item.name ? ` ${item.name}` : ""}\n${item.content}`;
      }
    })
    .join("\n\n");
}

function parseStructuredOutput(value: unknown, fallbackText?: string): TripSuggestion {
  let candidate: unknown = value;
  if (candidate === undefined && fallbackText) {
    try {
      candidate = JSON.parse(fallbackText);
    } catch {
      // not JSON; fall through to validation error
    }
  }
  const parsed = TripSuggestionSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(
      `Agent returned output that did not match the TripSuggestion schema: ${parsed.error.message}`
    );
  }
  return parsed.data;
}

export async function runTripAgent(
  request: string,
  options: RunOptions = {}
): Promise<RunResult> {
  if (!request || !request.trim()) {
    throw new Error("Trip request must be a non-empty string.");
  }

  // Streaming-input mode is required for in-process SDK MCP servers.
  async function* promptStream() {
    yield {
      type: "user" as const,
      parent_tool_use_id: null,
      session_id: "",
      message: {
        role: "user" as const,
        content: request,
      },
    };
  }

  const model = options.model ?? process.env.TRIP_AGENT_MODEL;

  let resultMessage: Extract<SDKMessage, { type: "result" }> | undefined;
  const trace: TraceItem[] = [{ step: 0, role: "user", kind: "request", text: request }];
  let step = 1;
  const toolNameById = new Map<string, string>();

  for await (const message of query({
    prompt: promptStream(),
    options: {
      systemPrompt: TRIP_AGENT_SYSTEM_PROMPT,
      mcpServers: { [TRIP_TOOLS_SERVER_NAME]: tripToolsServer },
      allowedTools: allowedTripTools,
      disallowedTools: BLOCKED_BUILTIN_TOOLS,
      outputFormat: { type: "json_schema", schema: tripSuggestionJsonSchema },
      permissionMode: "default",
      maxTurns: options.maxTurns ?? 24,
      includePartialMessages: options.includePartialMessages ?? false,
      ...(model ? { model } : {}),
    },
  })) {
    if (message.type === "result") {
      resultMessage = message;
    } else if (message.type === "stream_event") {
      const ev = message.event as {
        type: string;
        delta?: { type?: string; text?: string; thinking?: string };
      };
      if (ev.type === "content_block_delta" && ev.delta) {
        if (ev.delta.type === "text_delta" && ev.delta.text) {
          options.onEvent?.({ kind: "token", text: ev.delta.text });
        } else if (ev.delta.type === "thinking_delta" && ev.delta.thinking) {
          options.onEvent?.({ kind: "thinking", text: ev.delta.thinking });
        }
      }
    } else if (message.type === "assistant") {
      for (const block of message.message.content) {
        if (block.type === "tool_use") {
          const shortName = block.name.replace(/^mcp__trip-tools__/, "");
          toolNameById.set(block.id, shortName);
          trace.push({ step: step++, role: "assistant", kind: "tool_use", name: shortName, input: block.input });
          options.onEvent?.({ kind: "tool_use", name: block.name, input: block.input });
        } else if (block.type === "text" && block.text.trim()) {
          trace.push({ step: step++, role: "assistant", kind: "text", text: block.text });
          options.onEvent?.({ kind: "text", text: block.text });
        }
      }
    } else if (message.type === "user" && typeof message.message.content !== "string") {
      for (const block of message.message.content) {
        if (block.type === "tool_result") {
          const name = toolNameById.get(block.tool_use_id);
          const content = toolResultText(block.content);
          trace.push({ step: step++, role: "tool", kind: "tool_result", name, content });
          options.onEvent?.({ kind: "tool_result", name, content });
        }
      }
    }
  }

  if (!resultMessage) {
    throw new Error("Agent produced no result message.");
  }
  if (resultMessage.subtype !== "success") {
    throw new Error(`Agent run failed: ${resultMessage.subtype}`);
  }

  const suggestion = parseStructuredOutput(
    resultMessage.structured_output,
    resultMessage.result
  );

  return {
    suggestion,
    raw: resultMessage.structured_output ?? resultMessage.result,
    trace,
    transcript: renderTranscript(trace),
    costUsd: resultMessage.total_cost_usd,
    numTurns: resultMessage.num_turns,
    durationMs: resultMessage.duration_ms,
  };
}
