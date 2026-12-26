export const settingsSections = [
  ['general', 'General'],
  ['appearance', 'Appearance'],
  ['models', 'AI & Agents'],
  ['memory', 'Memory'],
  ['accounts', 'Account Management'],
  ['usage', 'Usage & Limits'],
  ['workspace', 'Workspace'],
  ['privacy', 'Data & Privacy'],
  ['advanced', 'Advanced'],
  ['about', 'About & Legal'],
] as const;
export type SettingsSection = (typeof settingsSections)[number][0];
export const settingsRegistry = [
  {section:'general',label:'Voice typing',keywords:'voice speech microphone dictation transcribe speak talk parakeet',selector:'#voice-typing'},
  {section:'accounts',label:'Connections',keywords:'accounts API key profiles authentication onboarding',selector:'#connection-management'},
  {section:'usage',label:'Provider usage & limits',keywords:'quota context retry billing recovery fallback',selector:'#provider-usage'},
  {section:'about',label:'About & Legal',keywords:'licenses privacy policy terms provider troubleshooting version updates',selector:'#provider-information'},
  {section:'appearance',label:'Typography',keywords:'font fonts comic sans segoe arial cascadia consolas monospace typeface conversation side chat code editor terminal size weight ligatures line spacing',selector:'#typography'},
  {section:'models',label:'Plugins',keywords:'plugins mcp servers tools extensions github context7 playwright figma notion linear connectors',selector:'#plugin-management'},
  {section:'appearance',label:'Font library',keywords:'font library download fonts google fonts fontsource inter roboto jetbrains mono fira code comic neue import ttf otf woff curated pack license',selector:'#font-library'},
  {section:'models',label:'Approvals in Work mode',keywords:'approve approval permission level ask every time commands serious automatic safety',selector:'#approval-level'},
  {section:'models',label:'Free models',keywords:'free models ollama lm studio local computer groq google gemini openrouter nvidia cloudflare api key plan limits',selector:'#free-models'},
  {section:'models',label:'Skills',keywords:'skills skill.md guides agents folder claude codex opencode approved online search',selector:'#skills'},
  {section:'models',label:'Performance',keywords:'telemetry metrics statistics outcomes verified tests duration tokens handoff retention export delete privacy',selector:'#performance-management'},
  {section:'workspace',label:'Project intelligence',keywords:'profile languages scripts commands manifest refresh freshness worktree git',selector:'#project-intelligence'},
  {section:'memory',label:'About you',keywords:'memory personal general context profile preferences remember me',selector:'#memory-user'},
  {section:'memory',label:'Project memory',keywords:'remember agents learned facts failed worked forget rules notes share other projects milo mode',selector:'#memory-projects'},
  {section:'models',label:'Jev decisions',keywords:'jev typesafe vercel gateway api key playground auto mode evaluation decision journal',selector:'#jev-management'},
  {section:'models',label:'Antigravity setup',keywords:'agy executable API key authentication terminal models Google account sign out change login logout',selector:'#antigravity-management'},
  {section:'workspace',label:'Open ordinary links',keywords:'browser default internal external oauth',selector:'[aria-label="Open ordinary links"]'},
  {section:'workspace',label:'Restore browser pages',keywords:'browser restore session tabs history',selector:'[aria-label="Restore browser pages"]'},
  {section:'workspace',label:'Default browser zoom',keywords:'browser page zoom',selector:'[aria-label="Default browser zoom"]'},
  {
    section: 'general',
    label: 'Interface font',
    keywords: 'font family system segoe arial',
    selector: '[aria-label="Interface font"]',
  },
  {
    section: 'general',
    label: 'Application zoom',
    keywords: 'scale size percent',
    selector: '[aria-label="Application zoom"]',
  },
  {
    section: 'general',
    label: 'Send with Enter',
    keywords: 'keyboard conversation notes shift enter',
    selector: '[aria-label="Send with Enter"]',
  },
  {
    section: 'general',
    label: 'Sidebar behavior',
    keywords: 'navigation collapse',
    selector: '[aria-label="Sidebar mode"]',
  },
  {
    section: 'general',
    label: 'Keyboard shortcuts',
    keywords: 'commands key combinations reference',
    selector: '#keyboard-shortcuts',
  },
  {
    section: 'appearance',
    label: 'Appearance mode',
    keywords: 'dark light black system',
    selector: '.base-options button',
  },
  {
    section: 'appearance',
    label: 'Theme presets',
    keywords: 'palette forest aurora oceanic sunset cosmic arctic obsidian custom',
    selector: '.palette-options button',
  },
  {
    section: 'appearance',
    label: 'Accent colors',
    keywords: 'single dual triple primary secondary tertiary',
    selector: '[aria-label="Primary accent color"]',
  },
  {
    section: 'appearance',
    label: 'Background and motion',
    keywords: 'background effects glass ambient motion gradient animation speed',
    selector: '#background-motion',
  },
  {
    section: 'models',
    label: 'OpenCode runtime',
    keywords: 'connect reconnect service version manage',
    selector: '#runtime-management',
  },
  {
    section: 'models',
    label: 'Inference providers',
    keywords: 'nvidia google authentication configure login',
    selector: '#provider-management',
  },
  {
    section: 'models',
    label: 'Model catalog',
    keywords: 'models metadata reasoning variants health configured verified',
    selector: '[aria-label="Search model audit"]',
  },
  {
    section: 'models',
    label: 'Model diagnostics',
    keywords: 'errors exact id verification tokens limits',
    selector: '#model-diagnostic-details>summary',
  },
  {
    section: 'workspace',
    label: 'Editor font size',
    keywords: 'monaco text',
    selector: '[aria-label="Editor font size"]',
  },
  {
    section: 'workspace',
    label: 'Terminal font size',
    keywords: 'powershell shell text',
    selector: '[aria-label="Terminal font size"]',
  },
  {
    section: 'workspace',
    label: 'Wrap editor lines',
    keywords: 'word wrap',
    selector: '[aria-label="Wrap editor lines"]',
  },
  {
    section: 'workspace',
    label: 'Reset workspace layout',
    keywords: 'panels dock split defaults',
    selector: '#workspace-layout',
  },
  {
    section: 'workspace',
    label: 'Browser and Git',
    keywords: 'sandbox preview read only status diff',
    selector: '#workspace-browser',
  },
  {
    section: 'workspace',
    label: 'Permission rules',
    keywords: 'chat work approvals build plan',
    selector: '#permission-rules',
  },
  {
    section: 'privacy',
    label: 'Application data location',
    keywords: 'local sqlite folder copy path export privacy',
    selector: '#data-location',
  },
  {
    section: 'advanced',
    label: 'Application information',
    keywords: 'about version electron chromium node build',
    selector: '.build-facts',
  },
  {
    section: 'advanced',
    label: 'Diagnostics',
    keywords: 'logs sanitized troubleshooting report',
    selector: '#application-diagnostics',
  },
] satisfies { section: SettingsSection; label: string; keywords: string; selector: string }[];
export function findSettings(query: string) {
  const words = query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return words.length
    ? settingsRegistry.filter((s) =>
        words.every((w) => `${s.label} ${s.keywords} ${s.section}`.toLowerCase().includes(w)),
      )
    : [];
}
