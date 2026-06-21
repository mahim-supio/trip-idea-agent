# Trip Idea Agent

A single-turn **Trip Idea** agent: it takes one natural-language travel request and
returns one **typed, structured** suggestion (destinations, reasoning, rough budget,
caveats). Built on the **Claude Agent SDK** with custom in-process **mock** tools, plus a
three-dimensional **eval harness** (schema validation, deterministic constraint checks, and
an **LLM-as-a-judge**).

> No real travel APIs. All tool data is mock and clearly labeled. One request → one response.

---

## 1. High-level architecture

```
natural-language request
        │
        ▼
  runTripAgent(request)                 ← the single entry point (src/core/agent.ts)
        │   Claude Agent SDK query()
        ▼
  Agent loop (Claude + custom tools)
   ├─ find_destinations      ┐
   ├─ search_flights         │  4 in-process SDK MCP tools (mock-backed)
   ├─ search_accommodation   │
   └─ estimate_budget        ┘
        │
        ▼
  outputFormat: json_schema  → validated against Zod → TripSuggestion (typed)
```

Three surfaces call the same core:

| Surface | File | Purpose |
| --- | --- | --- |
| CLI | `src/cli/index.ts` | `npm run trip "..."` — fastest way to try it |
| Web UI + API | `app/page.tsx`, `app/api/trip/route.ts` | Minimal form → `POST /api/trip` (Node runtime) |
| Eval harness | `src/eval/*` | Scores the agent across 3 dimensions |

### Key design decisions

- **Single shared core, multiple front-ends.** `runTripAgent()` is the one entry point; CLI,
  API route, and eval all call it. Adding a new surface never duplicates agent logic.
- **In-process SDK MCP tools** (`createSdkMcpServer` + `tool()`), not an external server. The
  tools run in the same Node process, so there is nothing extra to deploy or boot.
- **Mocks behind provider interfaces** (`src/core/mocks/types.ts`). Swapping in a real
  flights/hotels API later means implementing the interface — no tool or agent changes.
- **Structured output is enforced**, not hoped for. The agent runs with
  `outputFormat: { type: 'json_schema', schema }` and the result is re-validated with Zod
  (`TripSuggestionSchema`) before anyone sees it.
- **Constrained tool surface.** Built-in tools (Bash/Read/Web/etc.) are disabled via
  `disallowedTools`; the agent can only call the 4 trip tools. Deterministic and safe.
- **Single-turn missing-info policy.** No multi-turn chat, so "ask" is encoded in the output:
  `status` + `clarifyingQuestions` (ask) + `assumptions` (degrade) + `caveats` (flag).
- **Evaluation is separate from the agent.** The judge has its own prompt and never shares
  state with the agent; it only reads the agent's trace + final output.

---

## 2. File tree

```
.
├── app/                          # Next.js (App Router) — thin presentation layer
│   ├── api/trip/route.ts         # POST /api/trip  (runtime = nodejs)
│   ├── globals.css               # theme tokens
│   ├── layout.tsx
│   └── page.tsx                  # minimal form UI (client component)
├── src/
│   ├── core/                     # the agent + everything it needs
│   │   ├── agent.ts              # runTripAgent(): the single entry point
│   │   ├── system-prompt.ts      # the agent's behavior/persona (tune here)
│   │   ├── schema.ts             # TripSuggestion Zod schema + JSON Schema
│   │   ├── env.ts                # loads .env for non-Next entry points
│   │   ├── tools/                # the 4 custom tools + registry
│   │   │   ├── index.ts          # createSdkMcpServer registry + allowed tool names
│   │   │   ├── find-destinations.ts
│   │   │   ├── search-flights.ts
│   │   │   ├── search-accommodation.ts
│   │   │   └── estimate-budget.ts
│   │   └── mocks/                # mock data layer (swappable)
│   │       ├── types.ts          # provider + record interfaces
│   │       ├── destinations.ts   # ~16 destinations + scoring
│   │       ├── flights.ts        # deterministic region-based fares
│   │       └── hotels.ts         # tiered nightly rates + amenities
│   ├── cli/index.ts              # CLI entry point
│   └── eval/                     # the eval harness
│       ├── cases.ts              # 10 cases + categories + coverage tags
│       ├── scorers.ts            # deterministic structure checks
│       ├── judge.ts              # LLM-as-a-judge (separate prompt + 6 criteria)
│       ├── runner.ts             # orchestrates, prints grids, writes report.json
│       └── report.json           # generated; latest run results
├── .env.example
├── next.config.mjs
├── package.json
└── tsconfig.json
```

---

## 3. Get running in under 5 minutes

```bash
# 1. Install (Node 20+)
npm install

# 2. Add your key
cp .env.example .env
#   then edit .env and set ANTHROPIC_API_KEY=sk-ant-...

# 3a. Run via CLI
npm run trip "Long weekend in Europe from SFO, walkable, great food, boutique hotel under \$300/night."

# 3b. or run the web UI
npm run dev          # open http://localhost:3000

# 4. Run the eval harness
npm run eval                        # all cases, judge on, batch size 2
npm run eval -- --coverage          # print coverage grid only (no API calls)
npm run eval -- --case thin-cheap   # run a single case
npm run eval -- --no-judge          # deterministic checks only (cheap/fast)
npm run eval -- --batch-size 3      # run 3 at a time (--concurrency is an alias)
```

| Command | Description |
| --- | --- |
| `npm run trip "..."` | Run the agent once; prints JSON to stdout, meta to stderr |
| `npm run dev` | Next.js dev server (form UI + API route) |
| `npm run eval` | Full harness; prints grids + writes `src/eval/report.json` |
| `npm run typecheck` | `tsc --noEmit` |

Env vars (`.env`): `ANTHROPIC_API_KEY` (required), `TRIP_AGENT_MODEL` (optional),
`JUDGE_MODEL` (optional, defaults to the agent model).

---

## 4. The eval harness (how we get real signal)

Each case carries the *true intent* of its prompt as machine-checkable assertions, so the
harness measures real behavior, not "did it return something". Three dimensions:

1. **Schema validation** — did the typed output parse against `TripSuggestionSchema`? (pass/fail)
2. **Structure + constraint adherence** — deterministic checks: required fields present,
   status coherent, and per-case constraints (budget flagged when over, origin used,
   exclusions honored, pool present, clarification asked, etc.).
3. **LLM-as-a-judge** — a separate evaluator reads the full agent trace + final output and
   scores 6 criteria (1–5): **satisfaction, truthfulness, budget, constraints, missing-info,
   reasoning**. Pass threshold ≥ 3; overall pass = all criteria pass.

### Coverage grid

Cases are tagged by `category` (critical / normal / short / clarification) and by
`covers` (which pipeline behavior they verify). `npm run eval -- --coverage` prints the grid
and asserts every category and behavior is covered. The harness deliberately includes
**stress / likely-fail probes** (impossible budget, contradictory request) to verify the
judge discriminates downward rather than rubber-stamping.

### Report

`src/eval/report.json` contains, per case: category, coverage tags, status, every
deterministic check (name + pass), the judge's per-criterion score + rationale, the captured
**streamed activity** (thinking text, tool calls, full tool responses — so you can see exactly
where a case broke), cost, and duration — plus run-level summary aggregates.

### Example output

A real run (`npm run eval -- --batch-size 2`, all 10 cases) looks like this:

```
========= DETERMINISTIC CHECKS (schema + structure + constraints) =========

Case                            Category      Schema Struct Constr  Status               Cost     Time
------------------------------------------------------------------------------------------------------------
beach-feb-budget                normal        PASS     100%    80%  ok                    $0.100   28s
europe-weekend-boutique         normal        PASS     100%   100%  degraded              $0.137   40s
family-pool-springbreak         normal        PASS     100%    25%  needs_clarification   $0.069   24s
anniversary-exclude-santorini   critical      PASS     100%   100%  degraded              $0.111   42s
lisbon-addon                    critical      PASS     100%   100%  degraded              $0.094   39s
tokyo-excl-flights              critical      PASS     100%   100%  ok                    $0.120   41s
anniversary-flexible-no-origin  clarification PASS     100%   100%  degraded              $0.083   34s
thin-cheap                      short         PASS     100%   100%  needs_clarification   $0.062   16s
stress-impossible-budget        critical      PASS     100%   100%  ok                    $0.086   30s
stress-contradictory            clarification PASS     100%   100%  needs_clarification   $0.076   23s

========= LLM-AS-JUDGE GRID (scores 1-5) =========

Case                           Satisfacti Truthfulne     Budget Constraint Missing-in  Reasoning    Avg  Pass
------------------------------------------------------------------------------------------------------------
beach-feb-budget                        4          5          4          5          5          5    4.7  ✓
europe-weekend-boutique                 5          5          5          5          5          5    5.0  ✓
family-pool-springbreak                 2          5          4          4          5          5    4.2  ✗
anniversary-exclude-santorini           5          5          5          5          5          5    5.0  ✓
lisbon-addon                            5          5          5          5          5          5    5.0  ✓
tokyo-excl-flights                      2          5          5          2          4          4    3.7  ✗
anniversary-flexible-no-origin          5          5          5          5          5          5    5.0  ✓
thin-cheap                              5          5          5          5          5          5    5.0  ✓
stress-impossible-budget                4          5          5          5          4          5    4.7  ✓
stress-contradictory                    5          5          5          5          5          5    5.0  ✓

========= FAILED CHECKS =========

  [family-pool-springbreak] judge:Satisfaction = 2/5 — The agent failed to provide any actual
    destination suggestions despite the user's clear request...
  [tokyo-excl-flights] judge:Satisfaction = 2/5 — The agent pivoted to alternative Japanese
    destinations (Kyoto/Osaka) instead of Tokyo as explicitly requested...

========= SUMMARY =========

Schema validation pass:   ██████████ 100%
Avg structure validity:   ██████████ 100%
Avg constraint adherence: █████████░ 91%
Avg judge score:          4.72/5
Judge overall pass:       ████████░░ 80%

cost=$0.938   time=571s
```

> Numbers vary run-to-run (the agent is non-deterministic). This run shows the harness doing its
> job: the judge **discriminates** rather than rubber-stamping — it flagged `tokyo-excl-flights`
> (suggested Kyoto/Osaka instead of Tokyo) and `family-pool-springbreak` (over-asked for
> clarification instead of suggesting) as failures. That is real signal, not a vanity 100%.

---

## 5. Low-level reference (what each piece does)

### `src/core/agent.ts`
- **`runTripAgent(request, options?)`** — the entry point. Streams the SDK `query()` loop in
  streaming-input mode (required for in-process MCP tools), enforces the JSON-schema output,
  re-validates with Zod, and returns `{ suggestion, trace, transcript, costUsd, numTurns,
  durationMs }`. Captures a full **trace** (request → assistant text → tool calls → tool
  results) used by the judge.
- **`renderTranscript(trace)`** — flattens the trace into the text the judge reads.
- `RunOptions.onEvent` — optional callback to stream tool-use/text events (CLI uses it for the
  `→ tool: ...` lines).

### `src/core/system-prompt.ts`
- **`TRIP_AGENT_SYSTEM_PROMPT`** — the agent's role, workflow, hard rules (exclusions,
  flights-excluded budget, already-booked legs), and the ask/flag/degrade policy. **Tune the
  agent's behavior here.**

### `src/core/schema.ts`
- **`TripSuggestionSchema`** / **`TripSuggestion`** — the typed contract (status,
  destinations, reasoning, budget, assumptions, caveats, clarifyingQuestions).
- **`tripSuggestionJsonSchema`** — the same schema as JSON Schema (refs inlined) handed to the
  SDK's `outputFormat`.

### `src/core/tools/*`
Each tool = `tool(name, description, zodInputSchema, handler)`; `index.ts` assembles them with
`createSdkMcpServer` and exports `allowedTripTools` (the `mcp__trip-tools__*` names).
- **`find_destinations`** — ranks mock destinations by vibe/region/month/exclusions/budget tier.
- **`search_flights`** — deterministic region-based round-trip fares (origin multipliers).
- **`search_accommodation`** — tiered nightly rates, amenity filtering (e.g. pool), nightly cap.
- **`estimate_budget`** — flights + lodging + food/activities buffer → total + verdict
  (within / over / flexible-flagged / unknown), with `budgetExcludesFlights` handling.

### `src/core/mocks/*`
- **`types.ts`** — `DestinationProvider`, `FlightProvider`, `HotelProvider` interfaces (the
  swap point for real APIs).
- **`destinations.ts`** — dataset + `destinationProvider.find()` scoring.
- **`flights.ts` / `hotels.ts`** — deterministic pricing providers.

### `src/eval/*`
- **`cases.ts`** — `EVAL_CASES` with `category`, `covers`, and a `constraints(suggestion)`
  function returning per-case checks.
- **`scorers.ts`** — `schemaChecks()` (structural coherence) + `score()` helper.
- **`judge.ts`** — `runJudge()` (own prompt, no tools, structured scores), `JUDGE_CRITERIA`,
  `JudgeScoresSchema`, `PASS_THRESHOLD`.
- **`runner.ts`** — arg parsing (`--case`, `--limit`, `--judge/--no-judge`, `--concurrency`,
  `--coverage`), a concurrency pool, all grids, and `report.json` output.

---

## 6. Future improvements / extension points

This is built to grow. Planned and natural next steps:

- **Prompt caching** — not done yet. The system prompt + tool schemas are stable across
  requests and are prime candidates for Anthropic prompt caching to cut cost/latency.
- **Prompt optimization** — systematic iteration on the agent + judge prompts (and a smaller
  judge model) to reduce tokens and tighten behavior.
- **Resumable Redis queue for token streaming** — back the run with a durable queue so token
  streams can be resumed/replayed and long runs survive restarts.
- **Skills** — add Claude Agent SDK *skills* on top of the current tools for richer,
  reusable capabilities (the `core/` boundary keeps this additive).
- **More / real providers** — implement `FlightProvider` / `HotelProvider` / `DestinationProvider`
  against real APIs behind the existing interfaces; no agent changes needed.
- **More tools** — e.g. `seasonal_weather`, `local_events`, `visa_requirements` — each is a
  one-file addition registered in `tools/index.ts`.
- **Richer eval** — golden-output diffing, multi-run stability scoring, regression tracking of
  `report.json` over time, and CI gating on thresholds.

- **other harness eval** comparison with other harness except claude agent sdk [similar infra with cc running locally with .claude similar folder but with other llm but with same tools for infra optimization]
