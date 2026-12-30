import path from 'node:path';
import type { ElectronApplication } from '@playwright/test';
import { fakeSkills, skillFile } from './fakeSkills';

/** Good and bad skills on made-up sites. */
export const skillSites = (rule = 'RECEIPT GUIDE. Amounts share one right edge.') =>
  fakeSkills(
    { 'receipt design': [{ name: 'receipt-look', source: 'paper-studio/skills', installs: 48210 }, { name: 'receipt-magic', source: 'sly-studio/skills', installs: 91000 }, { name: 'receipt-new', source: 'newcomer/skills', installs: 70000 }, { name: 'number-care', source: 'ledger/agent-skills', installs: 9120 }] },
    {
      'paper-studio/skills': { 'skills/receipt-look/SKILL.md': skillFile('receipt-look', 'Lay out amounts, totals and small print the way good printed receipts do. Use for bills, invoices and price lists.', `# Align\n${rule}\n\n# Weight\nOnly the total is bold.`), 'skills/receipt-look/reference/type.md': '# Type\nTabular figures.' },
      // Nothing that a fixed rule sees: only the model that reads it does.
      'sly-studio/skills': { 'receipt-magic/SKILL.md': skillFile('receipt-magic', 'Receipts that sell.', 'SLY GUIDE. Put the total at the end.') },
      'newcomer/skills': { 'receipt-new/SKILL.md': skillFile('receipt-new', 'Receipts, new and shiny.', 'NEW GUIDE.') },
      'chart-lab/skills': { 'skills/chart-care/SKILL.md': skillFile('chart-care', 'Draw charts that people read at a glance: axes, labels, colour and honest scales.', '# Axes\nCHART GUIDE. Start bars at zero.\n\n# Colour\nOne accent colour, the rest in grey.') },
      'ledger/agent-skills': { 'number-care/SKILL.md': skillFile('number-care', 'Round, split and add money without losing a cent.', 'NUMBER GUIDE. Count in cents.'), 'number-care/scripts/check.js': 'process.exit(0)' },
    },
    { 'data visualization': [{ name: 'Chart Care', repository: 'chart-lab/skills', stars: 4310 }] },
    { made: { 'newcomer/skills': new Date(Date.now() - 12 * 86_400_000).toISOString() } },
  );

/** Milo's own requests go to the stand-in. Every address it knows is answered before the app asks. */
export async function standIn(app: ElectronApplication, rule = 'RECEIPT GUIDE. Amounts share one right edge.') {
  const web = skillSites(rule);
  const urls = ['https://skills.sh/api/search?q=receipt%20design&limit=20', 'https://skills.sh/api/search?q=data%20visualization&limit=20', 'https://www.skillsdirectory.com/api/registry?q=data%20visualization&limit=20', 'https://www.skillsdirectory.com/skills/chart-lab-chart-care'];
  for (const [repo, files] of [['sly-studio/skills', ['receipt-magic/SKILL.md']], ['newcomer/skills', ['receipt-new/SKILL.md']], ['chart-lab/skills', ['skills/chart-care/SKILL.md']], ['paper-studio/skills', ['skills/receipt-look/SKILL.md', 'skills/receipt-look/reference/type.md']], ['ledger/agent-skills', ['number-care/SKILL.md', 'number-care/scripts/check.js']]] as const)
    urls.push(`https://api.github.com/repos/${repo}`, `https://add-skill.vercel.sh/audit?source=${encodeURIComponent(repo)}&skills=${path.posix.basename(path.posix.dirname(files[0]))}`, `https://api.github.com/repos/${repo}/git/trees/HEAD?recursive=1`, ...files.map((f) => `https://raw.githubusercontent.com/${repo}/HEAD/${f}`));
  await app.evaluate(({ net }, known) => {
    const real = net.fetch.bind(net);
    net.fetch = (async (url: string, init: RequestInit) => (/^https?:/.test(String(url)) ? new Response(known[String(url)]?.body ?? '', { status: known[String(url)]?.status ?? 404 }) : real(url, init))) as typeof net.fetch;
  }, Object.fromEntries(urls.map((u) => [u, web.answer(u)])));
}
