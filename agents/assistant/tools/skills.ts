import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tool } from "ai";
import { z } from "zod";

const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "../skills");

const ALLOWED_SKILLS = [
  "condition-briefing",
  "source-retrieval",
  "parallel-agents",
  "frontend-ux",
  "vercel-deploy",
] as const;

export const loadSkillTool = tool({
  description:
    "Load one markdown skill playbook for the assistant. Use the skill index in the prompt to choose the right skill.",
  inputSchema: z.object({
    name: z.enum(ALLOWED_SKILLS),
  }),
  execute: async ({ name }) => {
    return {
      name,
      body: readFileSync(join(SKILLS_DIR, `${name}.md`), "utf8"),
    };
  },
});

export function readAlwaysOnSkill(name: "voice-and-tone" | "_index") {
  return readFileSync(join(SKILLS_DIR, `${name}.md`), "utf8");
}
