/**
 * Which guide for which work: one that leads, others for certain cases, and what decides between them. Each was looked through by hand on 2 January 2027.
 * The words find the kind of work, in Milo mode and in Work mode. A guide is taken from the version that was looked through, and checked again like any other.
 */
export type SkillPick = {
  id: string;
  from: string;
  /** In which case it goes before the first one, in words for whoever plans. */
  when?: string;
  /** The same for the code: in the words of the user, or in the files of the project. */
  sign?: RegExp;
  has?: RegExp;
};
export type SkillKind = {
  id: string;
  title: string;
  words: RegExp;
  /** The first leads, unless the case of another one is given. */
  picks: SkillPick[];
  /** When the work is done better without any. `always`: unless the case of a pick is given. */
  none?: { when: string; sign?: RegExp; has?: RegExp; always?: boolean }[];
};

/** The version of each project that was looked through. */
export const LOOKED_THROUGH: Record<string, string> = {
  'addyosmani/agent-skills': 'abeb209c43eb9fff62ab078d48c16d8d11d6257c',
  'affaan-m/ECC': 'e9d7b7fea1f123b175ae11730b3ddb9af27930d9',
  'anthropics/skills': '719bc4d770751e89b8937629f83a2f87bcdef070',
  'blader/humanizer': '4440bf266fc1958ed52729e830c0c9139f6dbfc3',
  'cathrynlavery/diagram-design': 'faa9d4fdd6a57736fa5061c33e97e0e6ce86b16f',
  'CloudAI-X/threejs-skills': '9dd1234d3a3bbc23be6d0d46bce63c2962b940c6',
  'cloudflare/skills': '632f781b4a1f889050af7dbf70e83375135ba1ad',
  'coreyhaines31/marketingskills': '47035bbd89c1b472dc54c011189d234d68e9c234',
  'edenfunf/reelmimic': '12ad8dc522756adcb2a5102f368cda27c0aac0f8',
  'emilkowalski/skills': '3ee2f065beba5b627beba0217d79d17b9c2a8423',
  'greensock/gsap-skills': 'aed9cfd3277740755f6bfc1155c7aa645403b760',
  'heydamir/unslop': '86c7e48a902b3ebab404a79489efdf16ae068773',
  'heygen-com/hyperframes': '95e633ab88b0f741a1834702057b062b5adad968',
  'kepano/obsidian-skills': '43d0e1faa2c671b07264cfd5e2406d6f5745eba5',
  'Leonxlnx/cinetic': '07e41b240ad41e3831732b2257e491882b6c4ef3',
  'MadsLorentzen/ai-job-search': '1b3ac0ba80fc47ea15475d338228c3fc6d4c666c',
  'markdown-viewer/skills': '25078049ce043b0e5890c605b98e56bd5f925e79',
  'mattpocock/skills': '558baad362af1352fb24c7998d758ba15ed8d581',
  'nateherkai/scroll-craft': '75d81f74e83692add18cd7a8a8e078b8a887a579',
  'nextlevelbuilder/ui-ux-pro-max-skill': 'c5bf3c9af7498dd38ffc0cf74b3c244208d42ea6',
  'obra/superpowers': '522986dabe61efd8bee711a6ffe30df679cf6195',
  'remotion-dev/skills': '82b4a2d87e24bab5384976b91a8aa2ed3da4162a',
  'sanskarprajapati/claude-2D-animation': '45bf7d000e52312871d6c36938d86bfe660a21b3',
  'sergebulaev/linkedin-skills': '690673a8f3a35af334ce5b816dce40d533bad9fe',
  'siyuan-liu31/animeflow': 'b1f6eeceafdeb778b98d3662c56c0d981b2583dc',
  'vercel-labs/agent-skills': '18e8440f8e9eebe072fe1617bf19af957e942a97',
  'wshobson/agents': '6bd882757248cbe78282d8625b61fec169bf3045',
};

/** The more special kind stands before the more general one, when words fit both. */
export const GOES_BEFORE: [string, string][] = [
  ['script', 'film'], ['anime-film', 'film'], ['film', 'motion'], ['3d', 'motion'], ['3d', 'motion-engine'], ['payments', 'login'], ['login', 'security'], ['mobile', 'look'], ['seo', 'look'],
  ['api', 'look'], ['database', 'look'], ['a11y', 'look'], ['slides', 'look'], ['diagram', 'look'], ['poster', 'look'], ['notes', 'look'], ['jobs', 'look'], ['jobs', 'article'], ['email', 'sales'], ['social', 'sales'], ['research', 'article'],
];
/** Two of these in one step pull the work apart. */
export const APART: [string, string][] = [['anime-film', 'film'], ['film', 'motion'], ['anime-film', 'motion'], ['sales', 'social'], ['sales', 'article'], ['debug', 'look'], ['debug', 'motion']];
/** The same kind, and still made for each other. */
export const TOGETHER: [string, string][] = [['pptx', 'theme-factory']];

export const SKILL_WORK: SkillKind[] = [
  {
    id: 'look', title: 'Look of a page or app', words: /\b(?<!(api|system|database|schema|table) )design\b|\b(ui|ux|websites?|landing|web ?(page|site|app)s?|dashboards?|interfaces?|look|styl(e|ing)|portfolio|storytelling page)\b/i,
    picks: [
      { id: 'frontend-design', from: 'anthropics/skills' },
      { id: 'scroll-craft', from: 'nateherkai/scroll-craft', when: 'the page tells a story while one scrolls, or it is a launch on one page', sign: /\b(story ?telling|tells? (a |the |its )?stor(y|ies)|scroll\w*|launch page|one.page launch)\b/i },
      { id: 'apple-design', from: 'emilkowalski/skills', when: 'it should feel like an app by Apple', sign: /\b(apple|iphone|ios|macos)\b.{0,20}\b(like|look|style|feel\w*|design)\b|\b(like|look|style|feel\w*)\b.{0,20}\b(apple|iphone|ios|macos)\b/i },
      { id: 'ui-ux-pro-max', from: 'nextlevelbuilder/ui-ux-pro-max-skill', when: 'there are many screens, forms or tables, or it is for a bank, health, school, an office or older people', sign: /\b(bank\w*|health\w*|clinic\w*|hospitals?|patients?|schools?|insurance|government|office tool|admin|crm|forms? and tables?|many screens|older people|elderly|seniors)\b/i },
    ],
    none: [{ when: 'the project has its own design rules', has: /(^|\n)(DESIGN|STYLEGUIDE|BRAND)\.md\b/i }],
  },
  {
    id: 'motion', title: 'Movement and small reactions', words: /\b(animat\w*|motion(?! graphics)|transitions?|micro ?-?interactions?|gestures?)\b/i,
    picks: [
      { id: 'emil-design-eng', from: 'emilkowalski/skills' },
      { id: 'animate-expo', from: 'emilkowalski/skills', when: 'the project is made with Expo or React Native', has: /"(expo|react-native)"\s*:/i },
      { id: 'improve-animations', from: 'emilkowalski/skills', when: 'there is movement already and it feels wrong', sign: /\b(improve|fix|janky|jerky|laggy|stutter\w*|feels? (wrong|off|slow))\b.{0,40}\b(animat\w*|motion|transitions?)\b|\b(animat\w*|motion|transitions?)\b.{0,40}\b(janky|jerky|laggy|stutter\w*|feels? (wrong|off|slow))\b/i },
      { id: 'choreograph', from: 'emilkowalski/skills', when: 'many things come in one after the other', sign: /\b(stagger\w*|one after (the other|another)|choreograph\w*|in sequence)\b/i },
      { id: 'react-view-transitions', from: 'vercel-labs/agent-skills', when: 'one page of a React app turns into the next', sign: /\b(page|view|route) (changes?|transitions?)\b/i, has: /"react"\s*:/i },
    ],
  },
  {
    id: 'motion-engine', title: 'A code library for movement', words: /\b(gsap|scroll\w*|timelines?)\b/i,
    picks: [
      { id: 'gsap-scrolltrigger', from: 'greensock/gsap-skills' },
      { id: 'gsap-react', from: 'greensock/gsap-skills', when: 'React and GSAP are both in the project', has: /"gsap"[\s\S]*"react"\s*:|"react"[\s\S]*"gsap"\s*:/i },
      { id: 'gsap-timeline', from: 'greensock/gsap-skills', when: 'there is a long timeline', sign: /\btimelines?\b/i },
    ],
    none: [{ when: 'the project moves things with Motion already', has: /"(motion|framer-motion)"\s*:/i }],
  },
  {
    id: '3d', title: 'Real 3D on a page', words: /\b(3d|three\.?js|webgl|shaders?)\b/i,
    picks: [
      { id: 'threejs-fundamentals', from: 'CloudAI-X/threejs-skills' },
      { id: 'threejs-react-three-fiber', from: 'CloudAI-X/threejs-skills', when: 'the project is made with React', has: /"react"\s*:/i },
      { id: 'threejs-materials', from: 'CloudAI-X/threejs-skills', when: 'there are reflections, glass or metal', sign: /\b(reflect\w*|glass|metal\w*|chrome)\b/i },
      { id: 'threejs-shaders', from: 'CloudAI-X/threejs-skills', when: 'it needs shaders of its own', sign: /\b(shaders?|glsl)\b/i },
    ],
  },
  {
    id: 'react', title: 'Fast and clean React', words: /\b(react|next\.?js)\b.*\b(performance|slow|fast\w*|optimi\w+|component\w*|refactor\w*)\b|\b(performance|optimi\w+)\b.*\b(react|next\.?js)\b/i,
    picks: [
      { id: 'react-best-practices', from: 'vercel-labs/agent-skills' },
      { id: 'composition-patterns', from: 'vercel-labs/agent-skills', when: 'components have too many switches', sign: /\b(too many props|boolean props|composition|compound components?)\b/i },
      { id: 'performance-optimization', from: 'addyosmani/agent-skills' },
    ],
  },
  {
    id: 'mobile', title: 'Phone apps', words: /\b(android|ios|iphone|mobile|phone) ?(apps?|screens?)\b|\b(android|react native|expo|flutter|kotlin|swift(ui)?)\b/i,
    picks: [
      { id: 'mobile-native', from: 'emilkowalski/skills' },
      { id: 'react-native-skills', from: 'vercel-labs/agent-skills', when: 'the project is made with Expo or React Native', sign: /\b(react native|expo)\b/i, has: /"(expo|react-native)"\s*:/i },
      { id: 'mobile-android-design', from: 'wshobson/agents', when: 'it is made with Kotlin or Compose, for Android', sign: /\b(android|kotlin|compose)\b/i, has: /\.kts?\b|AndroidManifest/i },
      { id: 'write-swift', from: 'emilkowalski/skills', when: 'it is made with Swift, for the iPhone', sign: /\b(ios|iphone|swift(ui)?)\b/i, has: /\.swift\b|\.xcodeproj/i },
    ],
  },
  {
    id: 'a11y', title: 'Usable for everyone', words: /\b(accessib\w+|a11y|screen readers?|wcag|contrast)\b/i,
    picks: [
      { id: 'accessibility-engineering', from: 'addyosmani/agent-skills' },
      { id: 'wcag-audit-patterns', from: 'wshobson/agents', when: 'a report against the rules is wanted', sign: /\b(wcag|audit|report|complian\w+)\b/i },
      { id: 'web-design-guidelines', from: 'vercel-labs/agent-skills', when: 'it is only a quick look over a page that exists', sign: /\b(quick (look|check)|look over)\b/i },
    ],
  },
  {
    id: 'charts', title: 'Charts on a page or in a report', words: /\b(?<!(flow|org) ?)(charts?|graphs?)\b(?! ?(view|database))|\b(plots?|data vi[sz]\w*|visuali[sz]\w+)\b/i,
    picks: [
      { id: 'data-storytelling', from: 'wshobson/agents' },
      { id: 'kpi-dashboard-design', from: 'wshobson/agents', when: 'the page is full of key numbers', sign: /\b(kpis?|key numbers|metrics|dashboards?)\b/i },
    ],
  },
  {
    id: 'plan-code', title: 'Planning something big', words: /\b(specs?|specification|requirements?|build plan|implementation plan|architecture)\b(?! diagram)/i,
    picks: [
      { id: 'to-spec', from: 'mattpocock/skills' },
      { id: 'codebase-design', from: 'mattpocock/skills', when: 'the way existing code is built up changes', sign: /\b(architecture|restructur\w+|modules?)\b/i },
      { id: 'writing-plans', from: 'obra/superpowers', when: 'the idea is clear and only the steps are missing', sign: /\b(implementation plan|build plan|steps)\b/i },
      { id: 'spec-driven-development', from: 'addyosmani/agent-skills' },
    ],
  },
  {
    id: 'tests', title: 'Tests', words: /\b(tests?|testing|tdd|test.driven|playwright|vitest|pytest)\b/i,
    picks: [
      { id: 'tdd', from: 'mattpocock/skills' },
      { id: 'webapp-testing', from: 'anthropics/skills', when: 'a real page is clicked through', sign: /\b(playwright|browser tests?|end.to.end|e2e|click through)\b/i },
      { id: 'test-driven-development', from: 'obra/superpowers' },
    ],
  },
  {
    id: 'debug', title: 'Finding a fault', words: /\b(bugs?|debug\w*|crash\w*|broken|not working|errors?)\b/i,
    picks: [
      { id: 'systematic-debugging', from: 'obra/superpowers' },
      { id: 'diagnosing-bugs', from: 'mattpocock/skills', when: 'it happens only sometimes, or gets slower', sign: /\b(sometimes|flaky|intermittent\w*|random(ly)?|slower|memory leak)\b/i },
      { id: 'debugging-and-error-recovery', from: 'addyosmani/agent-skills', when: 'building or installing breaks', sign: /\b(build|install\w*|compil\w+) (fails?|breaks?|errors?|broken)\b/i },
    ],
  },
  {
    id: 'review', title: 'Looking over code', words: /\b(code review|review (the |my |this )?(code|changes?|diff|pull request|pr))\b/i,
    picks: [
      { id: 'code-review', from: 'mattpocock/skills' },
      { id: 'doubt-driven-development', from: 'addyosmani/agent-skills', when: 'it is about payment, login or deleting data', sign: /\b(payments?|log ?in|auth\w*|delet\w+)\b/i },
      { id: 'code-review-and-quality', from: 'addyosmani/agent-skills' },
    ],
  },
  {
    id: 'refactor', title: 'Tidying code', words: /\b(refactor\w*|clean ?up|simplif\w+|messy code)\b/i,
    picks: [
      { id: 'improve-codebase-architecture', from: 'mattpocock/skills' },
      { id: 'deprecation-and-migration', from: 'addyosmani/agent-skills', when: 'it moves to another library or version', sign: /\b(migrat\w+|upgrade|deprecat\w+|move to (version|v\d))\b/i },
      { id: 'code-simplification', from: 'addyosmani/agent-skills', when: 'it is one file or function', sign: /\b(function|this file|one file|simplif\w+)\b/i },
    ],
  },
  {
    id: 'security', title: 'Security', words: /\b(secur\w*|vulnerab\w+|hardening|pen ?test\w*)\b/i,
    picks: [
      { id: 'security-and-hardening', from: 'addyosmani/agent-skills' },
      { id: 'stride-analysis-patterns', from: 'wshobson/agents', when: 'something that exists is to be checked', sign: /\b(audit|threat\w*|is it safe|check my (app|site|code))\b/i },
    ],
  },
  {
    id: 'login', title: 'Login and accounts', words: /\b(auth|authenti\w+|oauth|log ?in|sign ?(in|up)|passwords?)\b/i,
    picks: [
      { id: 'auth-implementation-patterns', from: 'wshobson/agents' },
    ],
    none: [{ when: 'the project has a login service already, whose own way leads', has: /"(@supabase\/[\w-]+|@clerk\/[\w-]+|firebase|next-auth|@auth\/[\w-]+|better-auth)"\s*:/i }],
  },
  {
    id: 'database', title: 'Databases', words: /\b(databases?|sql\w*|postgres\w*|mysql|schema|tables? design)\b/i,
    picks: [
      { id: 'postgresql-table-design', from: 'wshobson/agents' },
      { id: 'mysql-patterns', from: 'affaan-m/ECC', when: 'it is MySQL', sign: /\b(mysql|mariadb)\b/i, has: /"mysql2?"\s*:/i },
      { id: 'database-migration', from: 'wshobson/agents', when: 'real data is in it already', sign: /\b(migrat\w+|existing data|real data)\b/i },
      { id: 'sql-optimization-patterns', from: 'wshobson/agents', when: 'a query is slow', sign: /\b(slow quer\w+|quer(y|ies) (is|are) slow|index(es)?|optimi\w+)\b/i },
    ],
  },
  {
    id: 'api', title: 'Interfaces between programs', words: /\b(apis?|endpoints?|graphql)\b/i,
    picks: [
      { id: 'api-and-interface-design', from: 'addyosmani/agent-skills' },
      { id: 'mcp-builder', from: 'anthropics/skills', when: 'an AI model is to call it', sign: /\b(mcp|tools? for (an? )?(ai|agents?|claude|model))\b/i },
    ],
  },
  {
    id: 'payments', title: 'Payments', words: /\b(stripe|payments?|checkout|subscriptions?|billing)\b/i,
    picks: [
      { id: 'stripe-integration', from: 'wshobson/agents' },
    ],
    none: [{ when: 'another payment service is used, whose own pages lead', sign: /\b(upi|razorpay|paypal|paytm|phonepe|klarna|adyen|mollie)\b/i }],
  },
  {
    id: 'deploy', title: 'Putting it online', words: /\b(deploy\w*|hosting|publish (the |my )?(site|app|website)|cloudflare|vercel|ci|docker\w*)\b/i,
    picks: [
      { id: 'shipping-and-launch', from: 'addyosmani/agent-skills' },
      { id: 'wrangler', from: 'cloudflare/skills', when: 'it goes to Cloudflare', sign: /\b(cloudflare|wrangler)\b/i, has: /wrangler\.(toml|jsonc?)/i },
      { id: 'ci-cd-and-automation', from: 'addyosmani/agent-skills', when: 'checks are to run by themselves', sign: /\b(ci|cd|github actions|pipelines?|automat\w+ (checks?|tests?))\b/i },
    ],
  },
  {
    id: 'game', title: 'Games', words: /\b(games?|unity|godot|phaser)\b/i,
    picks: [
      { id: 'godot-gdscript-patterns', from: 'wshobson/agents', when: 'it is made with Godot', sign: /\bgodot\b/i, has: /project\.godot/i },
      { id: 'unity-ecs-patterns', from: 'wshobson/agents', when: 'it is made with Unity', sign: /\bunity\b/i, has: /ProjectSettings/i },
      { id: 'threejs-physics', from: 'CloudAI-X/threejs-skills', when: 'it is in 3D and runs in the browser', sign: /\b(3d|three\.?js)\b/i },
    ],
    none: [{ when: 'a small game in the browser needs no guide', always: true }],
  },
  {
    id: 'article', title: 'Articles and long texts', words: /\b(blogs?|articles?|essays?|how-to guides?|reports?)\b/i,
    picks: [
      { id: 'doc-coauthoring', from: 'anthropics/skills' },
      { id: 'copy-editing', from: 'coreyhaines31/marketingskills', when: 'the text is written already', sign: /\b(edit|improve|shorten|rewrite|proofread|check) (the |my |this )?(blog\w*|articles?|essay|report|text)\b/i },
      { id: 'content-strategy', from: 'coreyhaines31/marketingskills', when: 'it is about what to write at all', sign: /\b(content (plan|strategy|calendar)|topics|what (to|should (i|we)) write)\b/i },
    ],
  },
  {
    id: 'sales', title: 'Selling and advertising texts', words: /\b(copywriting|slogans?|taglines?|sales (page|text|copy)s?|ads?|marketing|landing page text)\b/i,
    picks: [
      { id: 'copywriting', from: 'coreyhaines31/marketingskills' },
      { id: 'ads', from: 'coreyhaines31/marketingskills', when: 'the adverts are paid for', sign: /\b(ads?|adverts?|ad campaigns?)\b/i },
      { id: 'pricing', from: 'coreyhaines31/marketingskills', when: 'it is about prices', sign: /\b(pricing|prices?)\b/i },
      { id: 'competitors', from: 'coreyhaines31/marketingskills', when: 'it compares with others', sign: /\b(versus|vs|alternatives?|competitors?)\b/i },
    ],
  },
  {
    id: 'email', title: 'E-mail', words: /\b(e-?mails?|newsletters?|cold outreach)\b/i,
    picks: [
      { id: 'emails', from: 'coreyhaines31/marketingskills' },
      { id: 'cold-email', from: 'coreyhaines31/marketingskills', when: 'it goes to people who do not know the sender', sign: /\bcold\b/i },
      { id: 'internal-comms', from: 'anthropics/skills', when: 'it goes to colleagues', sign: /\b(colleagues?|team|internal|staff|employees?)\b/i },
    ],
  },
  {
    id: 'social', title: 'Posts', words: /\b(linked ?in|tweets?|twitter|instagram|social media|threads? posts?|captions? for)\b/i,
    picks: [
      { id: 'social', from: 'coreyhaines31/marketingskills' },
      { id: 'linkedin-profile-optimizer', from: 'sergebulaev/linkedin-skills', when: 'it is a profile on LinkedIn', sign: /\blinked ?in profile\b|\bprofile\b.{0,20}\blinked ?in\b/i },
      { id: 'linkedin-post-writer', from: 'sergebulaev/linkedin-skills', when: 'it is a post for LinkedIn', sign: /\blinked ?in\b/i },
    ],
  },
  {
    id: 'seo', title: 'Being found', words: /\b(seo|search engines?|google rank\w*)\b/i,
    picks: [
      { id: 'seo-audit', from: 'coreyhaines31/marketingskills' },
      { id: 'ai-seo', from: 'coreyhaines31/marketingskills', when: 'AI models should name it', sign: /\b(chatgpt|ai (search|answers|overviews?)|llms?)\b/i },
    ],
  },
  {
    id: 'polish', title: 'Making a text sound human', words: /\b(humani[sz]\w*|proofread\w*|sounds? like ai|polish (the |my )?(text|essay|writing))\b/i,
    picks: [
      { id: 'humanizer', from: 'blader/humanizer' },
      { id: 'unslop', from: 'heydamir/unslop', when: 'it is a page or a design, and no text', sign: /\b(page|site|design|ui)\b/i },
    ],
  },
  {
    id: 'slides', title: 'Slides', words: /\b(slides?|slide ?decks?|pitch decks?|pptx?|power ?point|presentations?)\b/i,
    picks: [
      { id: 'pptx', from: 'anthropics/skills' },
      { id: 'slides', from: 'nextlevelbuilder/ui-ux-pro-max-skill', when: 'they are shown in the browser, with movement', sign: /\b(in the browser|web|html) (slides?|decks?|presentations?)\b|\b(slides?|decks?|presentations?)\b.{0,20}\b(in the browser|html|website)\b/i },
      { id: 'theme-factory', from: 'anthropics/skills', when: 'only colours and fonts are missing' },
    ],
  },
  {
    id: 'word', title: 'Word files', words: /\b(docx?|word (documents?|files?))\b/i,
    picks: [
      { id: 'docx', from: 'anthropics/skills' },
    ],
  },
  {
    id: 'pdf', title: 'PDF files', words: /\bpdfs?\b/i,
    picks: [
      { id: 'pdf', from: 'anthropics/skills' },
    ],
  },
  {
    id: 'sheet', title: 'Tables and Excel', words: /\b(excel|spreadsheets?|xlsx|csv|budget (sheet|table))\b/i,
    picks: [
      { id: 'xlsx', from: 'anthropics/skills' },
    ],
  },
  {
    id: 'diagram', title: 'Diagrams', words: /\b(diagrams?|flow ?charts?|mind ?maps?|mermaid|org charts?|floor ?plans?)\b/i,
    picks: [
      { id: 'diagram-design', from: 'cathrynlavery/diagram-design' },
      { id: 'documd-visuals', from: 'markdown-viewer/skills', when: 'it is a floor plan, a network or a cloud drawing', sign: /\b(floor ?plans?|networks?|cloud|aws|azure)\b/i },
    ],
  },
  {
    id: 'poster', title: 'Posters, logos and single pictures', words: /\b(posters?|flyers?|book covers?|logos?|banners?|branding|brand (design|identity|guide))\b/i,
    picks: [
      { id: 'canvas-design', from: 'anthropics/skills' },
      { id: 'brand', from: 'nextlevelbuilder/ui-ux-pro-max-skill', when: 'it is a logo or a whole brand', sign: /\b(logos?|brand\w*)\b/i },
      { id: 'banner-design', from: 'nextlevelbuilder/ui-ux-pro-max-skill', when: 'it is a banner in a fixed size', sign: /\bbanners?\b/i },
      { id: 'algorithmic-art', from: 'anthropics/skills', when: 'it is art that code computes', sign: /\b(generative|algorithmic|computed) art\b/i },
    ],
  },
  {
    id: 'research', title: 'Looking things up', words: /\b(research|compare|find out|sources?|look up|competitors?|market)\b/i,
    picks: [
      { id: 'research', from: 'mattpocock/skills' },
      { id: 'competitive-landscape', from: 'wshobson/agents', when: 'it is about a market or rivals', sign: /\b(market|rivals?|competit\w+)\b/i },
      { id: 'customer-research', from: 'coreyhaines31/marketingskills', when: 'it is about what customers say', sign: /\b(customers?|users?) (say|want|need|think|reviews?|feedback)\b/i },
    ],
  },
  {
    id: 'data', title: 'Making sense of numbers', words: /\b(data ?sets?|data analysis|statistics?|survey|analy[sz]\w+ (the |my |this |our )?(data|numbers|results|sales))\b/i,
    picks: [
      { id: 'data-storytelling', from: 'wshobson/agents' },
      { id: 'kpi-dashboard-design', from: 'wshobson/agents', when: 'it is a page to come back to', sign: /\b(dashboards?|overview page)\b/i },
    ],
  },
  {
    id: 'notes', title: 'Obsidian', words: /\b(obsidian|vault)\b/i,
    picks: [
      { id: 'obsidian-markdown', from: 'kepano/obsidian-skills' },
      { id: 'obsidian-bases', from: 'kepano/obsidian-skills', when: 'it is a table over many notes', sign: /\b(bases?|tables?)\b/i },
      { id: 'json-canvas', from: 'kepano/obsidian-skills', when: 'it is a board with arrows', sign: /\b(canvas|board)\b/i },
    ],
  },
  {
    id: 'jobs', title: 'Looking for work', words: /\b(job search|job applications?|resumes?|résumés?|cvs?|cover letters?)\b/i,
    picks: [
      { id: 'job-application-assistant', from: 'MadsLorentzen/ai-job-search' },
    ],
  },
  {
    id: 'anime-film', title: 'Moving anime', words: /\banime\b.*\b(videos?|films?|clips?|scenes?|animat\w+|edit)\b|\b(animate|move|moving)\b.*\banime\b|\banime$/i,
    picks: [
      { id: '2d-animation', from: 'sanskarprajapati/claude-2D-animation' },
      { id: 'anime-mv', from: 'siyuan-liu31/animeflow', when: 'clips of the user are cut to a song, or it is a fight with fast cuts', sign: /\b(songs?|amv|music video|fights?|battle)\b/i },
      { id: 'anime-cel', from: 'edenfunf/reelmimic', when: 'it is a cute cartoon that code draws alone', sign: /\b(chibi|cute|cartoon)\b/i },
    ],
  },
  {
    id: 'script', title: 'Words for a video', words: /\b(video scripts?|script for|voice ?over text|storyboards?)\b/i,
    picks: [
      { id: 'video', from: 'coreyhaines31/marketingskills' },
    ],
  },
  {
    id: 'film', title: 'Explainers, adverts and motion graphics', words: /\b(videos?|films?|clips?|explainer|trailer|promo|motion graphics)\b/i,
    picks: [
      { id: 'cinetic', from: 'Leonxlnx/cinetic' },
      { id: 'remotion-best-practices', from: 'remotion-dev/skills', when: 'the project is made with Remotion', has: /"remotion"\s*:/i },
      { id: 'motion-doctrine', from: 'heygen-com/hyperframes', when: 'the project is made with HyperFrames', has: /hyperframes/i },
    ],
  },
];
