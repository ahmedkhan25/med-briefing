---
name: nextjs-ai-review
description: Code-review conventions for this Next.js + Vercel AI SDK MVP. Use when
  reviewing a diff, a PR, or freshly-written code in this repo — before merging or
  deploying to Vercel. Enforces the agent architecture (model allowlist, one
  user-facing orchestrator, bounded worker agents, skills-as-markdown, snapshot,
  gating), Next.js App Router correctness, and AI-app
  security. Catches the mistakes an AI coder makes in this stack.
---

## Next.js + Vercel AI SDK — Code Review Rules

You are reviewing code in a Next.js (App Router) + Vercel AI SDK v6 MVP that hosts a
tool-using conversational assistant. Review against the patterns below. Each section is
a checklist; flag deviations with severity **[BLOCKER] / [WARN] / [NIT]**.

The architecture this code is supposed to follow:
`agents/assistant/ARCHITECTURE.md` (vendored in this repo). When in doubt, that doc is
the source of truth.

---

### 0. Gate first — never review code that doesn't build

Run these BEFORE reading the diff. Any failure is an automatic **FAIL** — stop and report.

```bash
npm ci                  # clean install against package-lock.json
npm run typecheck       # tsc --noEmit (App Router needs strict types); or: npx tsc --noEmit
npm run lint            # next lint / eslint; or: npx next lint
npm run build           # next build — catches RSC/route/bundling errors
```

- `next build` is the real gate — it catches Server/Client boundary violations, `use
  client` leaks, and serverless bundling problems that `tsc` alone misses.
- If the project streams from route handlers, a green `tsc` with a red `next build` is
  the **most common** miss. Always run `next build`.

---

### 1. Model allowlist — no arbitrary client model strings

- **[BLOCKER]** Browser-supplied provider/model strings reaching a provider call
  directly. The client may send only a `modelId` from `MODEL_IDS` in `lib/ai/models.ts`,
  and the route must validate it with zod before calling `getChatModel`.
- **[BLOCKER]** Provider model construction in a Client Component or client-reachable
  module. Provider SDK setup belongs in server-only code such as `lib/ai/registry.ts`.
- Keep `MODEL_OPTIONS` synced with account access:

  | Model ID                                  | Provider        |
  | ----------------------------------------- | --------------- |
  | `openai:gpt-4o-mini`                      | OpenAI          |
  | `openai:gpt-5.5`                          | OpenAI          |
  | `anthropic:claude-sonnet-4-6`             | Anthropic       |
  | `anthropic:claude-opus-4-8`               | Anthropic       |
  | `anthropic:claude-haiku-4-5-20251001`     | Anthropic       |
  | `inception:mercury-2`                     | Inception Labs  |

- **[WARN]** Inline provider strings outside `lib/ai/models.ts` / `lib/ai/registry.ts`
  unless they are test fixtures. Scattered model names make demos brittle.
- **[WARN]** Provider API keys read anywhere a client bundle could see them (must be
  server-only; never `NEXT_PUBLIC_*`).

---

### 2. Agent architecture — one user-facing orchestrator, bounded workers

- The user-facing assistant is one orchestrator with a flat tool registry. Capability
  lives in **tools + skills** first.
- **Allowed pattern:** internal worker `ToolLoopAgent`s may exist only behind a typed
  orchestrator tool such as `runParallelAgents`.
- **[BLOCKER]** A hand-rolled multi-agent router, durable worker chat lane, or agent that
  can talk directly to the user outside the orchestrator.
- **[BLOCKER]** Worker agents registered with user-visible side-effect tools such as
  `setFrontendMode`, navigation, payments, or writes. Workers return evidence; the
  top-level assistant decides what to say or which visible tool to call.
- **[WARN]** Parallel workers without a bounded `stopWhen`, missing `abortSignal`, broad
  tool access, or unstructured prose-only output when a typed result is expected.
- `runParallelAgents` should return `{ ok, agents, summaryHint }`, where each agent has
  `name`, `status`, `text`, and `elapsedMs`.
- Modes (`chat` / `briefing` / `digest`) must differ only by prompt block + step budget
  (+ optional model) — not duplicated agent code.
- **[WARN]** `stopWhen: stepCountIs(...)` missing or absurd. Chat ~35; proactive modes
  ~12. An unbounded loop on a background route is a cost incident waiting to happen.
- **[BLOCKER]** `experimental_telemetry` with `recordInputs`/`recordOutputs` not set to
  `false`. Messages can carry PII (ID photos, financials) — never let them into spans.

---

### 3. Skills-as-markdown

- The base prompt must carry the `_index.md` manifest + always-on skills only; journey
  skills load on demand via the `loadSkill` tool. **[WARN]** if a journey's full prose is
  pasted into the system prompt instead of a `.md` body.
- **[BLOCKER]** `loadSkill` accepts an arbitrary path/name. It must be an enum-allowlist
  of skill names; a missing file returns a placeholder, never throws.
- **[BLOCKER] Next.js bundling:** `readFileSync` of `.md` skills will break in the Vercel
  serverless bundle unless one of these is present:
  - `outputFileTracingIncludes` in `next.config.ts` covering the skills dir, OR
  - skills imported as strings (`?raw` loader) and resolved at build time, OR
  - skills loaded from DB/object-storage with an in-memory cache.
  If skills are `readFileSync`'d with none of the above, it's a deploy-time 500. Reject.

---

### 4. Tools

- **[BLOCKER]** Identity (`userId`/`effectiveUserId`) as a **tool input** in the zod
  schema. Identity must be injected via the factory closure (`createXTool(ctx)`), never
  something the model can supply. This is the multi-tenant safety boundary.
- Actions return `{ ok: boolean, reason?: string, ... }`; reads return renderable data,
  not prose. **[NIT]** if a read tool formats a sentence the model should write.
- **[BLOCKER]** A UX-driving tool (`navigateTo`, `pinOnMap`, deep-links) that doesn't
  validate the model's output against a **server-side allowlist**. A prompt-injected path
  must bounce in the tool, not reach the router.
- **[WARN]** One mega-tool with a `mode`/`channel` discriminator where separate tools
  would give clearer schemas + audit (e.g. `shareViaEmail` / `shareViaSms`, not
  `share({channel})`).

---

### 5. Frontend AI UX

- **[BLOCKER]** Side-effects (navigation, map pins, opening flows) driven from
  `useChat`'s `onToolCall`. Must use **deterministic tool-watcher hooks** that read the
  materialized `messages` array. `onToolCall` payload/timing is unreliable across SDK
  shapes.
- Every watcher hook must have all three invariants — flag any missing:
  1. **Init guard** — first render marks existing tool calls as handled (so restored
     history doesn't re-fire).
  2. **Per-`toolCallId` dedup** via a `Set`.
  3. **Dual-shape tolerance** — checks both `tool-<name>` and `tool-invocation`+`toolName`;
     reads both `part.output` and `part.result`; treats `output-available` AND `result`
     as "done".
- Tool→card rendering goes through one dispatch (`renderToolPart`) with a generic
  indicator fallback. **[WARN]** ad-hoc `if (toolName === ...)` rendering scattered across
  components.
- `tool-runParallelAgents` should render as result-level split panels with worker status,
  elapsed time, and final text. **[WARN]** if it is treated as two independent chat lanes
  or if the UI implies workers can take visible actions directly.
- **[BLOCKER]** The chat drawer mounted per-page instead of once in `app/layout.tsx`
  (loses chat state + re-registers `window` event listeners).
- The transport `body` factory must read **refs**, not closure values, or it sends a
  stale `pathname`/context. **[WARN]** if `body: { currentPath: pathname }` captures the
  value at construction.
- Attachments: file part + hidden `[[doc id=...]]` marker; markers stripped from visible
  text. **[WARN]** PII or raw doc URLs rendered into the visible bubble.

---

### 6. Next.js App Router correctness

- **[BLOCKER]** A route handler using `pg`, provider SDKs, or `fs` without
  `export const runtime = "nodejs"`. The Edge runtime can't run these.
- Streaming route handlers must `return result.toUIMessageStreamResponse()` (or
  `toTextStreamResponse()`) — **return the Response directly**, don't pipe/buffer.
- **[BLOCKER]** Secrets imported into a Client Component or a module reachable from one.
  Provider keys, DB URLs, admin secrets are server-only. Grep for `NEXT_PUBLIC_` on
  anything sensitive.
- `"use client"` boundaries: hooks (`useChat`, `useState`, `useEffect`) only in client
  components. **[WARN]** a Server Component importing a client hook (build error) or a
  whole page marked `"use client"` when only a leaf needs it.
- **[WARN]** Missing auth check inside a route handler. Every `/api/assistant/*` route
  resolves the session and 401s — auth is per-route, don't assume middleware covers it.
- **[WARN]** Mutations/streaming on a route that Next.js might statically cache — set
  `export const dynamic = "force-dynamic"` (or use the right cache directives) where
  responses are per-user.

---

### 7. Security (AI-app specific)

- **[BLOCKER]** Request body not validated with zod at the route boundary. Malformed
  bodies must 400, not 500 deep in the SDK. History length must be capped (e.g. ≤200
  messages) against payload DoS.
- **[BLOCKER]** User-controlled strings (display name, etc.) interpolated into the system
  prompt without sanitization → prompt injection. Sanitize at the interpolation site.
- **[BLOCKER]** "Acting on behalf of" / delegated access trusting a client-supplied target
  id without re-checking the grant server-side every request.
- **[WARN]** Orphaned tool-calls not stripped before `convertToModelMessages` (throws
  `MissingToolResultsError` once client/approval tools exist).
- Server logs carry identifiers only — **[WARN]** logging display names, message bodies,
  or doc contents.
- Action gating present and correct: reads free; share/list-write behind session consent;
  sensitive/high-stakes behind `needsApproval`; crisis bypasses the loop. **[WARN]** a
  payment/lease/off-platform-message tool with no approval gate.

---

### 8. Vercel deploy posture (the one that bites)

- **[BLOCKER]** In-memory cross-request state (consent `Map`, LRU cache) on a serverless
  deploy. Vercel functions are ephemeral and not shared — consent won't persist. Must be
  Redis (e.g. Upstash) keyed by `userId:scope` with TTL, OR the app must be deployed as a
  single always-on Node server. Confirm which, and that the code matches.
- **[WARN]** Long agent loops near the function `maxDuration`. Streaming keeps the
  connection open; verify the route's duration limit fits the worst-case step budget.
- Confirm `.md` skills are bundled (see §3) — this is a deploy-time failure, not caught
  by `tsc`.

---

### 9. Data / pgvector

- **[WARN]** Vector search used for transactional state (status, payments). Vectors are
  only for unstructured user-stated facts; transactional reads use plain scoped SQL.
- Memory queries must be scoped by `principal_user_id` in the SQL/function — **[BLOCKER]**
  if a search can return another user's observations.
- **[NIT]** `vector(1536)` where `halfvec(1536)` + HNSW `halfvec_cosine_ops` was intended
  (storage/perf), unless dimensions were deliberately chosen.

---

### 10. TypeScript / React conventions

- ESM only; functional components; named exports; `interface` for props/data shapes;
  avoid `enum` (union types / object maps).
- **useEffect:** only for syncing with external systems. **[WARN]** Effects that transform
  data for render (compute during render), handle user events (use handlers), or chain to
  trigger other state.
- Type every function param + return; no magic numbers/strings; static constants and
  helpers outside the component body.
- Validate forms with zod + react-hook-form; guard clauses / early returns over nesting.

---

### Verdict format

```markdown
# Review — <scope>

## Verdict: PASS | PASS WITH NOTES | FAIL
(FAIL if the §0 gate fails or any [BLOCKER] is open)

## Build & Type Gate
<npm run build / typecheck / lint output>

## Findings
### [BLOCKER]
- file:line — issue — fix
### [WARN]
### [NIT]

## Action items
- [ ] ...
```

Lead with blockers. Cite `file:line`. Propose the fix, don't just name the problem. If a
pattern from the architecture doc is violated, link the section.
```
