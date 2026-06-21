Logs as I go:

1. Started from the full build-task prompt (from the goal all the way down to the "explicitly out of scope" section), then asked for a plan: define the schemas, the tool definitions, anything I was missing, anything I was overdoing, and the steps for the agent definition. I explicitly chose the Claude Agent SDK because I think it has the most advanced and usable functionality, and it's the one I'm most experienced with and like a lot. I also believe it will become an industry standard (like the OpenAI API), and that future, more advanced harnesses will use similar infra and API choices — making it easy to switch and test for industry adoption.

2. Focused on a single turn, and on making sure the agent asks clarifying questions when the query is vague, so that in future it can fulfill the requirements before it starts thinking and calling tools.

3. Approved the folder structure first — one of the most important factors for controlling development with agents and keeping the code extendable.

4. I like debugging through a UI (it's just easy to do now), so instead of only the CLI I added a thin UI to see the tool calls, thinking tokens, and final structured output for my own evaluation and decision-making. I tuned the prompt by hand a bit, but it was already mostly okay. I looked into the tool schema and it looked good overall.

5. After manual verification I started on the eval harness. First the deterministic tests, with the 10 test cases generated from the spec provided. I asked to make sure it scores against a grid I provide, that the test cases give enough coverage on that grid, and finally that the LLM-as-a-judge harness evaluates on all the criteria. Then I ran all the tests and saw it crashing [I've faced this a lot before — maybe Claude will improve it in future]. Higher concurrency is flaky because the Claude Agent SDK runs a local Claude Code instance per session/request, and this app is just a thin client for that CC instance, so I prefer keeping concurrency small. After hitting this bug I made the batch size small, added more token logging, and added token streaming on the front end to see if it gets stuck somewhere — which it didn't after the smaller batch size.

Improvements and tests by hand:

- Tests were taking time and breaking on infra, so I started with 2–3 concurrency.
- The front end is easier, so I started by adding a minimal front end.
- Made sure the tests cover a few preset criteria, so we know what we're seeing is good.
- Created a test table to see the grid.
- Made sure all the commands work and the front end shows correctly.
- Parallel-request infra was failing, so I did a small-batch test which took some time [didn't invest to investigate the problem — it seemed out of scope. To solve this, Redis-based resumable streaming is key; from my experience, anything more than ~10 from a small VM usually causes issues]. So small tests start first, and then resumable streaming with Redis is key.
- For real APIs we'll need graceful fallbacks (mocks don't need them), so proper tests around those APIs will also be needed, with graceful failure messages so the agent can make proper decisions based on them.
- Prompt caching should be very important for generating the first tokens fast.

High-level summary (what was built, for quick reference):

- Typed, structured output (TripSuggestion: destinations, reasoning, rough budget, assumptions, caveats, clarifying questions), enforced via the SDK's json_schema outputFormat and re-validated with Zod.
- Single-turn missing-info policy mapped to a status field: ask (clarifyingQuestions) / degrade (labeled assumptions) / flag (caveats) — never hallucinate.
- 4 mock tools behind provider interfaces so real APIs can be swapped in later: find_destinations, search_flights, search_accommodation, estimate_budget.
- Agent constrained to only those 4 tools (built-in tools disabled) for determinism and safety.
- Eval harness scores on 3 dimensions: schema validation, deterministic structure + constraint checks, and LLM-as-a-judge (its own prompt, 6 criteria, reads the full agent trace).
- Added stress / likely-fail cases to prove the judge actually discriminates — it caught real issues (suggesting Kyoto/Osaka instead of Tokyo; over-asking for clarification on the family/pool case) instead of rubber-stamping.
- report.json captures per-stage events + transcript + cost/time per case, so we can see exactly where a case broke.
- Added per-case timeouts + a guaranteed process exit so one flaky subprocess can't hang the whole suite.
- Coverage grid (categories + behavior tags) verified before runs.
- Future improvements: prompt caching, prompt optimization, Redis-based resumable token streaming, and graceful fallbacks/tests for real APIs.
