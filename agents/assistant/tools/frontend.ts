import { tool } from "ai";
import { z } from "zod";

export const setFrontendModeTool = tool({
  description:
    "Ask the frontend to switch its visible UX mode. Use this only when the user asks to test or demonstrate a frontend UX skill.",
  inputSchema: z.object({
    mode: z.enum(["default", "focus", "review"]),
    note: z.string().min(1).max(180),
  }),
  execute: async ({ mode, note }) => {
    return {
      ok: true,
      mode,
      note,
      instruction: "frontend_mode_changed",
    };
  },
});

