---
name: vercel-deploy
description: Deploy and smoke test the Medical Briefing Agent.
when_to_load: User asks how to deploy, configure environment variables, or test after deployment.
allowed_tools: [createMedicalBriefing]
---

# Vercel Deploy

Before deployment, run:

```bash
npm run typecheck
npm run build
```

Required environment variables depend on the selected model:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `INCEPTION_API_KEY`

Post-deploy smoke tests:

1. Generate a briefing for `NSCLC`.
2. Generate a briefing for `T2D`.
3. Enter `diabetes` and confirm the system asks for clarification.
4. Confirm citations, confidence, verify flags, and audit metadata render.
5. Export JSON and print/export PDF.
