# Conversational AI Agent Architecture — A Reusable Playbook (Next.js + Vercel AI SDK)

**Type:** Reference / Architecture Spec
**Audience:** Engineers building a production multi-tool, multi-mode AI assistant
**Stack target:** Next.js (App Router) · Vercel AI SDK v6 (`ai`, `@ai-sdk/react`) · Postgres + pgvector (Neon) · OpenAI + Anthropic + Inception providers
**Status:** Distilled from a production assistant ("the reference implementation"). Domain-neutral.

> This document is a **methodology extraction**. It captures the patterns, the
> "why", and the concrete code shapes for a chat-first AI agent that can: hold a
> tool-using conversation, drive the host app's UI, load behavioural "skills" from
> markdown at runtime, remember user facts via vector search, gate risky actions
> behind approval, and run cheap proactive jobs (nudges, briefings). Everything is
> rewritten for Next.js. Replace the example domain ("listings", "applications")
> with your own.

---

## 0. The seven design principles

Before any code, internalize the principles. The architecture falls out of them.

1. **One user-facing orchestrator, bounded workers only when useful.** The user talks
   to one assistant. Most capability lives in *tools* and *skills*. When work is
   genuinely parallelizable, add internal worker agents behind a typed tool such as
   `runParallelAgents`; do not expose a free-form agent graph or separate chat lanes.
2. **Skills are code-as-markdown, loaded on demand.** The system prompt carries a
   short *manifest* of skills. The agent reads one full skill body (a markdown
   playbook) per turn via a `loadSkill` tool. This keeps the base prompt small and
   lets you ship behaviour changes by editing `.md` files, not redeploying prompt
   strings.
3. **Snapshot-driven.** Each turn begins with a single, cheap read of the user's
   current state ("the snapshot") injected directly into the system prompt. The
   model never has to call a tool just to learn "where am I." Tools are for *depth*,
   the snapshot is for *breadth*.
4. **Modes before agents.** `chat`, `briefing`, `digest` are the same orchestrator
   with different prompt blocks and step budgets. Add worker agents only for bounded
   fan-out work where two specialist perspectives can run concurrently and return
   structured outputs.
5. **The agent drives the UI through typed tool outputs.** Tools return structured
   JSON; the frontend maps tool name → React component (cards) *and* tool name →
   side-effect handler (navigation, map pins, opening flows). The model "renders"
   by choosing which tool to call.
6. **Actions are explicitly gated.** Reversible/read-only = free. Share/write =
   once-per-session consent. High-stakes/sensitive = per-call approval. Crisis =
   bypass the normal loop entirely.
7. **Model choice is explicit and allowlisted.** The UI can showcase multiple providers,
   but every `modelId` is validated server-side before provider selection. Route by
   latency budget, cost, and task difficulty; do not scatter raw model strings through
   call sites.

The reference system architecture, runtime flow, and event/safety flow are captured
in the three companion diagrams in `ai-arch-diagrams/`. This document is the prose +
code that implements them.

---

## 1. High-level topology

```
┌─────────────────────────── Browser (Next.js client) ───────────────────────────┐
│  <AssistantDrawer/> mounted once in the root layout                              │
│   ├─ useAssistantChat()  → useChat() transport → POST /api/assistant/chat        │
│   ├─ tool-watcher hooks  → drive approved UX effects from completed tool output  │
│   ├─ <ChatMessageBubble> → maps tool parts → cards, including split agent panels │
│   └─ window CustomEvents  → any page can open the drawer & inject a prompt       │
└─────────────────────────────────────────────────────────────────────────────────┘
                │  (streamed UI message protocol)
                ▼
┌──────────────────────── Next.js Route Handlers (Node runtime) ───────────────────┐
│  /api/assistant/chat        → user-facing orchestrator, streaming tool loop       │
│  /api/assistant/nudge       → single streamText() (fast model), plain text        │
│  /api/assistant/suggestions → single generateObject() (fast model), JSON          │
│  /api/assistant/memory      → CRUD over the vector memory table                   │
│                                                                                    │
│  lib/ai/models.ts     → user-selectable model allowlist                           │
│  lib/ai/registry.ts   → provider selection for OpenAI / Anthropic / Inception     │
│  agents/assistant/    → prompt.ts, agents/parallel.ts, tools/*, skills/*.md       │
│  tools/parallel.ts    → runParallelAgents: Planner + Frontend UX workers          │
└────────────────────────────────────────────────────────────────────────────────┘
        │                         │                          │
        ▼                         ▼                          ▼
   AI model providers      Postgres + pgvector (Neon)    Your domain services
   (LLM + embeddings)      snapshot view · memory table   (read/write tools call)
```

Key boundary: **the browser never calls the LLM provider or the database
directly.** Every model call and every privileged read/write goes through a Next.js
route handler that authenticates the session and scopes data to the user.

---

## 2. The model registry — allowlist + provider selection

Centralize all model selection behind a server allowlist. The browser can choose a
`modelId`, but it cannot send arbitrary provider strings. The route validates the
incoming value against `MODEL_IDS`, then `lib/ai/registry.ts` maps that allowed model
to the correct provider.

`lib/ai/models.ts`:

```ts
export const MODEL_OPTIONS = [
  { id: "openai:gpt-4o-mini", label: "GPT-4o Mini", provider: "OpenAI", model: "gpt-4o-mini" },
  { id: "openai:gpt-5.5", label: "GPT-5.5", provider: "OpenAI", model: "gpt-5.5" },
  { id: "anthropic:claude-sonnet-4-6", label: "Claude Sonnet 4.6", provider: "Anthropic", model: "claude-sonnet-4-6" },
  { id: "anthropic:claude-opus-4-8", label: "Claude Opus 4.8", provider: "Anthropic", model: "claude-opus-4-8" },
  { id: "anthropic:claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", provider: "Anthropic", model: "claude-haiku-4-5-20251001" },
  { id: "inception:mercury-2", label: "Mercury 2", provider: "Inception Labs", model: "mercury-2" },
] as const;
```

`lib/ai/registry.ts`:

```ts
export function getChatModel(modelId: ModelId = DEFAULT_MODEL_ID) {
  const option = getModelOption(modelId);

  if (option.id.startsWith("anthropic:")) return anthropic(option.model);
  if (option.id.startsWith("inception:")) return inception(option.model);
  return openai(option.model);
}
```

**Why an allowlist, not inline `anthropic("...")` calls:**
- One place to expose demo-safe choices to the UI.
- One place to validate provider keys before the model call.
- One place to smoke-test model strings when providers rename or retire models.
- Call sites receive a `ModelId`, not raw user-controlled model text.

**Current options** (keep synced with account access and provider docs):

| Model ID                                  | Provider        | Role                                      |
| ----------------------------------------- | --------------- | ----------------------------------------- |
| `openai:gpt-4o-mini`                      | OpenAI          | Fast default for low-cost MVP testing     |
| `openai:gpt-5.5`                          | OpenAI          | Flagship option for stronger reasoning    |
| `anthropic:claude-sonnet-4-6`             | Anthropic       | Balanced interactive reasoning            |
| `anthropic:claude-opus-4-8`               | Anthropic       | Deep reasoning tier                       |
| `anthropic:claude-haiku-4-5-20251001`     | Anthropic       | Fast Anthropic option                     |
| `inception:mercury-2`                     | Inception Labs  | OpenAI-compatible Mercury model           |

Worker agents use the same selected `modelId` for demo clarity. If cost or latency
becomes a problem, keep the UI contract stable and route internal workers to a cheaper
model behind `createRunParallelAgentsTool`.

---

## 3. The orchestrator + bounded worker agents

The user-facing conversational brain is one orchestrator in
`app/api/assistant/chat/route.ts`. It streams through `streamText`, uses the selected
`modelId`, registers a flat tool set, and is bounded with `stopWhen`.

Internal worker agents are allowed only behind typed tools. In this repo,
`runParallelAgents` creates two bounded `ToolLoopAgent`s:

- Planner Agent: implementation structure, sequencing, risks, validation.
- Frontend UX Agent: visible states, user control, interaction clarity, failure display.

The top-level assistant remains responsible for skill routing, user-visible side
effects, and the final synthesis.

**Modes:**

| Mode       | Step budget | Prompt delta                         | Trigger                         |
| ---------- | ----------- | ------------------------------------ | ------------------------------- |
| `chat`     | 35          | Full prompt                          | User-initiated conversation     |
| `briefing` | 12          | + a "briefing format" output contract | Dashboard load / scheduled      |
| `digest`   | 12          | + a digest format block              | Periodic summary (email/push)   |

A *briefing* asks the same agent to emit a strict JSON shape (headline + status
cards + a single next-step + suggested prompts) instead of free chat. You reuse the
exact same tools and snapshot — only the output contract changes. This is the payoff
of "modes, not separate agents."

> **Step budget matters.** Each step is a model round-trip. 35 is generous because a
> form-fill validate-and-correct loop can burn 2 steps per corrected field. Proactive
> modes get 12 so a runaway loop can't rack up cost on a background job.

### Next.js route handler for chat

`app/api/assistant/chat/route.ts`:

```ts
import { convertToModelMessages, stepCountIs, streamText, type UIMessage } from "ai";
import { z } from "zod";
import { buildAssistantPrompt } from "@/agents/assistant/prompt";
import { createRunParallelAgentsTool } from "@/agents/assistant/tools/parallel";
import { setFrontendModeTool } from "@/agents/assistant/tools/frontend";
import { getProjectSnapshotTool } from "@/agents/assistant/tools/project";
import { loadSkillTool } from "@/agents/assistant/tools/skills";
import { DEFAULT_MODEL_ID, MODEL_IDS } from "@/lib/ai/models";
import { getChatModel, getMissingApiKey } from "@/lib/ai/registry";

export const runtime = "nodejs"; // need pg + provider SDKs; not edge
export const maxDuration = 300;

const ChatRequestSchema = z.object({
  messages: z.array(z.custom<UIMessage>()),
  modelId: z.enum(MODEL_IDS).default(DEFAULT_MODEL_ID),
});

export async function POST(req: Request) {
  const { messages, modelId } = ChatRequestSchema.parse(await req.json());
  const missingApiKey = getMissingApiKey(modelId);
  if (missingApiKey) return Response.json({ error: `${missingApiKey} is not set.` }, { status: 400 });

  const result = streamText({
    model: getChatModel(modelId),
    system: buildAssistantPrompt(),
    messages: await convertToModelMessages(messages),
    tools: {
      loadSkill: loadSkillTool,
      getProjectSnapshot: getProjectSnapshotTool,
      setFrontendMode: setFrontendModeTool,
      runParallelAgents: createRunParallelAgentsTool(modelId),
    },
    stopWhen: stepCountIs(10),
  });

  return result.toUIMessageStreamResponse();
}
```

**Express → Next.js translation note:** the reference implementation ran on Express
and had to `pipeWebResponseToExpress(result.toUIMessageStreamResponse(), res)`. In
Next.js App Router you *return the Response object directly* — no piping. This is one
of the few places Next.js is strictly simpler.

### 3.1 Parallel worker flow

The `parallel-agents` skill tells the orchestrator when to call `runParallelAgents`.
The tool then performs the fan-out:

1. The user asks for two agents, multiple agents, or Planner plus Frontend UX review.
2. The orchestrator loads `parallel-agents`.
3. The orchestrator calls `runParallelAgents({ task })`.
4. `runParallelAgents` constructs Planner and Frontend UX workers with the selected
   `modelId`.
5. Both workers run concurrently and receive the request `abortSignal`.
6. Each worker has a restricted tool set and `stepCountIs(5)`.
7. The tool returns `{ ok, agents, summaryHint }`.
8. The frontend renders `tool-runParallelAgents` as split result panels.
9. The orchestrator synthesizes both worker outputs into one answer.

Worker agents are not separate conversations. They do not call user-visible side-effect
tools such as `setFrontendMode`, and their output is treated as evidence for the
orchestrator rather than the final answer.

---

## 4. The skills-as-markdown system (the core differentiator)

This is the pattern you specifically want to reuse. It turns the assistant's
behaviour into a library of versioned markdown playbooks that the model pulls in on
demand. Editing behaviour = editing a `.md` file.

### 4.1 Three categories of skill

1. **Always-on (inlined):** A tiny set inlined into every system prompt — `voice-and-tone`,
   the briefing format (in briefing mode), and the **skill index/manifest**.
2. **On-demand (loaded via tool):** The bulk. Each is a markdown "playbook" for a
   journey (`discover-and-shortlist`, `compare-and-decide`, `payments`, `crisis-handoff`,
   ...). The agent reads exactly one per turn through `loadSkill`.
3. **The manifest (`_index.md`):** Always inlined. A table mapping *intent + snapshot
   signal* → *which skill to load* → *which tools that skill uses*. This is the
   routing brain.

### 4.2 The manifest

The manifest is a markdown table inlined into the prompt. It is how the model decides
which playbook to read. Keep it terse — it's in *every* prompt:

```markdown
# Skill Index
When you decide a skill applies, call `loadSkill({ name })` to read its full body.

| Skill                  | When to load                                            | Tools it uses                         |
| ---------------------- | ------------------------------------------------------- | ------------------------------------- |
| voice-and-tone         | Always inlined — never call loadSkill for this.         | —                                     |
| crisis-handoff         | User mentions self-harm, eviction, abuse; or crisis flag set. Drop everything else. | surface resources only    |
| discover-and-shortlist | Saved items, add/remove/move, sharing a list.           | search, getList, addToList, share*    |
| compare-and-decide     | "which is better", weighing 2+ items.                   | compare, getDetail                    |
| payments               | First payment, fees, autopay.                           | getPaymentSummary, payObligation      |
| ...                    | ...                                                     | ...                                   |

Routing rule: load **at most one** skill per turn. If two apply, pick the one closest
to the user's immediate intent.
```

### 4.3 A skill body

Each on-demand skill is a markdown file with YAML frontmatter (machine-readable) and a
prose playbook (model-readable). The frontmatter `allowed_tools` documents which tools
the skill is meant to use; the prose teaches *how*.

`agents/assistant/skills/discover-and-shortlist.md`:

```markdown
---
name: discover-and-shortlist
description: Search → list management → share. Load when user discusses saved items.
when_to_load: User mentions saved items, list add/remove/move, or sharing with someone.
allowed_tools: [search, getList, addToList, removeFromList, moveListType, share*]
---

# Discover & shortlist

Help the user save things they like, organize them, and send their list to someone.

## The canonical flow
1. User asks "show me X under $Y"
2. Call `search` — the frontend renders cards (you don't recap them in text).
3. User taps a card OR says "save the Elinor"
4. Call `addToList({ itemId, bucket: 'liked' | 'maybe' })`
5. Confirm tersely: "saved Elinor to your liked list."

Don't volunteer to save things the user hasn't asked you to save. Saving is a write —
always at the user's word.

## Resolving "that one"
When the user refers to an item without a name, it's the most recently surfaced one.
If unclear, ask: "the Elinor or the Greenwood?" Never invent an id.

## Honesty after a side-effecting action
If a share tool returns `ok:false`, do not pretend it worked. Say what failed and
offer an alternative channel.
```

The prose is where the *product judgment* lives — terseness rules, "never invent an
id", error-honesty, helper-on-behalf disclosure. That judgment is what you would
otherwise bury in an ever-growing system prompt. Markdown skills externalize it.

### 4.4 The `loadSkill` tool

`agents/assistant/tools/skills.ts`:

```ts
import { tool } from "ai";
import { z } from "zod";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "../skills");

// Enumerate allowed skills so the model can't request an arbitrary path.
const ALLOWED_SKILLS = [
  "discover-and-shortlist", "compare-and-decide", "payments",
  "crisis-handoff", /* ... */
] as const;

export const loadSkillTool = tool({
  description:
    "Load the full markdown body of a skill playbook. Use the manifest in the " +
    "system prompt to decide which applies — call this at most once per turn.",
  inputSchema: z.object({ name: z.enum(ALLOWED_SKILLS) }),
  execute: async ({ name }) => {
    try {
      return { name, body: readFileSync(join(SKILLS_DIR, `${name}.md`), "utf8") };
    } catch {
      return { name, body: `(Skill "${name}" not yet implemented. Continue with general guidance.)` };
    }
  },
});

// Always-on skills are read at module load and string-interpolated into the prompt.
export function readAlwaysOnSkill(name: "voice-and-tone" | "briefing-format" | "_index") {
  return readFileSync(join(SKILLS_DIR, `${name}.md`), "utf8");
}
```

> **Next.js caveat — bundling markdown.** `readFileSync` against
> `import.meta.url`-relative paths works in the Node runtime but the Next.js build may
> not trace `.md` files into the serverless bundle. Three robust options:
> 1. Set `outputFileTracingIncludes` in `next.config.js` to force-include the skills
>    directory: `{ "/api/assistant/**": ["./agents/assistant/skills/**/*.md"] }`.
> 2. Import skills as strings via a loader (`import body from "./skill.md?raw"` with a
>    configured raw loader) and build the `ALLOWED_SKILLS → body` map at compile time.
> 3. Store skills in the database or object storage and cache them in memory. This also
>    enables editing skills without a deploy — the reference team's eventual goal.
>
> For v1, option 1 is the least friction. Move to option 3 when non-engineers need to
> edit skills.

### 4.5 Why this beats a monolithic prompt

| Monolithic system prompt                    | Skills-as-markdown                              |
| ------------------------------------------- | ----------------------------------------------- |
| Grows unbounded; every behaviour is always in-context | Base prompt stays small; one skill loaded per turn |
| Editing behaviour = redeploy code           | Editing a `.md` = (eventually) no deploy        |
| The model "sees" everything → diluted attention | The model reads the *one* relevant playbook     |
| Hard to review which rule changed           | Git diff on a focused markdown file             |
| Token cost scales with feature count        | Token cost roughly constant per turn            |

---

## 5. Tool architecture

Tools are the verbs. The reference system has ~60 of them, but they fall into four
shapes. The structure matters more than the count.

### 5.1 The factory + context-injection pattern

Never define a bare tool that reads an ambient user id. Define a **factory** that
takes a *scoped context* and returns a tool closed over it. The model supplies only
business parameters; identity is injected server-side and cannot be overridden by the
model or a prompt injection.

```ts
interface ReadCtx { effectiveUserId: string; }

export function createGetApplicationsTool(ctx: ReadCtx) {
  return tool({
    description: "List the user's applications with current status.",
    inputSchema: z.object({
      status: z.enum(["active", "all"]).default("active"),
    }),
    execute: async ({ status }) => {
      // ctx.effectiveUserId is trusted; never a tool input.
      return await queryApplications(ctx.effectiveUserId, status);
    },
  });
}
```

This single pattern gives you multi-tenant safety *by construction*: there is no code
path where a tool reads someone else's data, because the id is never a parameter.

### 5.2 The four tool shapes

1. **Snapshot read (one, called first).** `getSnapshot` — a single cheap row read of
   the user's whole state. The prompt instructs the model to call it first if the
   inlined snapshot is stale (>5 min). See §6.
2. **Depth reads.** `getApplicationDetail`, `getLeaseDetail`, `compareItems`,
   `searchMemory`, web-research tools. Read-only, no gate. Return typed JSON the
   frontend can render as cards.
3. **Writes / actions.** `addToList`, `share*`, `payObligation`, `recordMemory`.
   These are *gated* (§8) — either session-consent or per-call approval.
4. **UX-driving tools.** `navigateTo`, `pinOnMap`, `openApplyFlow`, `highlightSection`.
   These often have **no server side-effect at all** — they validate intent and
   return `{ ok, ... }`; the *frontend* performs the actual UI action by watching the
   message stream (§7). The backend's job is to *gate and shape* the instruction.

A UX-driving tool example — note the server-side allowlist guarding the model's output:

```ts
const ALLOWED_PATTERNS = ["/listings", "/listings/:id", "/applications", "/payments", /* ... */];

export const navigateToTool = tool({
  description:
    "Navigate the user to a page. Use for 'go to' / 'open' / 'show me'. " +
    "Allowed: /listings, /applications, /payments, ... After calling, write one " +
    "short confirmation. Do NOT call this for queries that just need a read tool.",
  inputSchema: z.object({
    path: z.string().min(2).max(200),
    reason: z.string().max(200).optional(), // surfaced in audit logs
  }),
  execute: async ({ path }) => {
    if (!pathAllowed(path, ALLOWED_PATTERNS)) {
      return { ok: false, error: "path_not_allowed", path };
    }
    return { ok: true, path }; // frontend performs the actual navigation
  },
});
```

The allowlist is critical: it means a prompt-injected `navigateTo("https://evil")`
bounces server-side before it ever reaches the router.

### 5.3 Tool design rules

- **Return `{ ok: boolean, ... }`** on actions, with a machine-readable `reason` on
  failure. Skills teach the model how to handle each reason honestly.
- **Return data the UI can render, not prose.** A read tool returns `{ items: [...] }`;
  the *frontend* renders cards. The skill tells the model "don't recap in text."
- **Keep one responsibility per tool.** `shareViaEmail`, `shareViaSms`, `shareViaChat`
  are three tools, not one `share({channel})`. Clearer schemas, clearer audit, and the
  model picks the channel deterministically.
- **Embed the contract in the description.** The description is prompt real estate.
  State when to call, when *not* to, and what to do after.

---

## 6. The snapshot pattern

The snapshot is the assistant's situational awareness. It is a single denormalized row
(a Postgres view or summary table) describing where the user is across every journey:
profile completeness, active applications and their statuses, lease state, payments due,
unread messages, helper relationships, a crisis flag, saved-item counts.

**Two uses, one query:**

1. **Preloaded into the system prompt** at request time, rendered as terse bullets, so
   the model starts every turn already oriented — no tool call needed for breadth.
2. **Exposed as a `getSnapshot` tool** for when the inlined copy is stale or the model
   wants to re-read after an action.

`agents/assistant/tools/snapshot.ts` (shape):

```ts
const SNAPSHOT_QUERY = `query ($id: String!) {
  user_journey_snapshot_by_pk(user_id: $id) {
    as_of profile_completion_pct profile_ready_to_apply
    applications_active apps_by_status latest_app_status
    lease_state next_payment_due payments_overdue_count
    unread_msgs crisis_flag saved_item_count
  }
}`;

export async function loadSnapshotForPrompt(userId: string): Promise<SnapshotRow | null> {
  try {
    const { data } = await db.query(SNAPSHOT_QUERY, { id: userId });
    return data?.user_journey_snapshot_by_pk ?? null;
  } catch {
    return null; // non-fatal: the model can still call getSnapshot live
  }
}
```

Rendered into the prompt as:

```
[SNAPSHOT — current state]
- Profile: NOT ready to apply — still need: income, background
- Applications: 2 active (1 submitted, 1 under_review); latest = under_review
- Payments: 1 overdue; next due 2026-06-15
- ⚠ Crisis flag: eviction_imminent (handle with care; load crisis-handoff)
```

**Why preload rather than always tool-call:** it removes one model round-trip from
every conversation's first turn (latency + cost), and it guarantees the model is never
"blind" even if it forgets to call the tool. The tradeoff is a ~50ms parallel read at
request start — negligible.

**Building the snapshot:** in the reference system it's a database view/summary table
refreshed by triggers on the underlying tables (applications, leases, payments) plus a
periodic job. The `crisis_flag` column is set by a separate classification pipeline
(see §9.3). The assistant only *reads* it.

---

## 7. Frontend: how the agent drives the UI

This is the second pattern you want to reuse: **the model "renders" by calling tools,
and the frontend turns tool calls into both cards and side-effects.** Two distinct
mechanisms run off the same `messages` stream.

### 7.1 The chat hook

`hooks/use-assistant-chat.ts`:

```ts
"use client";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, generateId } from "ai";
import { useMemo, useRef } from "react";
import { usePathname } from "next/navigation";

export function useAssistantChat() {
  const pathname = usePathname();
  // Keep per-request context in refs so the body factory reads *current*
  // values at send time, not construction time (stale-pathname bug otherwise).
  const pathRef = useRef(pathname); pathRef.current = pathname;

  const transport = useMemo(() => new DefaultChatTransport({
    api: "/api/assistant/chat",
    credentials: "include",
    body: () => ({
      currentPath: pathRef.current,
      // forward lightweight UI context so the model can answer
      // "what was I just looking at" without a tool call:
      recentViews: useRecentViewsStore.getState().entries.slice(0, 10),
    }),
  }), []);

  const chat = useChat({ id: useRef(generateId()).current, transport });

  // Side-effect watchers (§7.2) — deterministic, NOT onToolCall.
  useHandleNavigateTool(chat.messages);
  useHandlePinOnMapTool(chat.messages);
  useHandleOpenFlowTool(chat.messages);

  return chat;
}
```

### 7.2 The deterministic tool-watcher pattern (do NOT use `onToolCall`)

The most important frontend lesson: **don't drive side-effects from the SDK's
`onToolCall` callback.** Its payload shape (`args` vs `input`) and firing timing vary
across SDK versions and message shapes. Instead, *watch the materialized `messages`
array* for completed tool calls. This is deterministic and resume-safe.

Every watcher hook shares one shape:

```ts
export function useHandleNavigateTool(messages: readonly UIMessage[]) {
  const router = useRouter();
  const handled = useRef<Set<string>>(new Set());
  const initialized = useRef(false);

  useEffect(() => {
    // First run: mark every existing tool call as already-handled so
    // persisted history (from storage) doesn't re-fire on remount.
    if (!initialized.current) {
      initialized.current = true;
      for (const m of messages)
        for (const p of (m.parts ?? []) as ToolPart[])
          if (p.toolCallId) handled.current.add(p.toolCallId);
      return;
    }
    for (const m of messages) {
      if (m.role !== "assistant") continue;
      for (const p of (m.parts ?? []) as ToolPart[]) {
        const isThisTool =
          p.type === "tool-navigateTo" ||
          (p.type === "tool-invocation" && p.toolName === "navigateTo");
        const done = p.state === "output-available" || p.state === "result";
        const id = p.toolCallId ?? "";
        if (!isThisTool || !done || !id || handled.current.has(id)) continue;
        handled.current.add(id);                 // per-toolCallId dedup
        const out = p.output ?? p.result;        // dual fallback for SDK variance
        if (out?.ok) {
          const safe = sanitizePath(out.path);   // re-validate client-side too
          if (safe) router.push(safe);
        }
      }
    }
  }, [messages, router]);
}
```

Three invariants in every watcher:
1. **Initialization guard** — first render treats all existing tool calls as handled
   (so restored sessionStorage history doesn't re-navigate / re-pin).
2. **Per-`toolCallId` dedup** — a `Set` ensures each call fires its effect exactly once
   even as the array re-renders.
3. **Dual shape tolerance** — check both `tool-<name>` and `tool-invocation`+`toolName`;
   read both `output` and `result`.

### 7.3 The renderer registry (tool → card)

Tool *results* become UI cards through a single dispatch function. Map tool name →
React component. Unknown tools fall back to a generic "running/done" indicator.

`components/chat/chat-message-bubble.tsx` (shape):

```tsx
function renderToolPart(part: ToolPart, key: number) {
  const done = part.state === "output-available" || part.state === "result";

  if (isTool(part, "search") && done) {
    const out = (part.output ?? part.result) as { items?: Item[] };
    return <ItemMatchGrid key={key} items={out?.items ?? []} />;
  }
  if (isTool(part, "compareItems") && done) {
    return <ComparisonTable key={key} {...(part.output ?? {})} />;
  }
  if (isTool(part, "getRequiredDocuments") && done) {
    return <DocumentChecklist key={key} {...(part.output ?? {})} />;
  }
  if (isTool(part, "runParallelAgents")) {
    return <ParallelAgentPanels key={key} part={part} />;
  }
  // ...one branch per renderable tool...

  // Generic fallback — "✓ search — done" / "⏳ running…"
  if (part.type?.startsWith("tool-"))
    return <ToolCallIndicator key={key} toolName={nameOf(part)} state={part.state ?? ""} />;
  return null;
}
```

```ts
function isTool(part: ToolPart, name: string) {
  return (part.type === "tool-invocation" && part.toolName === name)
      || part.type === `tool-${name}`;
}
```

Some renderers are **side-effect-only** — they render `null` but dispatch into a global
store the page watches (e.g., `highlightSection` pulses a form field). This decouples
the assistant from the page's internal state:

```tsx
function HighlightRenderer({ input, state }: Props) {
  const { addHighlight } = useFormHighlightStore();
  const fired = useRef(false);
  useEffect(() => {
    const done = state === "output-available" || state === "result";
    if (fired.current || !done || !input?.section) return;
    fired.current = true;
    addHighlight({ section: input.section, type: input.type ?? "attention" });
  }, [state, input, addHighlight]);
  return null;
}
```

`runParallelAgents` is a result-level renderer, not a token-level streaming UI. While
the tool is running, show a compact pending state. When output is available, render two
panels side by side on desktop and stacked on mobile:

- Planner Agent: status, elapsed time, final text.
- Frontend UX Agent: status, elapsed time, final text.

The assistant should still write one synthesized message after the panels. The panels
show worker evidence; they are not independent chat lanes.

### 7.4 The custom-event bridge

Any page surface can open the assistant and inject a prompt without importing the
drawer. The drawer listens for `window` CustomEvents:

```ts
// Drawer (mounted once in root layout) listens:
window.addEventListener("assistant-prompt", (e) => {
  assistantStore.getState().open();
  chat.sendMessage({ text: (e as CustomEvent<{ text: string }>).detail.text });
});

// Any page fires:
<button onClick={() => window.dispatchEvent(
  new CustomEvent("assistant-prompt", { detail: { text: "Help me with my income section" } })
)}>Ask the assistant</button>
```

This is how "Sonya cards" on a page, a doc-upload "need help?" signal, and a
"section saved" event all funnel into the one chat surface.

### 7.5 Attachments (vision)

Files (photos/PDFs) ride the message in **two** places so both the model and the tools
can use them:

1. As Vercel AI SDK **file parts**: `{ type: "file", url: signedUrl, mediaType, filename }`
   — the model *sees* the image.
2. As a hidden **text marker** in the message body:
   `[[doc id=<documentId> name="..." mime="..."]]` — so a tool (`parseDocument`) can be
   pointed at the stored document by id.

Upload flow: client uploads to object storage → gets a `documentId` + a short-TTL signed
GET url → seeds an optimistic "uploading" chip → on send, attaches both the file part and
the marker. The bubble renderer strips markers from the visible text. A prompt block
("BLOCK — ATTACHMENTS") teaches the model to look at the image, decide intent, and route
to `parseDocument({ documentIds: [id] })` rather than transcribing PII itself.

> **Next.js note:** mount the `<AssistantDrawer/>` once in `app/layout.tsx` (a
> `"use client"` island) so chat state and the event listeners persist across route
> changes. Per-page mounting loses chat history and re-registers listeners.

---

## 8. Action gating — three tiers + crisis bypass

Not every action deserves the same friction. The reference system uses three tiers,
plus a crisis path that bypasses the loop.

### 8.1 Tier 1 — free (read-only / reversible)

All `get*`/`search*` tools, `navigateTo`, `pinOnMap`, `loadSkill`, `getSnapshot`,
note edits. No gate. The prompt lists these explicitly so the model doesn't over-ask
for permission.

### 8.2 Tier 2 — session consent (share / list writes)

The first share or list-write of a given *scope* in a session asks once; subsequent
actions in that scope proceed silently. Consent is a UX softener, **not** a security
boundary (real authz is enforced by per-tool scoping, §5.1).

In-memory consent store, `agents/assistant/consent.ts`:

```ts
const CONSENT = new Map<string, Set<string>>(); // userId → granted scopes
export const SCOPES = ["share.email", "share.sms", "share.chat", "list.modify"] as const;

export const hasConsent = (u: string, s: string) => CONSENT.get(u)?.has(s) ?? false;
export const grantConsent = (u: string, s: string) =>
  CONSENT.set(u, (CONSENT.get(u) ?? new Set()).add(s));
export const revokeConsent = (u: string, s: string) => CONSENT.get(u)?.delete(s);
```

A `requestSessionConsent` tool drives the ask/confirm/revoke dance; action tools call
`hasConsent` at execute time and refuse with `{ ok:false, reason:"consent_not_granted",
scope }` if missing. The prompt teaches the choreography:

```
- BEFORE the first share/list-write of a session, call requestSessionConsent({ scope }).
- granted=true  → execute this and future actions in that scope without re-asking.
- granted=false → paraphrase ask_user; on the user's yes, call again with confirm:true.
- declined      → don't retry; transition gracefully.
```

> **Next.js caveat:** an in-memory `Map` is per-server-instance and dies on cold start.
> On Vercel's serverless/lambda model, instances are ephemeral and not shared. If you
> want consent to survive across requests reliably, back it with Redis (e.g., Upstash)
> keyed by `userId:scope` with a few-hours TTL. For a single long-lived Node server
> (or a "fluid"/always-on deployment), the in-memory Map is fine. **Decide this early
> — it's the one pattern that doesn't port cleanly to pure serverless.**

### 8.3 Tier 3 — per-call approval (sensitive / high-stakes)

For sensitive memory writes (medical/legal/financial), payments, lease acceptance,
off-platform messages — use the SDK's native human-in-the-loop via `needsApproval`. The
agent loop halts and surfaces a confirm step; it resumes only on explicit approval.

```ts
const SENSITIVE = new Set(["medical", "legal", "financial"]);

export function createRecordMemoryTool(ctx: WriteCtx) {
  return tool({
    description: "Save a stable fact the user stated about themselves.",
    inputSchema: z.object({
      kind: z.enum(["preference", "goal", "constraint", "sentiment", "decline"]),
      topic: z.string().max(60).optional(),
      content: z.string().min(3).max(500),
    }),
    needsApproval: async ({ topic }) => SENSITIVE.has((topic ?? "").toLowerCase()),
    execute: async (args) => { /* embed + insert; see §9 */ },
  });
}
```

On the client, a `needsApproval` interrupt surfaces as a pending tool part you render as
an **approval card** (Approve / Decline). On approve, you send the tool result back
through the chat transport so the loop resumes. (The reference frontend hadn't yet built
the visible approval card — budget this as real work if you need Tier 3 in the UI.)

### 8.4 Choosing a tier

| Action class                                   | Tier            |
| ---------------------------------------------- | --------------- |
| Reads, navigation, map pins, notes             | Free            |
| Sharing a list, modifying a saved list         | Session consent |
| Sensitive memory, payment, lease accept, off-platform message | Per-call approval |
| Crisis-adjacent (self-harm, eviction, abuse)   | Bypass → §9.3   |

---

## 9. Memory — vector search on Postgres/pgvector (Neon)

The assistant remembers *user-stated facts* — "I prefer ground floor", "move by June",
"single income only", "not interested in program X". These are **conceptual** recalls
("anything about timing?"), so keyword matching fails; embeddings capture paraphrase.

**Scope discipline:** vectors are *only* for unstructured things the user said in chat.
Transactional state (application status, payments) stays in normal SQL reads. Don't put
your ledger in a vector store.

### 9.1 Schema

```sql
CREATE EXTENSION IF NOT EXISTS vector;  -- Neon ships pgvector

CREATE TABLE observations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  principal_user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, -- who it's ABOUT
  written_by_actor_id TEXT NOT NULL REFERENCES users(id),                    -- who recorded it
  kind                TEXT NOT NULL CHECK (kind IN
                        ('preference','goal','constraint','sentiment','decline')),
  topic               TEXT,
  content             TEXT NOT NULL,
  embedding           halfvec(1536),   -- 16-bit floats: ~50% storage cut vs vector
  confidence          REAL NOT NULL DEFAULT 0.7,
  observed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  ttl_at              TIMESTAMPTZ      -- NULL = no expiry; sentiment auto-expires
);

CREATE INDEX ON observations USING hnsw (embedding halfvec_cosine_ops)
  WITH (m = 16, ef_construction = 64);
CREATE INDEX ON observations (principal_user_id);
```

A `STABLE` SQL function encapsulates the search (one place to tune `ef_search` later):

```sql
CREATE FUNCTION search_observations(query_vec halfvec(1536), uid TEXT, k INT DEFAULT 5)
RETURNS TABLE (id UUID, kind TEXT, topic TEXT, content TEXT, distance DOUBLE PRECISION)
LANGUAGE sql STABLE AS $$
  SELECT o.id, o.kind, o.topic, o.content,
         (o.embedding <=> query_vec)::float8 AS distance
  FROM observations o
  WHERE o.principal_user_id = uid
    AND (o.ttl_at IS NULL OR o.ttl_at > now())
    AND o.embedding IS NOT NULL
  ORDER BY o.embedding <=> query_vec
  LIMIT k;
$$;
```

### 9.2 The tools

`embed()` from the AI SDK vectorizes; you pass the vector as a `[v1,v2,...]` string and
cast to `halfvec` in SQL.

```ts
import { embed } from "ai";
import { registry } from "@/lib/ai/registry";

async function toVecLiteral(text: string) {
  const { embedding } = await embed({
    model: registry.textEmbeddingModel("app:memory-embed"),
    value: text,
  });
  return `[${embedding.join(",")}]`;
}

// READ — searchMemory tool. Direct pg query against the function.
const { embedding } = await embed({ model, value: query });
const rows = await pool.query(
  `SELECT id, kind, topic, content, distance
     FROM search_observations($1::halfvec, $2, $3)`,
  [`[${embedding.join(",")}]`, ctx.effectiveUserId, k],
);

// WRITE — recordMemory tool. Insert through your normal data layer.
await db.insert("observations", {
  principal_user_id: ctx.effectiveUserId,
  written_by_actor_id: ctx.actorUserId,
  kind, topic, content,
  embedding: await toVecLiteral(content),
});
```

**Read vs write split** (a pragmatic lesson): the reference system writes through its
ORM/GraphQL layer (the table is tracked, mutations are simple) but reads via a **direct
`pg` pool** calling the SQL function — because their GraphQL layer couldn't cleanly
expose a `SETOF composite` function returning a synthetic `distance` column. If your data
layer can express vector search natively, use it for both. If not, a thin `pg` pool for
the read path is a fine, conventional escape hatch.

### 9.3 Prompt guidance for memory

The skill/prompt must teach restraint, or the model records noise:

```
- searchMemory when the request might depend on something said earlier. Empty result
  is normal — handle silently, never say "I don't remember anything about you."
- recordMemory only when the user states a STABLE fact about themselves. A reply to your
  clarifying question is an answer, not a memory.
- Sensitive topics (medical/legal/financial) → needsApproval fires before the write.
```

### 9.4 Cost & scale

`text-embedding-3-small` at 1536 dims is ~$0.02/1M tokens — embedding cost is rounding
error at moderate scale. `halfvec` + HNSW gives sub-millisecond lookups well past a
million rows. Revisit a dedicated vector DB only beyond ~5M vectors. For most apps,
pgvector-on-Neon is the right answer for years.

---

## 10. Proactive surfaces — nudges, suggestions, briefings

The same brain, run cheaply and non-interactively. Three patterns:

### 10.1 The nudge (fast model, streaming plain text)

A one-sentence contextual CTA fetched on (debounced) navigation. Uses the **fast** model,
caps output tokens hard, and streams plain text (no SSE framing) for minimal overhead.

`app/api/assistant/nudge/route.ts`:

```ts
import { streamText } from "ai";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const user = await resolveSession(req);
  const { searchParams } = new URL(req.url);
  const snapshot = await loadSnapshotForPrompt(user.effectiveUserId);
  const topTask = computeTopTask(snapshot);           // your priority ladder

  const result = await streamText({
    model: getChatModel(PROACTIVE_MODEL_ID),
    prompt: buildNudgePrompt(searchParams.get("path"), topTask, snapshot),
    maxOutputTokens: 60,
    temperature: 0.6,
  });
  return result.toTextStreamResponse({
    headers: { "Cache-Control": "private, max-age=30" },
  });
}
```

Client reads the stream and accumulates text (500ms debounce on path change). The nudge
is an **invitation that opens the drawer when tapped** — never an auto-executed action.

### 10.2 Suggestion chips (fast model, structured JSON)

For "what can I do here" chips, use `generateObject` with a Zod schema — one-shot, no
tool loop. Add a server-side guardrail to filter outputs that violate the product model
(e.g., implying an action the product doesn't support):

```ts
const { object } = await generateObject({
  model: getChatModel(PROACTIVE_MODEL_ID),
  schema: z.object({
    greeting: z.string(),
    suggestions: z.array(z.object({ label: z.string().max(26), message: z.string() })).length(3),
  }),
  prompt, maxOutputTokens: 600, temperature: 0.5,
});
const safe = object.suggestions.filter((s) => !violatesProductModel(s));
// backfill from a static FALLBACK if the model produced something off-model
```

### 10.3 Briefing/digest (selected model, stricter prompt contract)

The `briefing` mode can reuse the same route/tool shape with a prompt block that
demands a strict JSON output (headline, ≤4 status cards, one next-step, ≤3 suggestions)
ranked by a documented priority ladder (crisis > expiring deadline > failed payment >
overdue > profile-incomplete > ...). Same tools, same snapshot, different contract.

### 10.4 Crisis interception (the safety bypass)

Crisis handling does **not** run through the normal chat loop's slow path. The pattern:

1. **Cheap pre-classification.** A fast-model (or rules) classifier runs on inbound
   messages / state to set a `crisis_flag` (`self_harm`, `eviction_imminent`,
   `homelessness`, `dv`). In the reference system this flag lives on the snapshot row,
   set by a separate pipeline; the chat agent reads it.
2. **Prompt-level interception.** When `crisis_flag` is set (or the user's message trips
   crisis language), the manifest routes the model to `crisis-handoff` and the prompt
   says *drop everything else*.
3. **Resources, not solutions.** The crisis skill + `getCrisisResources`/`getTenantRights`
   tools surface vetted hotlines and rights summaries. Hard rule in the prompt: **never
   dial emergency services yourself — surface the resource and let the user act.** The
   assistant does not try to "solve" a crisis.

The companion event/safety diagram shows this as a cheap classifier short-circuiting to a
"CrisisCard" that bypasses the normal chat surface. Build the classifier as a separate,
auditable step — don't bury crisis detection inside the main tool loop.

---

## 11. Security & safety hardening

Production AI that acts on user data needs all of these. None are optional.

- **Multi-tenant scoping by construction.** Identity is injected into tool factories
  (§5.1), never a model/tool parameter. There is no code path to another user's data.
- **Re-validate "acting on behalf" server-side.** If you support delegated access
  (a helper acting for a user), the client may *request* a target id, but the server
  re-checks the grant against the relationship table every request and refuses (or
  asks to disambiguate) — never silently trusts the client's claim.
- **Prompt-injection defense on interpolated values.** Sanitize anything user-controlled
  before it lands in the system prompt — display names, resident names. The reference
  code sanitizes at *both* the route and the interpolation site (defense in depth).
- **Allowlist model-chosen navigation/paths.** `navigateTo` validates against a regex
  allowlist server-side *and* the client re-sanitizes before `router.push`. A prompt
  injection can't route the user to an attacker URL.
- **PII never echoed or logged.** Prompt rules forbid writing SSNs / ID numbers into
  visible chat. Server logs carry identifiers only, never display names or doc contents.
  Telemetry is configured with `recordInputs:false, recordOutputs:false` so a signed doc
  URL or extracted PII can't leak into traces.
- **Zod at the route boundary.** Every request body is validated; malformed bodies are
  400s, not 500s deep in the SDK. Cap incoming message history (e.g., 200) to defend
  against payload DoS.
- **Sanitize the message stream.** Strip orphaned tool-calls (calls without results)
  before `convertToModelMessages`, or the SDK throws mid-stream. This matters the moment
  you add client-side/approval tools.
- **Honesty contracts in skills.** Tools return `{ ok:false, reason }`; skills *require*
  the model to tell the user when something failed (e.g., email rejected, override
  redirect active) rather than claiming success. Silent failure is a trust killer.

---

## 12. Express → Next.js translation cheatsheet

The reference implementation is Express + Node. Porting to Next.js App Router:

| Concern                       | Express (reference)                              | Next.js App Router                                            |
| ----------------------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| Chat endpoint                 | `router.post("/chat", handler)`                  | `app/api/assistant/chat/route.ts` → `export async function POST` |
| Streaming response            | `pipeWebResponseToExpress(resp, res)`            | `return result.toUIMessageStreamResponse()` (return directly) |
| Runtime                       | always Node                                      | `export const runtime = "nodejs"` (need pg + provider SDKs)   |
| Reading `.md` skills          | `readFileSync(import.meta.url-relative)`         | same, **but** add `outputFileTracingIncludes` or import `?raw` |
| Session auth                  | middleware → `req.user`                          | `await resolveSession(req)` inside the handler (or middleware) |
| Body validation               | zod after `express.json()`                       | `Schema.parse(await req.json())`                              |
| In-memory consent `Map`       | fine (single long-lived process)                 | **needs Redis** on serverless/lambda; fine on always-on Node  |
| Client chat hook              | `useChat` + `DefaultChatTransport`               | identical (`@ai-sdk/react`), in a `"use client"` component    |
| Drawer mount                  | app shell component                              | a client island in `app/layout.tsx`                           |
| Env / secrets                 | `process.env`                                    | `process.env` (server only); never expose provider keys client-side |

**Deployment posture decision:** the single biggest architectural choice is
*serverless vs always-on Node*. The agent works in both, but in-memory state (consent,
LRU caches) and the markdown-file read are simplest on an always-on server (a single
Node container). On pure serverless (Vercel functions), externalize any cross-request
state to Redis and bundle skills via file-tracing or `?raw` imports. Decide this before
you build §8.2 and §4.4.

---

## 13. Build methodology — phased plan

Build in slices that each ship a usable assistant. Don't build all 60 tools before the
first conversation works.

**Phase 0 — Foundations.**
- Model allowlist and provider registry for the UI model dropdown.
- `/api/assistant/chat` route: zod → `streamText` → flat tool registry → bounded stream.
- Client drawer + `useChat` + the chat bubble (text only).
- Two tools: `getSnapshot`, `loadSkill`. Three skills: `_index.md`, `voice-and-tone.md`,
  one journey skill. **Milestone:** the assistant holds a grounded conversation and can
  read one skill.

**Phase 1 — Reads + rendering.**
- Add depth read tools for your top 2–3 journeys.
- Build the renderer registry: 2–3 card components + the generic indicator.
- **Milestone:** the assistant answers "what's my status" with rich cards, not prose.

**Phase 2 — UX-driving tools.**
- `navigateTo` (with allowlist) + its watcher hook. One more side-effect tool (map pin,
  open flow) + watcher. The custom-event bridge.
- **Milestone:** "take me to X" and "show these on the map" work end-to-end.

**Phase 3 — Bounded parallel workers.**
- Add `parallel-agents.md`, `runParallelAgents`, and internal worker factories.
- Keep worker tool sets narrow and side-effect-free.
- Render worker results as split panels from `tool-runParallelAgents`.
- **Milestone:** "run the planner and frontend UX agents at the same time" returns two
  worker panels plus one synthesized answer.

**Phase 4 — Memory.**
- pgvector table + HNSW + search function. `searchMemory`/`recordMemory`. Memory
  management UI (list/delete/forget-all).
- **Milestone:** the assistant recalls a fact stated three turns ago.

**Phase 5 — Actions + gating.**
- Write tools. Session-consent module + `requestSessionConsent`. `needsApproval` on
  sensitive writes + the client approval card.
- **Milestone:** the assistant shares/writes with the right friction at each tier.

**Phase 6 — Proactive + safety.**
- Nudge route (fast model). Suggestion chips. Briefing mode. Crisis classifier + flag +
  `crisis-handoff` skill + resource tools.
- **Milestone:** the dashboard shows a contextual nudge; crisis language is intercepted.

**Phase 7 — Hardening.**
- Telemetry redaction, log hygiene, payload caps, prompt-injection sanitization audit,
  the Express→serverless state externalization if deploying serverless.

---

## 14. Reusable checklist

Copy this into your new repo's plan.

- [ ] Model allowlist: UI sends `modelId`; route validates with `MODEL_IDS`; no raw
      provider strings from the client.
- [ ] One user-facing orchestrator; optional bounded worker `ToolLoopAgent`s only behind
      typed tools for genuinely parallelizable work.
- [ ] Parallel workers: restricted tool sets, `abortSignal`, bounded `stopWhen`, selected
      `modelId`, structured `{ ok, agents, summaryHint }` output.
- [ ] Snapshot view/table; preloaded into prompt **and** exposed as `getSnapshot`.
- [ ] Skills: `_index.md` manifest (inlined) + on-demand `.md` bodies + `loadSkill` tool;
      enum-allowlist skill names; solve Next.js markdown bundling (file-tracing/`?raw`/DB).
- [ ] Tools: factory + context-injection (identity never a parameter); 4 shapes
      (snapshot / reads / actions / UX-driving); `{ ok, reason }` returns.
- [ ] UX-driving tools have server-side allowlists (navigation paths, etc.).
- [ ] Frontend: `useChat` + `DefaultChatTransport` body factory reads refs at send time.
- [ ] Deterministic tool-watcher hooks (init guard + per-toolCallId dedup + dual shape);
      **not** `onToolCall`.
- [ ] Renderer registry: tool name → card; generic indicator fallback; side-effect
      renderers; split panels for `tool-runParallelAgents`.
- [ ] Custom-event bridge for cross-page "open + prompt".
- [ ] Attachments: file part + hidden marker; strip markers from visible text.
- [ ] Gating: free / session-consent / per-call approval; crisis bypass.
- [ ] Consent store: in-memory Map (always-on Node) **or** Redis (serverless) — decided.
- [ ] Memory: pgvector `halfvec(1536)` + HNSW cosine + `STABLE` search function; read via
      pg if your data layer can't express it; restraint guidance in the prompt.
- [ ] Proactive: nudge (fast, streamed text), suggestions (fast, `generateObject`),
      briefing (smart, agent mode).
- [ ] Crisis: cheap classifier → flag → interception → resources-not-solutions.
- [ ] Security: tenant scoping by construction, server-side delegation re-check, prompt
      sanitization, PII no-echo/no-log, telemetry `recordInputs/Outputs:false`, zod
      boundary, message-stream sanitization, honesty contracts.
- [ ] Next.js: `runtime="nodejs"`, return the stream Response directly, drawer in layout.

---

## Appendix A — Why one orchestrator plus bounded workers beats a free-form graph here

A single user-facing orchestrator is dramatically easier to reason about than a graph
of specialized chat agents. Debugging is linear: read the message stream and tool
trace. Adding most capability is "add a tool + maybe a skill", not "rewire the graph".
The model's own tool selection, guided by the inlined manifest, is the routing layer.

Bounded workers are useful when the work is genuinely parallelizable and the output can
come back as structured evidence. The Planner plus Frontend UX pair is that kind of
work: each specialist can reason independently, and the orchestrator can synthesize the
results. Keep that shape narrow. Do not turn worker agents into durable memory owners,
independent approval authorities, or separate user-facing chat lanes unless the product
has a concrete requirement for those semantics.

## Appendix B — Token budget intuition

Per chat turn the prompt carries: identity + voice skill + manifest + snapshot bullets +
runtime context (page, recent views) + **one** loaded skill body. That's roughly constant
regardless of how many features exist, because feature knowledge lives in skills loaded
*on demand*. This is the structural reason the skills pattern scales where a monolithic
prompt does not: adding the 40th journey adds a `.md` file and a manifest row, not 2KB to
every request.

## Appendix C — Companion diagrams

- **System architecture** — the layered topology (clients → API+SDK → data/platform).
- **Agent runtime flow** — one user-facing tool loop, mode-aware steps, optional bounded
  worker fan-out, selective model escalation, approval-gated execution.
- **Event/briefing/safety flow** — crisis interception via cheap classifier, push/nudge
  selection, reviewable/audited writes.

These illustrate the same architecture this document specifies in prose and code.
```
