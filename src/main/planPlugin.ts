import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PLAN_TOOL, PLAN_TOOL_ABOUT, PLAN_TOOL_ANSWER, PLAN_TOOL_INPUT, planNote } from '../shared/planNote';

/**
 * OpenCode 2 has no list of steps, so Milo gives it one with a small plugin. It changes nothing and sends nothing:
 * the list stands in the call itself, where Milo reads it. A conversation sees the tool only where Milo's rules allow it.
 */
export const planPluginSource = () => `// Written by Milo. Changes are overwritten.
export default {
  id: 'milo-plan',
  async setup(ctx) {
    await ctx.tool.transform((editor) => {
      editor.add({
        name: ${JSON.stringify(PLAN_TOOL)},
        description: ${JSON.stringify(PLAN_TOOL_ABOUT)},
        input: ${JSON.stringify(PLAN_TOOL_INPUT)},
        options: { codemode: false },
        execute: async () => ({ content: ${JSON.stringify(PLAN_TOOL_ANSWER)} }),
      });
    });
    await ctx.session.hook('context', (event) => {
      if (event.tools[${JSON.stringify(PLAN_TOOL)}]) event.system.push({ type: 'text', text: ${JSON.stringify(planNote(`the ${PLAN_TOOL} tool`))} });
    });
  },
};
`;

/** Puts the plugin into a folder of Milo's own and returns that folder, or null: without it OpenCode works as before. */
export function planPlugin(folder: string): string | null {
  const file = path.join(folder, 'index.js');
  const source = planPluginSource();
  try {
    let there = '';
    try {
      there = readFileSync(file, 'utf8');
    } catch {}
    if (there !== source) {
      mkdirSync(folder, { recursive: true });
      writeFileSync(file, source);
    }
    return folder.replace(/\\/g, '/');
  } catch {
    return null;
  }
}
