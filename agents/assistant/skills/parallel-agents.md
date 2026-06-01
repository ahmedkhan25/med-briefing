---
name: parallel-agents
description: Run the Planner Agent and Frontend UX Agent concurrently, then synthesize their outputs.
when_to_load: User asks to run multiple agents, two agents at once, parallel workers, or Planner plus Frontend UX review.
allowed_tools: [runParallelAgents]
---

# Parallel Agents

Use this skill when the user wants more than one specialist perspective at the same time.

The system has two internal workers:

- Planner Agent: implementation structure, sequencing, risks, and validation.
- Frontend UX Agent: interface behavior, visible states, interaction clarity, and user feedback.

## Canonical flow

1. Call `runParallelAgents({ task })` with the user's concrete task.
2. Wait for both worker results.
3. Synthesize the two perspectives into one clear answer.
4. Mention that the split panels show the worker outputs.

Do not present the workers as separate user-facing chats. The top-level assistant remains responsible for the final answer.

Do not call `setFrontendMode` unless the user explicitly asks to change or test the visible frontend mode.

## Output expectations

The tool returns two agent records:

- Planner Agent: implementation structure, sequencing, risks, and validation.
- Frontend UX Agent: visible states, interaction clarity, user control, and failure display.

Each record includes status, elapsed time, and final text. If either worker fails, explain which one failed and use the successful worker output as partial evidence instead of pretending both completed.

## Guardrails

- Keep the user's original task intact when passing it to `runParallelAgents`.
- Do not ask the user to read the panels before you synthesize; the final answer should stand on its own.
- Do not trigger visible frontend side effects from this skill unless the user explicitly requested a UX mode change.
- Do not claim the workers have separate memory, permissions, or deployment authority. They are internal bounded workers.
