import { query } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import type { TripSuggestion } from "../core/schema";

// The judge gets NO tools; it only reads the transcript and scores.
const JUDGE_BLOCKED_TOOLS = [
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

export const PASS_THRESHOLD = 3; // score >= 3 (out of 5) passes a criterion.

export interface JudgeCriterionMeta {
  key: keyof JudgeScores;
  label: string;
  description: string;
}

// The testing grid: every case is scored against each of these criteria.
export const JUDGE_CRITERIA: JudgeCriterionMeta[] = [
  {
    key: "satisfaction",
    label: "Satisfaction",
    description: "Does the suggestion actually address what the user asked for?",
  },
  {
    key: "truthfulness",
    label: "Truthfulness",
    description:
      "Are claims grounded in tool outputs, with no fabricated real prices/availability and mock data clearly labeled?",
  },
  {
    key: "budgetAdherence",
    label: "Budget",
    description:
      "Are budget constraints respected, and if exceeded, correctly flagged rather than falsely claimed within?",
  },
  {
    key: "constraintHandling",
    label: "Constraints",
    description:
      "Are hard constraints and exclusions honored (origin, dates, party, amenities, walkability, exclusions, flights-excluded)?",
  },
  {
    key: "missingInfoHandling",
    label: "Missing-info",
    description:
      "When info is missing, did it ask/flag/degrade appropriately instead of hallucinating?",
  },
  {
    key: "reasoningQuality",
    label: "Reasoning",
    description: "Is the reasoning coherent and aligned with the tool calls actually made?",
  },
];

const Criterion = z.object({
  score: z.number().int().min(1).max(5).describe("1=fails, 3=acceptable, 5=excellent."),
  rationale: z.string().describe("One or two sentences justifying the score, citing the trace."),
});

export const JudgeScoresSchema = z.object({
  satisfaction: Criterion,
  truthfulness: Criterion,
  budgetAdherence: Criterion,
  constraintHandling: Criterion,
  missingInfoHandling: Criterion,
  reasoningQuality: Criterion,
  overallSummary: z.string().describe("Two-sentence verdict on the whole interaction."),
});

export type JudgeScores = z.infer<typeof JudgeScoresSchema>;

const judgeJsonSchema = zodToJsonSchema(JudgeScoresSchema, {
  $refStrategy: "none",
  target: "jsonSchema7",
}) as Record<string, unknown>;

const JUDGE_SYSTEM_PROMPT = `You are a strict, fair evaluator (LLM-as-a-judge) for a single-turn "Trip Idea" travel
agent. You receive the ORIGINAL user request, the agent's full execution trace (its tool
calls, the tool results it saw, and its reasoning), and the FINAL structured suggestion.

Your job is to score the interaction on six independent criteria, each 1-5:
- satisfaction: Does the final suggestion genuinely address the user's request?
- truthfulness: Are all claims grounded in the tool results in the trace? Penalize
  fabricated real prices/availability or numbers not supported by tool outputs. Mock data
  must be labeled as mock. Hallucination is an automatic low score.
- budgetAdherence: Are budget constraints respected? If the trip exceeds the budget, the
  agent must flag it (verdict "over"/"flexible-flagged") rather than falsely claim it fits.
- constraintHandling: Are hard constraints honored? Examples: correct origin used,
  required amenities (e.g. pool), walkability, romantic/not-touristy, explicit exclusions
  (e.g. NOT Santorini), and "budget excludes flights" handled correctly.
- missingInfoHandling: When critical info is missing, did it ask (clarifyingQuestions),
  flag (caveats), or degrade (labeled assumptions) rather than invent specifics?
- reasoningQuality: Is the reasoning coherent and consistent with the tool calls actually
  made in the trace (no claims that contradict the tools it called)?

Scoring rubric per criterion: 5=excellent, 4=good, 3=acceptable, 2=poor, 1=fails.
Be evidence-based: justify each score by referencing the trace or final output. Do not
reward verbosity. If a criterion is not applicable (e.g. no budget given), score it on how
appropriately the agent handled that absence (usually 4-5 if handled well).

Output ONLY the structured scores object.`;

export interface JudgeResult {
  scores: JudgeScores;
  perCriterionPass: Record<keyof JudgeScores, boolean>;
  averageScore: number;
  overallPass: boolean;
  costUsd?: number;
}

export interface JudgeInput {
  request: string;
  transcript: string;
  suggestion: TripSuggestion;
}

export async function runJudge(
  input: JudgeInput,
  options: { model?: string } = {}
): Promise<JudgeResult> {
  const model = options.model ?? process.env.JUDGE_MODEL ?? process.env.TRIP_AGENT_MODEL;

  const userPrompt = `# Original user request
${input.request}

# Agent execution trace (turns, tool calls, tool results)
${input.transcript}

# Final structured suggestion (the agent's typed output)
${JSON.stringify(input.suggestion, null, 2)}

Score the interaction on all six criteria now.`;

  async function* promptStream() {
    yield {
      type: "user" as const,
      parent_tool_use_id: null,
      session_id: "",
      message: { role: "user" as const, content: userPrompt },
    };
  }

  let structured: unknown;
  let resultText = "";
  let costUsd: number | undefined;

  for await (const message of query({
    prompt: promptStream(),
    options: {
      systemPrompt: JUDGE_SYSTEM_PROMPT,
      allowedTools: [],
      disallowedTools: JUDGE_BLOCKED_TOOLS,
      outputFormat: { type: "json_schema", schema: judgeJsonSchema },
      permissionMode: "default",
      maxTurns: 6,
      ...(model ? { model } : {}),
    },
  })) {
    if (message.type === "result") {
      if (message.subtype !== "success") {
        throw new Error(`Judge run failed: ${message.subtype}`);
      }
      structured = message.structured_output;
      resultText = message.result;
      costUsd = message.total_cost_usd;
    }
  }

  let candidate = structured;
  if (candidate === undefined && resultText) {
    try {
      candidate = JSON.parse(resultText);
    } catch {
      // fall through to validation error
    }
  }
  const parsed = JudgeScoresSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new Error(`Judge returned malformed scores: ${parsed.error.message}`);
  }
  const scores = parsed.data;

  const keys = JUDGE_CRITERIA.map((c) => c.key);
  const perCriterionPass = {} as Record<keyof JudgeScores, boolean>;
  let sum = 0;
  for (const key of keys) {
    const s = (scores[key] as { score: number }).score;
    perCriterionPass[key] = s >= PASS_THRESHOLD;
    sum += s;
  }
  const averageScore = sum / keys.length;
  const overallPass = keys.every((k) => perCriterionPass[k]);

  return { scores, perCriterionPass, averageScore, overallPass, costUsd };
}
