/**
 * Decides whether one short sentence about the user may reach agents without a question. Only words about work, design and
 * software pass; every other word holds the sentence back, until the user says yes to it. A list of private words alone was
 * tried first: more than half of the private sentences it had never met got through. No model is asked, so nothing in a
 * sentence can talk its way through.
 */
export type Held = 'secret' | 'number' | 'name' | 'word' | 'subject' | 'form';
/** For the list of held facts, in the user's words. */
export const WHY_HELD: Record<Held, string> = {
  secret: 'It looks like a key, a password or a number of a card, a bank or an ID.',
  number: 'It has a number, a date or an address in it that may be private.',
  name: 'It may name a person, a place or a company.',
  word: 'It has a word that is not about work or software.',
  subject: 'It may be about health, family, money, belief, politics, a place or other people.',
  form: 'It is not a short statement about how you work.',
};

/** Tools and terms that agents need, and that say nothing private. In small letters; several words are joined by a space. */
const TOOLS = new Set(
  `ai api apis app apps android angular ansible apache arduino astro audacity aws azure bash blender bootstrap bun c canva capacitor cargo chatgpt chrome claude cli clickhouse cloudflare codex copilot css csv cuda cursor
  davinci deno discord django docker dom dotnet duckdb ebook edge electron elevenlabs eslint excel expo express fastapi fedora ffmpeg figma firebase firefox flask flutter fps gcc gemini git github gitlab godot golang google gpt gpu gradle
  grafana graphql groq haskell heroku html http https huggingface ide ides ios iphone ipad java javascript jest jira jpg json jupyter kafka kotlin kubernetes latex laravel linux llama llm llms lua macos makefile markdown matlab matplotlib mcp
  microsoft milo mongodb mp3 mp4 mysql neovim nestjs netlify nextjs nginx nlp node nodejs notion npm numpy nvidia nvim nuxt obsidian ocaml ollama openai opencode opengl openrouter pandas pdf pdfs perl photoshop php pixi playwright plotly png pnpm
  postgres postgresql postman powerpoint powershell prisma prettier prometheus pytest python pytorch qt rails react redis redux regex remotion repo repos repos rest rollup ruby rust sass scala scikit scss sdk seaborn seo shadcn slack solidity sql sqlite
  ssh stripe supabase svelte svg swift tailwind tauri tensorflow terminal terraform threejs trello tsx typescript ubuntu ui unity unreal url urls usb ux vercel vim visual vite vitest vscode vue wasm webgl webgpu webp webpack windows wordpress
  xcode xml yaml yarn youtube zig zsh changelog codebase config configs css3 html5 backend frontend fullstack dropdown tooltip hotkey hotkeys localhost middleware monorepo offline online plugin plugins readme refactor refactors screenshot screenshots
  sidebar timezone timezones unicode wireframe wireframes workflow workflows linter login logout username metadata async shader shaders bugfix bugfixes commits dataset datasets debug debugging emoji emojis flashcards popup popups preview todo todos webhook webhooks`.split(/\s+/),
);

/** What is private whatever it says. Beginnings of words, apart from those that stand with a $ at the end. */
const SUBJECTS = [
  // health and body
  'health healthy ill illness sick disease disorder diagnos doctor dentist hospital clinic medic medicine pill prescri therap psychiat psycholog depress anxi panic autis adhd dyslex cancer tumour tumor diabet asthma allerg pregnan abortion miscarri surger surgeon operation$ injur wound disab blind$ deaf wheelchair weigh$ weight overweight obes diet dieting insulin blood vaccin virus$ infect pain painful migraine headache insomnia sleep addict alcohol drunk drink drinks drinking smok cigarette drug$ drugs cannabis rehab suicid symptom period$ hormone fever medication genetic mental$ stress stressed burnout',
  // family, love and other people
  'famil mother father mum$ mom$ mama dad$ daddy papa$ parent brother sister sibling son$ sons$ daughter child children kid$ kids$ baby babies wife husband spouse partner$ partners$ girlfriend boyfriend fianc marri wedding engag$ engaged divorc separated$ widow orphan adopt uncle aunt cousin nephew niece grand grandma grandpa relative$ relatives$ friend flatmate roommate housemate neighbour neighbor colleague coworker boss$ manager$ teacher professor$ classmate landlord tenant lover dating$ dates$ date$ romantic crush$ sex sexual gay$ lesbian bisexual queer transgender gender ex$ he$ she$ his$ her$ him$ hers$ they$ them$ their$ theirs$ someone somebody people$ person$ man$ woman$ men$ women$ boy$ girl$ guy$ lady$ sir$ madam',
  // money, work and law
  'money salary salaries wage income earn rent$ rents$ rental mortgage loan$ loans$ debt credit$ bank banking account$ accounts$ invest stock$ stocks$ share$ shares$ pension tax taxes savings$ broke$ bankrupt poor$ rich$ afford price$ rupee dollar euro$ euros$ pound$ pounds$ lakh crore paid$ pays$ payment insur fee$ fees$ scholarship budget cash$ wallet owes owing jobless unemploy fired$ hired$ resign interview$ interviews$ employer$ police arrest court$ lawyer lawsuit sued$ prison jail crime criminal convict visa$ passport immigra refugee citizen nationalit',
  // belief and politics
  'relig god$ gods$ pray$ prays$ prayer church temple mosque synagogue hindu muslim islam christian sikh buddh jain jew jewish atheis catholic protestant bible caste$ castes$ astrolog horoscope politic politics vote$ votes$ voted$ voter voting election party$ parties$ government$ liberal$ conservative$ socialist communist protest$ protests$ protested activis union$ feminis',
  // places and days of a life
  'live$ lives$ lived$ living$ born$ birth birthday age$ aged$ old$ years$ home$ house$ flat$ apartment hostel dorm address$ addresses$ street road$ village town city$ cities$ district neighbourhood neighborhood country$ hometown school$ schools$ college universit campus$ office$ gym$ airport station$ travel trip$ trips$ holiday vacation flight$ flights$ hotel train$ trains$ bus$ location$ near$ nearby moved$ moving$ commut abroad north$ south$ east$ west$ phone$ mobile$ whatsapp email$ emails$ mail$ letter$ letters$ diary secret secrets private$ privately confess ashamed embarrass funeral died$ dead$ death dying$ grief cried$ crying$ lonely alone$ afraid scared fear$ fears$ hate$ hates$ angry fight$ fights$ cheat affair$ race$ racial ethnic exam$ exams$ grade$ grades$ marks$ failed$ failing$',
]
  .join(' ')
  .split(/\s+/)
  .map((w) => (w.endsWith('$') ? { word: w.slice(0, -1), whole: true } : { word: w, whole: false }));
const WHOLE = new Set(SUBJECTS.filter((s) => s.whole).map((s) => s.word));
const STARTS = SUBJECTS.filter((s) => !s.whole).map((s) => s.word);
/** Harmless words that begin like a private one. */
const FINE = new Set('sleek sleeve sleeves parentheses parenthesis stressless friendly childish grandiose streets dietary janitor medium media relative relatives'.split(' '));
const privateWord = (w: string) => WHOLE.has(w) || (!FINE.has(w) && STARTS.some((s) => w.startsWith(s)));

/** The words that may pass: how somebody works, what a page looks like, how an answer should read. None names a person, a place or a life. */
const WORK = new Set(
  `a an the this that these those it its itself and or but nor so if then than as at by for from in into of off on onto out over to up with without within while when where which what how why whether because until before after during between across through under above below behind beside
  against about around along per via not no never always often usually sometimes mostly mainly only also even still just too very more most less least much many few fewer enough every each all any some both either neither other another same different such own new newer newest older oldest
  first second third last next previous final early late later latest soon now again once twice instead rather together apart is are be been being was were has have had do does done can could should would may might must will
  one two three four five six seven eight nine ten half single double several pair
  able accept accepts add added adding adds agree aim aims allow allowed answer answered answering answers apply approach approaches approval approve approved ask asked asking asks assume avoid avoided avoiding avoids back backup backups based basic basics batch become begin begins best better big bigger
  blank block blocks bold border borders both bottom branch branches brief break breaks broken browse browser browsers bug bugs build building builds built bullet button buttons by call called calls card cards careful case cases cause center centre change changed changes changing chart charts chat chats cheap check checked checking checks choice choices
  choose chooses clean cleaner clear clearer clearly click clicks clickable close closed code codes coding colour coloured colours color colors column columns combine command commands comment comments commit common compact compare compared comparing comparison comparisons complete complex component components concrete concise confirm confirmed
  consistent contrast control controls copy copies corner corners correct correctly cost costs create created creating creates current cursor cut cuts daily dark darker data database databases debug decide decided decision decisions deep default defaults delete deleted deploy deploys design designed designing designs desktop detail detailed details
  develop developing device devices diagram diagrams diff difference differences direct directly directory dislike dislikes document documentation documented documents dot dots down download downloads draft drafts drag draw drawing drawings draws dry easier easily easy edge edges edit edited editing editor edits effect effects efficient empty end ends error errors exact exactly
  example examples exercise exercises existing expect expects explain explained explaining explains explanation explanations explicit export exports extra fail fails failing fast faster feature features feedback field fields file files fill fine finger fingers finish finished finishes fix fixed fixes fixing flat flexible flow focus folder folders follow font fonts footer footers form format formats forms
  frame frames framework frameworks free full function functional functions game games general give given good goal goals gradient gradients graph graphics graphs grid grids group grouped guess guessing guide guides handle hard header headers heading headings heavy high higher honest honestly hover icon icons idea ideas image images import imports improve improved improving
  include included information inline input inputs install installed installing interactive interface interfaces interrupt issue issues item items keep keeping keeps key keyboard keyboards kept know knows knowing label labels language languages laptop large larger layout layouts learn learning learns leave leaves left length lesson lessons level levels library libraries light lightweight like likes limit limited limits
  line lines link links list listed lists little load loading loads local logic logs long longer look looking looks loop low lower main make makes making manual manually map match matches matching mean means menu menus merge merged merges message messages method methods minimal minor mistake mistakes mode model models modern modular module modules monitor motion mouse move movement moves moving multiple name named names naming
  narrow natural necessary need needed needs neat neutral nested nothing note notes notice number numbered numbers object objects open opened opening opens option optional options order ordered original outline outlines output outputs overview package packages page pages palette panel panels paper paragraph paragraphs part parts paste patch pattern patterns pause performance photo photos picture pictures pill pixel pixels plain plan planned planning plans play player
  point points polish polished position possible practical practice prefer preferred prefers presentation presentations press preview previews print problem problems process produce product production program programming programs project projects prompt prompts proof proper properly prototype prototypes prove question questions quick quicker quickly quiz quizzes random range read readable reading reads ready real reason reasons recent
  record recorded recording recordings reduce reduced refactoring reference references release released releases reliable remember remove removed removes render rendered rendering renders repeat repeated replace replaced request requested requests require required research respect respects responsive result results reusable reuse review reviewed reviews rewrite right role roles rollback root round rounded row rows rule rules run running runs safe safer sample samples save saved scene scenes scope
  screen screens script scripts scroll scrolling search section sections see seen select send sends separate separately separated sequence server servers set sets setting settings setup shadow shadows shape shapes sharp sharper ship shipped shipping ships short shorter shortcut shortcuts show shown showing shows side sidebars simple simpler simplest simply size sizes sketch sketches skill skills slide slides slow slower slowly small smaller smallest smooth smoother software solution solutions solve solved solving
  sort sorted sound sounds source sources space spaces spacing specific speed split spreadsheet spreadsheets stable standard start started starting starts state states static status stay stays step steps stop stopped stops storage store stored strict string strings structure structured studies study style styled styles subtle suggest suggested suggestion suggestions suggests summaries summary support supported surprise surprises switch symbol symbols syntax system systems
  tab table tables tablet tabs task tasks teach technical template templates temporary test tested testing tests text texts theme themes thin thing things tidy time times title titles together tone tool tools top topic topics touch track transition transitions translate translated tree true try trying tutorial tutorials type typed types typing typography unfinished unit unnecessary unused update updated updates upload uploads upright usable use used useful user users uses using usual utility
  valid validate validation value values variable variables variant variants version versions video videos view views visible visual visuals wait waits want wanted wants warn warned warning warnings way ways web website websites wide wider widget widgets width window windows word wording words work working works write writes writing written wrong
  agent agents algorithm algorithms animate animated animation animations architecture array arrays assistant assistants audio automatic automatically automation background backgrounds branching bundle bundles cache cached caching client clients compile compiled compiler compilers container containers cross dependencies dependency dialog dialogs dropdowns duplicate duplicates encoding endpoint endpoints environment environments execution filter filters
  hardware history index integration integrations iteration iterations license licenses log mobile mock mocks mockup mockups network node nodes notification notifications offline parallel parser parsers platform platforms pipeline pipelines query queries queue queues recursion regression renderer runtime runtimes schema schemas security session sessions shell snapshot snapshots stack subtitle subtitles terminals texture textures thread threads toggle toggles
  tooling tooltips trace traces usability variation variations verify verified voice voices volume wrapper small-scale step-by-step hand-drawn go goes ones everywhere something anything sorting dense perfect
  using preferring reviewing following layer layers class classes naming response responses sentence sentences concept concepts unless alternatives instruction instructions commenting formatting styling implementation actual`.split(/\s+/),
);

const MONTH = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i;
/** A fact says how the user works. Every one begins like this. */
export const ABOUT_BEGINS = ['Wants', 'Prefers', 'Likes', 'Dislikes', 'Uses', 'Avoids', 'Needs', 'Asks', 'Writes', 'Builds', 'Learns', 'Knows', 'Works', 'Tests', 'Reads', 'Keeps', 'Starts', 'Plans', 'Designs', 'Codes', 'Makes', 'Studies', 'Checks', 'Reviews', 'Chooses', 'Expects', 'Values'];
const BEGINS = new RegExp(`^(?:${ABOUT_BEGINS.join('|')}) `);

const real = (n: string) => Number(n) <= 100;
/** null: it may go to agents. `secrets` says whether Milo's rules for keys found one. */
export function held(text: string, secrets: (text: string) => boolean): Held | null {
  const said = text.normalize('NFKC');
  if (secrets(said) || /\b(?:password|passcode|passphrase|pin|otp|cvv|token|credential|api key|aadhaar|upi|iban|ssn)s?\b/i.test(said)) return 'secret';
  // Invisible and foreign letters can hide a word from every rule below.
  if (/[^\x20-\x7e\u2018\u2019\u201c\u201d\u2013\u2026]/.test(said)) return 'word';
  if (said.length > 160 || said.length < 12 || !BEGINS.test(said) || /[?<>{}[\]|\\`=*_~^]/.test(said) || /[.!;:]\s+\S/.test(said)) return 'form';
  if (/@|https?:|www\.|\/\/|[$€£₹%&]/i.test(said)) return 'number';
  for (const n of said.match(/\d[\d.,:/ -]*/g) || []) if (!/^\d{1,3}[., ]*$/.test(n) || !real(n.replace(/[., ]+$/, ''))) return 'number';
  if (MONTH.test(said)) return 'number';
  // Ordinary words with a heavy meaning when they stand together.
  if (/\b(?:end it|it all|stop using|too late|breaks? down|the safe|answers? to the test|keeps making|not want to|right to)\b/i.test(said)) return 'subject';
  // Numbers in words can spell a phone number or a code.
  if (/\b(?:(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|double)[\s,-]+){2}/i.test(`${said} `)) return 'number';
  // These say nothing private as a whole, though one of their words alone might.
  const open = said.replace(/\b(?:paid (?=(?:ones|tools|apps|services|plugins|models)\b)|[23]D\b|4k\b|(?<=\bplain )English\b|phone (?=screens?\b)|(?<=\bdocker )compose\b|(?<=\bpackage )management\b|(?<=\b(?:designing|testing|building|writing|drawing) )everything\b|flat (?=(?:colou?rs|designs?|icons|style)\b))/gi, '');
  let first = true;
  for (const raw of open.replace(/[\u2018\u2019]/g, "'").match(/[A-Za-z][A-Za-z0-9+#.']*/g) || []) {
    const word = raw.replace(/'s$/, '').replace(/[.']+$/, '').replace(/n't$|'(?:re|ll|ve|d)$/i, '');
    const small = word.toLowerCase().replace(/[+#]+$/, '');
    const tool = TOOLS.has(small) || TOOLS.has(small.replace(/\.js$/, '')) || TOOLS.has(small.replace(/\./g, ''));
    if (!tool) {
      if (privateWord(small)) return 'subject';
      // A capital inside the sentence: a name, also one that is an ordinary word in small letters.
      if (!first && /[A-Z]/.test(word) && word !== 'I') return 'name';
      if (!WORK.has(small)) return 'word';
    }
    first = false;
  }
  return null;
}
