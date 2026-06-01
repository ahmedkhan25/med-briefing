# Next.js AI Agent Scaffold Guide

This repo is a domain-neutral scaffold for a Vercel-hosted MVP that can load AI skills, call tools, and let AI tool outputs drive frontend UX.

The goal is not to lock the product domain early. The goal is to keep a small reusable spine that can become a healthcare, finance, operations, support, or internal workflow assistant once the domain is defined.

## Current Stack

- Next.js App Router
- Vercel AI SDK
- OpenAI, Anthropic, and Inception providers through a small model registry
- Streaming chat endpoint at `/api/assistant/chat`
- Markdown skills under `agents/assistant/skills`
- Typed tools under `agents/assistant/tools`
- Client-side tool watcher in `app/page.tsx`
- User-selectable model dropdown backed by a server allowlist
- Lightweight parallel worker agents for Planner plus Frontend UX review
- Vercel deployment with Node runtime and `maxDuration`

## Mental Model

The assistant has three layers:

1. Prompt layer: always-on instructions and the skill index.
2. Skill layer: markdown playbooks loaded on demand with `loadSkill`.
3. Tool layer: typed server capabilities the model can call.

The frontend has two responsibilities:

1. Render conversation messages and tool status.
2. Watch completed tool outputs and translate approved UI instructions into deterministic client behavior.

The browser never receives provider keys. All model calls happen in the Next.js route handler.

## File Map

- `app/page.tsx`: chat UI, frontend tool watcher, visible UX state.
- `app/api/assistant/chat/route.ts`: streaming AI route.
- `lib/ai/models.ts`: model dropdown metadata and allowed model IDs.
- `agents/assistant/prompt.ts`: system prompt builder.
- `agents/assistant/agents/parallel.ts`: internal Planner and Frontend UX worker agents.
- `agents/assistant/tools/skills.ts`: markdown skill loader.
- `agents/assistant/tools/project.ts`: starter project snapshot tool.
- `agents/assistant/tools/frontend.ts`: frontend UX instruction tool.
- `agents/assistant/tools/parallel.ts`: tool that runs Planner and Frontend UX workers concurrently.
- `agents/assistant/skills/_index.md`: manifest telling the model which skill to load.
- `agents/assistant/skills/parallel-agents.md`: playbook for when to run the two workers.
- `agents/assistant/skills/*.md`: skill playbooks.
- `lib/ai/registry.ts`: provider/model selection.
- `next.config.ts`: Vercel/Next config, including markdown skill bundling.
- `.claude/skills/nextjs-ai-review/SKILL.md`: local review checklist skill.

## How Skill Loading Works

The base prompt includes only the `_index.md` manifest and always-on voice rules. When a user asks for a workflow, the model should load exactly one relevant playbook:

```text
User asks for a frontend UX demo
Model reads the skill index
Model calls loadSkill({ name: "frontend-ux" })
Model follows that playbook
Model calls the related tool, such as setFrontendMode(...)
```

Parallel agent work uses the same loading pattern. The top-level assistant loads `parallel-agents`, calls `runParallelAgents`, then synthesizes the two worker outputs:

```text
User asks for two agents at once
Model reads the skill index
Model calls loadSkill({ name: "parallel-agents" })
Model calls runParallelAgents({ task })
Planner Agent and Frontend UX Agent run concurrently
Model writes one final synthesis after the split panels render
```

This keeps the base prompt small and makes behavior easy to review in git. Add new behavior as markdown first, then add tools only when the behavior needs real capability.

## Adding A New Skill

1. Create `agents/assistant/skills/<skill-name>.md`.
2. Add frontmatter with `name`, `description`, `when_to_load`, and `allowed_tools`.
3. Add the skill to `ALLOWED_SKILLS` in `agents/assistant/tools/skills.ts`.
4. Add a row to `agents/assistant/skills/_index.md`.
5. If the skill needs capability, add a tool in `agents/assistant/tools`.
6. Register that tool in `app/api/assistant/chat/route.ts`.
7. Run `npm run lint` and `npm run build`.

If a skill is intended for a worker agent, register only the tools that worker needs. Worker agents should not receive user-visible side-effect tools such as `setFrontendMode`; the top-level assistant remains the only layer that can request visible frontend changes.

## Adding A Server Tool

Use `tool()` from the AI SDK and a Zod input schema:

```ts
export const exampleTool = tool({
  description: "Do one specific thing. State when to call it and when not to.",
  inputSchema: z.object({
    value: z.string().min(1),
  }),
  execute: async ({ value }) => {
    return { ok: true, value };
  },
});
```

Tool rules:

- Keep one responsibility per tool.
- Validate inputs with Zod.
- Return structured JSON, not prose.
- Return `{ ok: boolean, ... }` for actions.
- Never accept privileged identity, secrets, or tenant IDs from the model as tool inputs.
- Register tools explicitly in the route handler.

## Model Selection

The UI exposes a model dropdown, but the browser does not send arbitrary model strings. It sends one `modelId` from the allowlist in `lib/ai/models.ts`.

Current model options:

- `openai:gpt-4o-mini`
- `openai:gpt-5.5`
- `anthropic:claude-sonnet-4-6`
- `anthropic:claude-opus-4-8`
- `anthropic:claude-haiku-4-5-20251001`
- `inception:mercury-2`

The route validates `modelId` with Zod before selecting the provider in `lib/ai/registry.ts`.

To add a model:

1. Confirm the account can access the model through the provider's model list endpoint.
2. Add one entry to `MODEL_OPTIONS` in `lib/ai/models.ts`.
3. Ensure the right provider and API key are handled in `lib/ai/registry.ts`.
4. Smoke test with a real chat request, especially if the route uses tools.

Required environment variables:

- `OPENAI_API_KEY` for OpenAI models.
- `ANTHROPIC_API_KEY` for Anthropic models.
- `INCEPTION_API_KEY` for Inception Labs Mercury models.

## Frontend UX Tools

Frontend tools should not let the model directly mutate the browser. Instead:

1. The server tool validates the requested UI instruction.
2. The tool returns a typed output.
3. The client watches completed message parts.
4. The client applies the side effect once per tool call.

This repo includes a working example:

- Skill: `agents/assistant/skills/frontend-ux.md`
- Tool: `setFrontendMode` in `agents/assistant/tools/frontend.ts`
- Client watcher: `useFrontendToolEffects` in `app/page.tsx`

Try:

```text
Load the frontend UX skill and set the interface to review mode.
```

Expected result:

- The model calls `loadSkill`.
- The model calls `setFrontendMode`.
- The page changes its visible UX mode banner.
- The tool call appears in the transcript.

## Multiple Agents

Start with one user-facing orchestrator unless the product has a hard reason to split. Most MVPs should model "multiple agents" as multiple skills and tools inside one orchestrator:

- Intake skill
- Research skill
- Drafting skill
- Frontend UX skill
- Deployment skill

This scaffold includes one explicit parallel-worker example:

- Skill: `agents/assistant/skills/parallel-agents.md`
- Tool: `runParallelAgents` in `agents/assistant/tools/parallel.ts`
- Workers: Planner Agent and Frontend UX Agent in `agents/assistant/agents/parallel.ts`
- UI: split result panels rendered from `tool-runParallelAgents`

The data flow is:

1. User asks for parallel agents.
2. The top-level assistant loads `parallel-agents`.
3. The assistant calls `runParallelAgents({ task })`.
4. `runParallelAgents` starts the Planner Agent and Frontend UX Agent with the selected `modelId`.
5. Each worker has a bounded step budget and a restricted tool set.
6. The tool returns structured results:

```ts
{
  ok: boolean;
  agents: Array<{
    name: "Planner Agent" | "Frontend UX Agent";
    status: "fulfilled" | "rejected";
    text: string;
    elapsedMs: number;
  }>;
  summaryHint: string;
}
```

7. `app/page.tsx` renders split panels with each worker's status, elapsed time, and final output.
8. The top-level assistant writes the final synthesized answer.

Try:

```text
Run the planner and frontend UX agents at the same time for improving this scaffold.
```

Expected result:

- The top-level assistant calls `runParallelAgents`.
- Planner Agent and Frontend UX Agent run concurrently.
- The transcript shows two split panels with each worker's result.
- The top-level assistant synthesizes both results into one final answer.
- `setFrontendMode` is not called unless the user explicitly asks to change the visible UI mode.

When the domain becomes complex, introduce explicit modes before introducing separate agents:

- `chat`: user-driven conversation.
- `briefing`: structured summary.
- `digest`: scheduled proactive output.
- `review`: stricter checks before an action.

Only split into separate agents when they need different memory, permissions, models, or durable execution semantics.

## Production Hardening Checklist

- Add auth before any user-specific data is introduced.
- Add request body limits and history trimming.
- Add persistence for sessions, consent, and memory.
- Add audit logs for write actions.
- Add approval gates for sensitive or irreversible operations.
- Add evals for important skills.
- Add observability for model latency, tool failures, and cost.
- Keep `.env.local` out of git.
- Store production secrets in Vercel project environment variables.

## Local And Cloud Validation

Run locally:

```bash
npm install
npm run dev
```

Validate before deploy:

```bash
npm run lint
npm run build
```

Deploy:

```bash
npx vercel@latest --prod --scope ahmedkhan25s-projects
```

Cloud smoke test:

```text
Load the MVP setup skill and tell me what is wired.
Load the frontend UX skill and set the interface to focus mode.
Run the planner and frontend UX agents at the same time for improving this scaffold.
```

If the frontend skill changes the banner and the parallel-agent prompt renders two worker panels on the deployed app, the route, tool loop, skill loading, worker orchestration, and client renderer are all working.
