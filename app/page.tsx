"use client";

import { useRef, useState } from "react";
import type { TripSuggestion } from "@/core/schema";

const EXAMPLES = [
  "Relaxing beach week in February under $2000 for two, leaving from JFK. Want a nice hotel.",
  "Long weekend in Europe, flying from SFO. Walkable city, great food, boutique hotel under $300/night.",
  "Family of 4 (kids 6 and 9), warm weather over spring break, ~$5k all-in. Need a place with a pool.",
  "Anniversary trip in May, somewhere romantic and not too touristy. We hated Santorini. Budget flexible but flag if it's blowing past $4k.",
  "Tokyo for 8 days in November, two adults, $6k budget excluding flights. We've been once before.",
  "Cheap.",
];

const STATUS_COLOR: Record<TripSuggestion["status"], string> = {
  ok: "var(--accent-2)",
  degraded: "var(--warn)",
  needs_clarification: "var(--accent)",
};

type Step =
  | { kind: "thinking"; text: string }
  | { kind: "tool_use"; name: string; input: unknown }
  | { kind: "tool_result"; name?: string; content: string };

const shortTool = (n?: string) => (n ? n.replace(/^mcp__trip-tools__/, "") : "tool");

interface Meta {
  costUsd?: number;
  numTurns?: number;
  durationMs?: number;
}

export default function Page() {
  const [request, setRequest] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [steps, setSteps] = useState<Step[]>([]);
  const [suggestion, setSuggestion] = useState<TripSuggestion | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const stepsRef = useRef<Step[]>([]);

  function setStepsBoth(next: Step[]) {
    stepsRef.current = next;
    setSteps(next);
  }

  function appendThinking(delta: string) {
    const cur = stepsRef.current;
    const last = cur[cur.length - 1];
    if (last && last.kind === "thinking") {
      const updated = [...cur.slice(0, -1), { ...last, text: last.text + delta }];
      setStepsBoth(updated);
    } else {
      setStepsBoth([...cur, { kind: "thinking", text: delta }]);
    }
  }

  function handleEvent(evt: Record<string, unknown>) {
    switch (evt.type) {
      case "token":
      case "thinking":
        appendThinking(String(evt.text ?? ""));
        break;
      case "tool_use":
        setStepsBoth([
          ...stepsRef.current,
          { kind: "tool_use", name: String(evt.name), input: evt.input },
        ]);
        break;
      case "tool_result":
        setStepsBoth([
          ...stepsRef.current,
          { kind: "tool_result", name: evt.name as string | undefined, content: String(evt.content ?? "") },
        ]);
        break;
      case "result":
        setSuggestion(evt.suggestion as TripSuggestion);
        setMeta(evt.meta as Meta);
        break;
      case "error":
        setError(String(evt.error ?? "Agent failed."));
        break;
    }
  }

  async function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    setLoading(true);
    setError(null);
    setSuggestion(null);
    setMeta(null);
    setStepsBoth([]);

    try {
      const res = await fetch("/api/trip", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ request: trimmed }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error ?? `Request failed (${res.status}).`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            handleEvent(JSON.parse(line));
          } catch {
            // ignore partial/non-JSON line
          }
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main style={{ maxWidth: 880, margin: "0 auto", padding: "48px 24px 96px" }}>
      <header style={{ marginBottom: 8 }}>
        <h1 style={{ margin: 0, fontSize: 32 }}>Trip Idea Agent</h1>
        <p style={{ color: "var(--muted)", marginTop: 8 }}>
          One natural-language request &rarr; one structured travel suggestion. Powered by the
          Claude Agent SDK with mock tools (no real bookings).
        </p>
      </header>

      <section style={panel}>
        <textarea
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder="e.g. Long weekend in Europe from SFO, walkable, great food, boutique hotel under $300/night."
          rows={3}
          style={textarea}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") submit(request);
          }}
        />
        <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 12 }}>
          <button onClick={() => submit(request)} disabled={loading || !request.trim()} style={button}>
            {loading ? "Planning…" : "Plan trip"}
          </button>
          <span style={{ color: "var(--muted)", fontSize: 13 }}>⌘/Ctrl + Enter</span>
        </div>

        <div style={{ marginTop: 16 }}>
          <div style={{ color: "var(--muted)", fontSize: 13, marginBottom: 8 }}>Try an example:</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {EXAMPLES.map((ex) => (
              <button
                key={ex}
                onClick={() => {
                  setRequest(ex);
                  submit(ex);
                }}
                disabled={loading}
                style={chip}
                title={ex}
              >
                {ex.length > 46 ? ex.slice(0, 44) + "…" : ex}
              </button>
            ))}
          </div>
        </div>
      </section>

      {(steps.length > 0 || loading) && (
        <section style={{ ...panel, marginTop: 24 }}>
          <div style={sectionTitle}>
            Live activity {loading ? "· streaming…" : "· done"}
          </div>
          <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
            {steps.map((s, i) => (
              <ActivityStep key={i} step={s} />
            ))}
            {loading && <span style={{ color: "var(--muted)" }}>▍</span>}
          </div>
        </section>
      )}

      {error && (
        <div style={{ ...panel, borderColor: "var(--danger)" }}>
          <strong style={{ color: "var(--danger)" }}>Error:</strong> {error}
        </div>
      )}

      {suggestion && (
        <section style={{ ...panel, marginTop: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ ...badge, background: STATUS_COLOR[suggestion.status], color: "#0b1020" }}>
              {suggestion.status.replace("_", " ")}
            </span>
            {meta && (
              <span style={{ color: "var(--muted)", fontSize: 13 }}>
                {meta.numTurns ?? "?"} turns · ${(meta.costUsd ?? 0).toFixed(4)} ·{" "}
                {((meta.durationMs ?? 0) / 1000).toFixed(1)}s
              </span>
            )}
          </div>

          <h2 style={{ marginTop: 16, marginBottom: 4 }}>{suggestion.summary}</h2>

          <BudgetBar budget={suggestion.budget} />

          {suggestion.destinations.length > 0 && (
            <div style={{ display: "grid", gap: 12, marginTop: 16 }}>
              {suggestion.destinations.map((d, i) => (
                <div key={i} style={card}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                    <strong style={{ fontSize: 18 }}>
                      {d.name} <span style={{ color: "var(--muted)", fontWeight: 400 }}>· {d.country}</span>
                    </strong>
                  </div>
                  <p style={{ margin: "8px 0", color: "var(--text)" }}>{d.whyRecommended}</p>
                  <p style={{ margin: "0 0 8px", color: "var(--muted)", fontSize: 14 }}>
                    Best fit: {d.bestForThisRequest}
                  </p>
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: 14 }}>
                    {d.estimatedFlight && (
                      <span>
                        ✈️ {d.estimatedFlight.carrierMock} · ${d.estimatedFlight.roundTripPrice} (
                        {d.estimatedFlight.pax} pax)
                      </span>
                    )}
                    {d.estimatedStay && (
                      <span>
                        🏨 {d.estimatedStay.hotelMock} · ${d.estimatedStay.perNight}/night ×{" "}
                        {d.estimatedStay.nights}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <Detail title="Reasoning" body={suggestion.reasoning} />
          <ListBlock title="Clarifying questions" items={suggestion.clarifyingQuestions} accent="var(--accent)" />
          <ListBlock title="Assumptions" items={suggestion.assumptions} accent="var(--warn)" />
          <ListBlock title="Caveats" items={suggestion.caveats} accent="var(--muted)" />
        </section>
      )}
    </main>
  );
}

function ActivityStep({ step }: { step: Step }) {
  if (step.kind === "thinking") {
    return (
      <div style={{ ...card, background: "transparent", border: "none", padding: 0 }}>
        <span style={{ color: "var(--muted)", fontSize: 13 }}>💭 thinking</span>
        <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap", color: "var(--text)" }}>{step.text}</p>
      </div>
    );
  }
  if (step.kind === "tool_use") {
    return (
      <div style={{ ...card, borderColor: "var(--accent)" }}>
        <strong style={{ color: "var(--accent)" }}>→ {shortTool(step.name)}</strong>
        <pre style={pre}>{JSON.stringify(step.input, null, 2)}</pre>
      </div>
    );
  }
  return (
    <div style={card}>
      <span style={{ color: "var(--accent-2)", fontSize: 13 }}>✓ {shortTool(step.name)} result</span>
      <pre style={pre}>{step.content.length > 600 ? step.content.slice(0, 600) + "\n…" : step.content}</pre>
    </div>
  );
}

function BudgetBar({ budget }: { budget: TripSuggestion["budget"] }) {
  const verdictColor =
    budget.verdict === "within"
      ? "var(--accent-2)"
      : budget.verdict === "over"
        ? "var(--danger)"
        : budget.verdict === "flexible-flagged"
          ? "var(--warn)"
          : "var(--muted)";
  return (
    <div style={{ ...card, marginTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <strong>Budget</strong>
        <span style={{ color: verdictColor, fontWeight: 600 }}>{budget.verdict}</span>
      </div>
      <div style={{ marginTop: 8, fontSize: 14, color: "var(--muted)" }}>
        {budget.stated != null && <>Stated: ${budget.stated.toLocaleString()} · </>}
        Estimated total: <strong style={{ color: "var(--text)" }}>${budget.estimatedTotal.toLocaleString()}</strong>{" "}
        (flights ${budget.breakdown.flights.toLocaleString()} · lodging ${budget.breakdown.lodging.toLocaleString()} ·
        food/activities ${budget.breakdown.foodActivitiesBuffer.toLocaleString()})
      </div>
    </div>
  );
}

function Detail({ title, body }: { title: string; body: string }) {
  if (!body) return null;
  return (
    <div style={{ marginTop: 16 }}>
      <div style={sectionTitle}>{title}</div>
      <p style={{ margin: 0, color: "var(--text)" }}>{body}</p>
    </div>
  );
}

function ListBlock({ title, items, accent }: { title: string; items: string[]; accent: string }) {
  if (!items?.length) return null;
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ ...sectionTitle, color: accent }}>{title}</div>
      <ul style={{ margin: "4px 0 0", paddingLeft: 20 }}>
        {items.map((it, i) => (
          <li key={i} style={{ color: "var(--text)" }}>
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

const panel: React.CSSProperties = {
  background: "var(--panel)",
  border: "1px solid var(--border)",
  borderRadius: 14,
  padding: 20,
  marginTop: 16,
};
const textarea: React.CSSProperties = {
  width: "100%",
  background: "var(--panel-2)",
  color: "var(--text)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 12,
  fontSize: 15,
  resize: "vertical",
  fontFamily: "inherit",
};
const button: React.CSSProperties = {
  background: "var(--accent)",
  color: "#0b1020",
  border: "none",
  borderRadius: 10,
  padding: "10px 18px",
  fontWeight: 600,
  fontSize: 15,
  cursor: "pointer",
};
const chip: React.CSSProperties = {
  background: "var(--panel-2)",
  color: "var(--text)",
  border: "1px solid var(--border)",
  borderRadius: 999,
  padding: "6px 12px",
  fontSize: 13,
  cursor: "pointer",
};
const card: React.CSSProperties = {
  background: "var(--panel-2)",
  border: "1px solid var(--border)",
  borderRadius: 10,
  padding: 14,
};
const pre: React.CSSProperties = {
  margin: "8px 0 0",
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  fontSize: 12,
  color: "var(--muted)",
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
};
const badge: React.CSSProperties = {
  borderRadius: 999,
  padding: "4px 12px",
  fontSize: 13,
  fontWeight: 700,
  textTransform: "capitalize",
};
const sectionTitle: React.CSSProperties = {
  fontSize: 13,
  textTransform: "uppercase",
  letterSpacing: 0.5,
  color: "var(--muted)",
  marginBottom: 4,
};
