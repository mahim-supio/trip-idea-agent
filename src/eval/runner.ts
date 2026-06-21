import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFiles } from "../core/env";
import { runTripAgent, type AgentEvent } from "../core/agent";
import {
  EVAL_CASES,
  type CaseCategory,
  type Check,
  type CoverageTag,
  type EvalCase,
} from "./cases";
import { schemaChecks, score } from "./scorers";
import { JUDGE_CRITERIA, runJudge, type JudgeResult } from "./judge";

loadEnvFiles();

interface Args {
  caseId?: string;
  limit?: number;
  judge: boolean;
  batchSize: number;
  coverageOnly: boolean;
}

function parseArgs(argv: string[]): Args {
  // Batch semantics: run `batchSize` cases at once, await the batch, then start
  // the next. Default 2 to keep subprocess pressure low.
  const args: Args = { judge: true, batchSize: 2, coverageOnly: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--case") args.caseId = argv[++i];
    else if (a === "--limit") args.limit = Number(argv[++i]);
    else if (a === "--batch-size" || a === "--concurrency") args.batchSize = Number(argv[++i]);
    else if (a === "--no-judge") args.judge = false;
    else if (a === "--judge") args.judge = true;
    else if (a === "--coverage") args.coverageOnly = true;
  }
  return args;
}

const CATEGORIES: CaseCategory[] = ["critical", "normal", "short", "clarification"];
const ALL_COVERAGE: CoverageTag[] = [
  "structured-output",
  "budget-flag",
  "exclusion",
  "amenity",
  "walkability",
  "flights-excluded",
  "origin-pricing",
  "nearby-addon",
  "missing-info",
  "degrade",
  "ask-clarification",
  "contradiction",
];

function printCoverage(cases: EvalCase[]) {
  console.log("\n========= TEST COVERAGE GRID =========\n");
  console.log("By category:");
  for (const cat of CATEGORIES) {
    const ids = cases.filter((c) => c.category === cat).map((c) => c.id);
    console.log(`  ${cat.padEnd(13)} (${ids.length}): ${ids.join(", ") || "—"}`);
  }
  console.log("\nBy coverage tag (which pipeline behavior each verifies):");
  for (const tag of ALL_COVERAGE) {
    const ids = cases.filter((c) => c.covers.includes(tag)).map((c) => c.id);
    const mark = ids.length ? "" : "  <-- NOT COVERED";
    console.log(`  ${tag.padEnd(18)} (${ids.length})${mark}`);
  }
  const missingCat = CATEGORIES.filter((cat) => !cases.some((c) => c.category === cat));
  const missingTag = ALL_COVERAGE.filter((tag) => !cases.some((c) => c.covers.includes(tag)));
  console.log(
    `\nCoverage check: ${missingCat.length === 0 ? "ALL categories present" : "MISSING categories: " + missingCat.join(", ")}` +
      ` | ${missingTag.length === 0 ? "all tags covered" : "missing tags: " + missingTag.join(", ")}\n`
  );
}

interface CaseResult {
  id: string;
  request: string;
  category: CaseCategory;
  covers: CoverageTag[];
  ran: boolean; // schema validation: did the typed output parse?
  error?: string;
  judgeError?: string;
  status?: string;
  structure: { checks: Check[]; score: number };
  constraints: { checks: Check[]; score: number };
  judge?: JudgeResult;
  costUsd?: number;
  durationMs?: number;
  // Diagnostic capture: the streamed activity (thinking text, tool calls, full
  // tool responses) so the report shows exactly where a case broke.
  events: AgentEvent[];
  transcript?: string;
}

const AGENT_TIMEOUT_MS = 200_000;
const JUDGE_TIMEOUT_MS = 120_000;

// Guards against an SDK subprocess that exits without completing its iterator,
// which would otherwise hang the whole suite (Promise.all never resolves).
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms / 1000}s`)), ms).unref()
    ),
  ]);
}

async function runCase(c: EvalCase, useJudge: boolean): Promise<CaseResult> {
  let suggestion;
  let transcript = "";
  let agentCost = 0;
  let durationMs: number | undefined;
  // Accumulate streamed events even if the agent later throws/times out, so the
  // report shows what the agent did before it broke.
  const events: AgentEvent[] = [];
  try {
    const res = await withTimeout(
      runTripAgent(c.request, { maxTurns: 24, onEvent: (e) => events.push(e) }),
      AGENT_TIMEOUT_MS,
      `agent[${c.id}]`
    );
    suggestion = res.suggestion;
    transcript = res.transcript;
    agentCost = res.costUsd ?? 0;
    durationMs = res.durationMs;
  } catch (err) {
    return {
      id: c.id,
      request: c.request,
      category: c.category,
      covers: c.covers,
      ran: false,
      error: err instanceof Error ? err.message : String(err),
      structure: { checks: [], score: 0 },
      constraints: { checks: [], score: 0 },
      events,
    };
  }

  const sChecks = schemaChecks(suggestion);
  const cChecks = c.constraints(suggestion);

  // Judge failures must not invalidate the deterministic results.
  let judge: JudgeResult | undefined;
  let judgeError: string | undefined;
  let judgeCost = 0;
  if (useJudge) {
    try {
      judge = await withTimeout(
        runJudge({ request: c.request, transcript, suggestion }),
        JUDGE_TIMEOUT_MS,
        `judge[${c.id}]`
      );
      judgeCost = judge.costUsd ?? 0;
    } catch (err) {
      judgeError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    id: c.id,
    request: c.request,
    category: c.category,
    covers: c.covers,
    ran: true,
    judgeError,
    status: suggestion.status,
    structure: { checks: sChecks, score: score(sChecks) },
    constraints: { checks: cChecks, score: score(cChecks) },
    judge,
    costUsd: agentCost + judgeCost,
    durationMs,
    events,
    transcript,
  };
}

// Batch processing: run `batchSize` cases concurrently, await the whole batch,
// then start the next batch.
async function runBatches(
  cases: EvalCase[],
  useJudge: boolean,
  batchSize: number
): Promise<CaseResult[]> {
  const results: CaseResult[] = [];
  const size = Math.max(1, batchSize);
  for (let i = 0; i < cases.length; i += size) {
    const batch = cases.slice(i, i + size);
    process.stderr.write(
      `\n-- batch ${Math.floor(i / size) + 1} (${batch.map((c) => c.id).join(", ")}) --\n`
    );
    const batchResults = await Promise.all(batch.map((c) => runCase(c, useJudge)));
    results.push(...batchResults);
  }
  return results;
}

const pct = (n: number) => `${Math.round(n * 100)}%`;
const bar = (n: number) => "█".repeat(Math.round(n * 10)) + "░".repeat(10 - Math.round(n * 10));

function printDeterministic(results: CaseResult[]) {
  console.log("\n========= DETERMINISTIC CHECKS (schema + structure + constraints) =========\n");
  console.log(
    "Case                            Category      Schema Struct Constr  Status               Cost     Time"
  );
  console.log("-".repeat(108));
  for (const r of results) {
    const id = r.id.padEnd(31);
    const cat = r.category.padEnd(13);
    const schema = (r.ran ? "PASS" : "FAIL").padEnd(6);
    const st = pct(r.structure.score).padStart(6);
    const cc = pct(r.constraints.score).padStart(6);
    const status = (
      r.ran ? `${r.status ?? "?"}${r.judgeError ? " (judge err)" : ""}` : `ERR:${r.error?.slice(0, 14)}`
    ).padEnd(20);
    const cost = `$${(r.costUsd ?? 0).toFixed(3)}`.padStart(7);
    const time = `${((r.durationMs ?? 0) / 1000).toFixed(0)}s`.padStart(5);
    console.log(`${id} ${cat} ${schema} ${st} ${cc}  ${status} ${cost} ${time}`);
  }
}

function printJudgeGrid(results: CaseResult[]) {
  const judged = results.filter((r) => r.judge);
  if (judged.length === 0) return;
  console.log("\n========= LLM-AS-JUDGE GRID (scores 1-5) =========\n");
  const headers = JUDGE_CRITERIA.map((c) => c.label.slice(0, 10).padStart(11)).join("");
  console.log("Case                          " + headers + "    Avg  Pass");
  console.log("-".repeat(30 + JUDGE_CRITERIA.length * 11 + 12));
  for (const r of judged) {
    const id = r.id.slice(0, 29).padEnd(30);
    const cells = JUDGE_CRITERIA.map((c) => {
      const s = (r.judge!.scores[c.key] as { score: number }).score;
      return String(s).padStart(11);
    }).join("");
    const avg = r.judge!.averageScore.toFixed(1).padStart(7);
    const pass = r.judge!.overallPass ? "  ✓" : "  ✗";
    console.log(`${id}${cells}${avg}${pass}`);
  }
  console.log("\nCriteria legend:");
  for (const c of JUDGE_CRITERIA) console.log(`  ${c.label}: ${c.description}`);
}

function printFailures(results: CaseResult[]) {
  const constraintFails = results.flatMap((r) =>
    r.constraints.checks.filter((c) => !c.passed).map((c) => `  [${r.id}] constraint: ${c.name}`)
  );
  const judgeFails = results.flatMap((r) =>
    r.judge
      ? JUDGE_CRITERIA.filter((c) => !r.judge!.perCriterionPass[c.key]).map(
          (c) =>
            `  [${r.id}] judge:${c.label} = ${(r.judge!.scores[c.key] as { score: number }).score}/5 — ${(r.judge!.scores[c.key] as { rationale: string }).rationale}`
        )
      : []
  );
  const judgeErrors = results
    .filter((r) => r.judgeError)
    .map((r) => `  [${r.id}] judge error: ${r.judgeError}`);
  if (constraintFails.length || judgeFails.length || judgeErrors.length) {
    console.log("\n========= FAILED CHECKS =========\n");
    [...constraintFails, ...judgeFails, ...judgeErrors].forEach((l) => console.log(l));
  }
}

function printByCategory(results: CaseResult[]) {
  console.log("\n========= RESULTS BY CATEGORY =========\n");
  console.log("Category      Cases  Constr  Judge   JudgePass");
  console.log("-".repeat(48));
  for (const cat of CATEGORIES) {
    const rs = results.filter((r) => r.category === cat);
    if (rs.length === 0) continue;
    const constr = rs.reduce((a, r) => a + r.constraints.score, 0) / rs.length;
    const judged = rs.filter((r) => r.judge);
    const judgeAvg = judged.length
      ? judged.reduce((a, r) => a + r.judge!.averageScore, 0) / judged.length
      : 0;
    const judgePass = judged.length
      ? judged.filter((r) => r.judge!.overallPass).length / judged.length
      : 0;
    console.log(
      `${cat.padEnd(13)} ${String(rs.length).padStart(5)}  ${pct(constr).padStart(6)}  ${judgeAvg.toFixed(1).padStart(5)}  ${pct(judgePass).padStart(8)}`
    );
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  let cases = EVAL_CASES;
  if (args.caseId) cases = cases.filter((c) => c.id === args.caseId);
  if (args.limit) cases = cases.slice(0, args.limit);
  if (cases.length === 0) {
    console.error(`No matching cases. Available: ${EVAL_CASES.map((c) => c.id).join(", ")}`);
    process.exit(1);
  }
  const batchSize = args.caseId ? 1 : args.batchSize;

  // Cheap, no-API coverage verification (and early exit).
  printCoverage(cases);
  if (args.coverageOnly) return;

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Missing ANTHROPIC_API_KEY. Add it to .env (see .env.example).");
    process.exit(1);
  }

  console.error(
    `\nTrip Idea Agent — eval harness\n  cases=${cases.length} judge=${args.judge} batchSize=${batchSize}\n`
  );
  const started = Date.now();
  const results = await runBatches(cases, args.judge, batchSize);

  printDeterministic(results);
  if (args.judge) printJudgeGrid(results);
  printFailures(results);
  printByCategory(results);

  const avgStructure = results.reduce((a, r) => a + r.structure.score, 0) / results.length;
  const avgConstraint = results.reduce((a, r) => a + r.constraints.score, 0) / results.length;
  const schemaPassRate = results.filter((r) => r.ran).length / results.length;
  const judged = results.filter((r) => r.judge);
  const avgJudge = judged.length
    ? judged.reduce((a, r) => a + r.judge!.averageScore, 0) / judged.length
    : 0;
  const judgePassRate = judged.length
    ? judged.filter((r) => r.judge!.overallPass).length / judged.length
    : 0;
  const totalCost = results.reduce((a, r) => a + (r.costUsd ?? 0), 0);

  console.log("\n========= SUMMARY =========\n");
  console.log(`Schema validation pass:   ${bar(schemaPassRate)} ${pct(schemaPassRate)}`);
  console.log(`Avg structure validity:   ${bar(avgStructure)} ${pct(avgStructure)}`);
  console.log(`Avg constraint adherence: ${bar(avgConstraint)} ${pct(avgConstraint)}`);
  if (judged.length) {
    console.log(`Avg judge score:          ${avgJudge.toFixed(2)}/5`);
    console.log(`Judge overall pass:       ${bar(judgePassRate)} ${pct(judgePassRate)}`);
  }
  console.log(
    `\ncost=$${totalCost.toFixed(3)}   time=${((Date.now() - started) / 1000).toFixed(0)}s\n`
  );

  const report = {
    generatedAt: new Date().toISOString(),
    config: { cases: cases.length, judge: args.judge, batchSize },
    summary: {
      schemaPassRate,
      avgStructure,
      avgConstraint,
      avgJudge,
      judgePassRate,
      totalCostUsd: totalCost,
    },
    results,
  };
  const outPath = join(process.cwd(), "src", "eval", "report.json");
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(`Full report written to ${outPath}\n`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Eval runner crashed:", err);
    process.exit(1);
  });
