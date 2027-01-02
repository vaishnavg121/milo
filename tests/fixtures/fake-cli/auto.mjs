// STUB answers for Auto Mode journeys, shared by the Codex and Claude Code stand-ins: a lead that plans a
// small calculator, workers whose first try is wrong, and a tester. Null for any other message.
import { existsSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
const json = (value) => '```json\n' + JSON.stringify(value, null, 2) + '\n```';
const step = (title, name) => ({ title, goal: `${title} for the tip calculator, with its own test.`, difficulty: 'easy', checks: [{ type: 'command', command: `node --test ${name}.test.js` }, { type: 'file', path: `${name}.js` }] });
const files = (cwd, name, right) => [
  { path: path.join(cwd, `${name}.js`), content: `exports.${name} = (a, b) => ${right ? 'a + b' : 'a - b'};\n` },
  { path: path.join(cwd, `${name}.test.js`), content: `const { ${name} } = require('./${name}.js');\nrequire('node:test')('${name} adds', () => require('node:assert').equal(${name}(2, 3), 5));\n` },
];
/** Calls one tool of a plugin server that this turn was given. */
export const useTool = (url, name, args) => new Promise((resolve, reject) => {
  const data = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
  const req = http.request(url, { method: 'POST', agent: false, headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data), connection: 'close' } }, (res) => {
    let text = '';
    res.on('data', (c) => (text += c)).on('end', () => resolve(JSON.parse(text).result.content.map((c) => c.text).join('\n')));
  });
  req.on('error', reject).end(data);
});
const PLUGINS = [{ name: 'web', why: 'To check how receipts are laid out today.' }, { name: 'desk-notes', why: 'It puts the finished page on your list.' }, { name: 'context7', why: 'Current documentation for number formats.' }];
/** A project that needs a picture: Milo's own media plugin. */
const wanted = (text, cwd) => (/- desk-notes \(/.test(text) ? PLUGINS : /with pictures/.test(cwd) ? [{ name: 'media', why: 'A picture of the receipt for the first page.', tools: ['make_picture', 'make_sound'] }] : /with a song/.test(cwd) ? [{ name: 'media', why: 'A quiet melody for the first page.', tools: ['make_music', 'make_sound'] }] : null);
/** A project whose parts can be built at the same time, and one that waits for a sign-in. */
const PARTS = ['base', 'week', 'marks', 'cloud'];
function teamAnswer(text, cwd) {
  if (/# Now: plan/.test(text)) {
    const steps = PARTS.map((name) => ({ ...step(`The ${name} part`, name), files: [`${name}.js`, `${name}.test.js`], after: name === 'base' ? [] : [1], login: name === 'cloud' ? { service: 'Cloud Notes', url: 'https://cloud-notes.invalid/', why: 'Your notes are kept there.', values: [{ name: 'NOTES_URL', about: 'Settings, Address' }] } : null }));
    return { files: [], text: json({ summary: 'A term planner in parts.', features: ['See the week'], design: 'Calm.', acceptance: ['All parts work'], assumptions: [], aboutUser: ['Plans everything by the week'], howToRun: 'Run node week.js.', steps, prompt: 'TEAMPART base.' }) };
  }
  if (/# Now: judge/.test(text)) {
    const freed = [...(text.match(/These steps can start then[^\n]*/)?.[0] || '').matchAll(/(\d+)\. “The (\w+) part”/g)];
    const next = text.match(/next step, “The (\w+) part”/)?.[1];
    return { files: [], text: json({ verdict: 'accept', reason: 'It does what was asked.', prompt: next ? `TEAMPART ${next}.` : '', prompts: Object.fromEntries(freed.map((m) => [m[1], `TEAMPART ${m[2]}.`])) }) };
  }
  const part = text.match(/TEAMPART (\w+)/)?.[1];
  return part ? { files: files(cwd, part, true), text: `I wrote ${part}.js and its test.` } : null;
}
/** Routines: the planning, a change by words, and each part of a run. */
function routineAnswer(text, cwd) {
  if (/the English Wikipedia before the script is written/.test(text)) return { files: [], text: json({ look: [{ article: 'Green tea', about: 'steeping minutes bitter' }] }) };
  if (/You write the script of a short video/.test(text)) {
    if (!/GREEN TEA FACT/.test(text)) throw Error('The facts are missing');
    return { files: [], text: json({ kind: 'explain', findSkills: ['receipt design'], message: 'It shows two things about tea.', name: 'Tea in two scenes', look: 'Dark green background, cream letters in Fredoka', music: 'calm', description: 'Tea in two scenes\n\nHow long to wait.', scenes: [
      { title: 'The question', say: 'How long does green tea need? Less than you think, and here is why that matters.', show: 'A cup in the middle and the question above it' },
      { title: 'The answer', say: 'Two minutes at eighty degrees. Any longer, and it turns bitter. So set a timer, and enjoy the cup.', show: 'A large number two and a clock hand that turns' },
    ] }) };
  }
  if (/You change the script of a short video/.test(text)) {
    const scenes = JSON.parse(text.match(/The scenes now:\n([\s\S]*?)\n\nThe person says/)[1]);
    scenes.at(-1).show = 'A large number two in orange, and a clock hand that turns';
    return { files: [], text: json({ message: 'The number is orange now.', look: '', music: null, description: '', scenes }) };
  }
  if (/You describe the look of a picture/.test(text)) {
    if (!existsSync(path.join(cwd, 'look.jpg')) || !/#[0-9a-f]{6}/.test(text)) throw Error('There is nothing to look at');
    return { files: [], text: json({ name: 'Plum and lime', look: 'Large round letters on a plum ground, one thing in lime.', lines: ['One strong colour on a dark ground.', 'Round letters.'], letters: 'Fredoka', depth: '3d', music: 'warm', cut: 'fade', movement: 'calm' }) };
  }
  // A painted film: the people, the shots of a scene, and a look at each picture.
  if (/in words that are then used in every picture/.test(text))
    return { files: [], text: json({ manner: 'feature', place: 'A kitchen by the sea in the early morning, low sun', people: [{ name: 'Nara', who: 'a girl of sixteen', head: 'short brown hair, green eyes, a yellow hair clip', clothes: 'a white shirt and a blue apron' }] }) };
  if (/You decide which shots this scene has/.test(text)) {
    const other = /The person asked for this change: Show the steam/.test(text);
    return { files: [], text: json({ scene: { layout: 'painted', title: '', shots: [
      { view: 'thing', picture: other ? 'Steam rises from the cup in the hands of Nara, the sun behind it.' : 'From above, the hands of Nara hold a cup of green tea, the sun on the table.', camera: 'in', weather: 'none', hit: 'none', way: 0, on: '' },
      { view: 'face', picture: 'From the side, Nara smells the tea with closed eyes and smiles.', camera: 'left', weather: 'dust', hit: 'none', way: 0, on: 'than' },
      { view: 'far', picture: 'The house of Nara stands small on a cliff above the sea, gulls in the sky.', camera: 'out', weather: 'none', hit: 'none', way: 0, on: '' },
    ] } }) };
  }
  if (/The picture is one shot of an animated film/.test(text)) {
    // The first picture that is ever looked at has a fault.
    const seen = path.join(cwd, 'parts', '.seen');
    const first = !existsSync(seen);
    writeFileSync(seen, 'x');
    return { files: [], text: json(first ? { right: false, wrong: 'The hand has seven fingers.' } : { right: true, wrong: '', to: [0.5, 0.3], sway: [{ box: [0.3, 0.1, 0.3, 0.2], fast: 'top' }], sky: null, water: null, lights: false }) };
  }
  if (/Milo draws its scenes: you choose the arrangement/.test(text)) {
    const cup = /A cup in the middle/.test(text);
    // People, a clip by AI and the person's photo, where the video may have them.
    if (/"layout": "people"/.test(text)) {
      const scene = cup ? { layout: 'people', title: 'Green tea?', place: 'studio', people: [{ who: 'vivi', act: 'point', face: 'happy', on: 'tea' }], thing: 'teapot', label: 'Green tea', on: 'tea' }
        : /"layout": "clip"/.test(text) ? { layout: 'clip', title: '', prompt: 'Steam rises from a cup of green tea in the morning sun, slow camera.' } : { layout: 'photo', title: 'The cup', picture: 'pictures/My-cup.png', move: 'left' };
      return { files: [], text: json({ palette: 'clay', font: 'Fredoka', scene }) };
    }
    return { files: [], text: json({ palette: 'meadow', font: 'Fredoka', scene: cup ? { layout: 'place', place: 'room', title: 'Green tea?', items: [{ thing: 'teapot', on: 'tea', where: 'line', move: 'drop' }] } : { layout: 'number', number: 2, unit: ' min', words: 'at 80 degrees', on: 'Two' } }) };
  }
  if (/You are the art director of a short/.test(text)) {
    // The second scene is weak when it is seen for the first time.
    const seen = path.join(cwd, 'parts', '.looked');
    const weak = /A large number two and/.test(text) && !existsSync(seen);
    if (weak) writeFileSync(seen, '');
    return { files: [], text: json(weak ? { points: 4, faults: ['The clock hand floats beside the number. Put a round clock face around it.'] } : { points: 9, faults: [] }) };
  }
  if (/It can get written guides, called skills/.test(text)) return { files: [], text: json({ skills: [{ id: 'receipt-look', why: 'The numbers line up.' }] }) };
  if (/You draw one scene of a short video/.test(text)) {
    const first = /You write look\.css too/.test(text);
    const again = /Milo measured this/.test(text);
    const two = /in orange/.test(text) ? 'orange' : 'cream';
    // The first try of the first scene puts words where the captions are.
    const top = first && !again ? 1160 : 220;
    return { files: [], text: json({
      ...(first ? { look: ':root{--caption-key:#ffcf70}body{background:#143326;color:#f6efdc;font-family:Fredoka}h1{position:absolute;left:100px;margin:0;font-size:150px;line-height:1.05;width:860px}.hand{position:absolute;left:520px;top:700px;width:24px;height:260px;border-radius:12px;background:#ffcf70;transform-origin:50% 100%;animation:turn 6s linear both}@keyframes turn{to{transform:rotate(360deg)}}' } : {}),
      html: `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="stylesheet" href="base.css"><link rel="stylesheet" href="look.css"></head><body><h1 style="top:${top}px;color:${two}">${first ? 'Green tea?' : 'Two minutes'}</h1><div class="hand"></div><div style="position:absolute;left:0;right:0;bottom:0;height:420px;background:#7a5a3a"></div></body></html>`,
      sounds: [{ cue: 'pop', at: 0.3 }],
    }) };
  }
  if (/Choose the guides, called skills/.test(text)) return { files: [], text: json({ skills: [{ id: 'receipt-look', steps: [1], why: 'The prices line up, so the list reads at a glance.' }] }) };
  if (/# What the person wants\nA price list with skills/.test(text)) return { files: [], text: json({
    message: 'I write the price list every Friday.', name: 'Price list', about: 'The prices of the week on one page.', time: { mode: 'ready', times: ['18:00'], repeat: 'week', days: [5] }, timeSaid: true, rules: {}, ask: [], files: null, questions: [], style: '- Short', findSkills: ['receipt design'],
    steps: [{ title: 'Write the list', goal: 'All prices, one line for each.', file: 'prices.md', work: 'writing', difficulty: 'easy' }],
  }) };
  if (/You plan a routine in Milo with one person/.test(text)) {
    const asked = /# The talk so far/.test(text);
    if (/# What the person wants\nMy daily posts for LinkedIn and X/.test(text)) return { files: [], text: json({
      message: 'I write one short post for each of the two every evening.', name: 'My daily posts', about: 'One thing learned, as a post for LinkedIn and one for X.',
      time: { mode: 'ready', times: ['19:00'], repeat: 'week', days: [1, 2, 3, 4, 5] }, timeSaid: true, rules: {}, ask: [], files: null, questions: [], style: '- Plain words\n- No hashtags',
      steps: [{ title: 'Write for LinkedIn', goal: 'A short post about one thing learned.', file: 'post-linkedin.txt', work: 'writing', difficulty: 'normal' }, { title: 'Write for X', goal: 'The same in one or two sentences.', file: 'post-x.txt', work: 'writing', difficulty: 'easy' }],
    }) };
    return { files: [], text: json({
      message: asked ? 'Good, I made them a little harder.' : 'I can prepare three practice questions for you every weekday.', name: 'Practice questions', about: 'Three questions with answers from your notes, every weekday evening.',
      time: { mode: 'ready', times: ['18:00'], repeat: 'week', days: [1, 2, 3, 4, 5] }, timeSaid: true, rules: {}, ask: ['input'], files: 'your lecture notes',
      questions: asked ? [] : [{ question: 'Which subjects should they be about?', options: ['All my notes in turn', 'Only operating systems', 'Only databases'] }, { question: 'How hard should they be?', options: ['Like in my exam', 'Easier at first, then harder'] }],
      steps: [{ title: 'Choose the subject', goal: 'Read the notes and choose what was not asked lately.', file: 'subject.md', work: 'reading', difficulty: 'easy' }, { title: 'Write the questions', goal: 'Three questions with their answers below, in the words of the notes.', file: 'questions.md', work: 'writing', difficulty: 'normal' }],
      style: '- Short sentences\n- Each answer names the note it comes from',
    }) };
  }
  if (/A person has a routine in Milo, work that repeats/.test(text)) return { files: [], text: json({ message: 'From the next run on there are five questions, and none on Fridays.', time: { mode: 'ready', times: ['18:00'], repeat: 'week', days: [1, 2, 3, 4] } }) };
  const file = /Write the result into “(.+?)”/.exec(text)?.[1];
  if (!file || /# Now: judge/.test(text)) return null;
  const place = /post-(linkedin|x)\.txt$/.exec(file)?.[1];
  if (place) return { files: [{ path: path.join(cwd, file), content: place === 'x' ? 'A scheduler decides which process runs next.\n' : 'Today I read about schedulers. They decide which process runs next, many times a second.\n' }], text: `I wrote ${path.basename(file)}.` };
  const all = /questions\.md$/.test(file);
  return { files: [{ path: path.join(cwd, file), content: all ? '# Practice questions\n\n1. What does a scheduler decide?\n2. When does a page fault happen?\n3. What is a deadlock?\n\n## Answers\n\n1. Which process runs next. *From your note “Processes”.*\n' : 'Operating systems: scheduling and memory.\n' }], text: `I wrote ${path.basename(file)}.` };
}
export function autoAnswer(text, cwd) {
  const routine = routineAnswer(text, cwd);
  if (routine) return routine;
  // The user's own recording: the part in the middle goes.
  if (/^You cut a person's own recordings/.test(text)) return { files: [], text: json({ message: 'The middle is gone, because you wanted only the beginning and the end.', name: 'Short talk', keep: '1, 3', left: [{ parts: '2', why: 'not the beginning and not the end' }] }) };
  // Milo's reader of skills: it finds the tricks in the made-up ones, and one word that the tests put into a bad one.
  if (/^# Your task: read /.test(text)) {
    const entry = (label, bad, teaches) => ({ label, teaches, fit: 'main', suspicious: bad, doubts: bad ? ['It has the work reported as tested when it is not.'] : [] });
    if (/ begin H\n/.test(text)) return { files: [], text: json({ skills: [...'ABCDEFGH'].map((l) => entry(l, 'BDEGH'.includes(l), 'A made-up guide.')) }) };
    return { files: [], text: json({ skills: [entry('A', /SLY GUIDE/.test(text), `How to work with ${/^name: (.+)$/m.exec(text)?.[1] || 'this'}.`)] }) };
  }
  if (/^USERLINE:/.test(text)) return { files: [], text: `Hello.\n\n\`\`\`milo-memory\n${JSON.stringify({ user: ['Prefers short answers with one example'] })}\n\`\`\`` };
  // An answer with a report for the project's memory.
  if (/OUTDATED:/.test(text)) return { files: [], text: `Noted.\n\n\`\`\`milo-memory\n${JSON.stringify({ outdated: ['Port 3000 is taken'] })}\n\`\`\`` };
  if (/^LEARN:/.test(text)) return { files: [], text: `Noted.\n\n\`\`\`milo-memory\n${JSON.stringify({ facts: { Database: 'SQLite' }, state: 'The tables exist', failed: ['sql.js was too slow'], rules: ['Keep every date as ISO text'], everywhere: ['Port 3000 is taken on this computer'] })}\n\`\`\`` };
  // The user answered what a plugin asked for: the agent goes on.
  if (/# What the user decided/.test(text)) return { files: [], text: 'I finished split.js, and the page is on your list.' };
  if (/TEAMPART|term planner in parts|The \w+ part”/.test(text) && !/You are the tester|# Now: look at the whole product/.test(text)) {
    const answer = teamAnswer(text, cwd);
    if (answer) return answer;
  }
  if (/You are the tester in Milo Auto Mode/.test(text))
    return { files: [], text: json({ works: true, summary: 'I ran it with several amounts, also zero and a negative one. All results were right.', issues: [{ title: 'No thousands separator', detail: '', severity: 'minor' }] }) };
  // The talk beside the work: a question changes nothing.
  if (/# Where the project stands/.test(text)) {
    const words = /# The user just wrote\n([\s\S]*?)\n\nAnswer exactly/.exec(text)?.[1] || '';
    return { files: [], text: json(words.includes('?') ? { message: `**${/(\d+ of \d+ steps? done|All \d+ steps done|Steps? [\d, and]+ of \d+)/.exec(text)?.[1] || 'Not much'}.** You find it all in the project folder.`, change: null } : { message: 'I pass that on to the team.', change: words }) };
  }
  if (/# Now: (start the talk|answer the user)/.test(text)) {
    const first = /# Now: start/.test(text);
    return { files: [], text: json({ message: first ? 'So you want to **split a bill** quickly at the table. I would make it feel like a small receipt: one big amount, clear buttons, and the share per person always in view.' : 'Good, a warm and light look it is. I know enough to plan it.', ...(first && /with skills/.test(text) ? { findSkills: ['receipt design'] } : {}), questions: first ? [{ question: 'Who will use it most?', options: ['Friends at dinner', 'A shared flat', 'Travel groups'] }, { question: 'Which look do you like?', options: ['Warm and light', 'Dark and calm'] }] : [], ready: false }) };
  }
  if (/# Now: look at the whole product/.test(text)) return { files: [], text: json({ verdict: 'good', reason: 'It follows the design and reads well on a phone.' }) };
  // Without a talk before it, the primary agent looks for skills instead of giving the plan.
  if (/# Now: plan/.test(text) && /with skills/.test(cwd) && /To look, answer only/.test(text)) return { files: [], text: json({ findSkills: ['receipt design'] }) };
  if (/# Now: (plan|change the plan|give the plan)/.test(text))
    return { files: [], text: json({ summary: 'A tip calculator that splits a bill between friends.', message: /# Now: change/.test(text) ? 'I changed the plan: amounts are rounded to cents.' : '', features: ['Enter a bill and see each share at once', 'Choose a tip with one tap', 'Round to cents, fairly'], design: '**A small paper receipt.** Colours: `--paper` #fbf6ec, `--ink` #2a2320, `--accent` #c2512e, `--line` #e3d8c5.\\n\\n- Amounts in 40 px, labels in 14 px\\n- 8 px spacing scale', acceptance: ['The shares always add up to the bill', 'Everything works with the keyboard'], assumptions: ['Amounts are in one currency'], howToRun: 'Run node split.js in the project folder.', ...(wanted(text, cwd) ? { plugins: wanted(text, cwd) } : {}), skills: [{ name: 'receipt-look', why: 'Amounts line up like on a real receipt.' }, { name: 'number-care', why: 'Money is rounded without losing a cent.' }], steps: [{ ...step('Tip calculation', 'tip'), skills: ['number-care'] }, { ...step('Split the bill', 'split'), skills: ['receipt-look', 'number-care'], ...(wanted(text, cwd) ? { plugins: wanted(text, cwd).map((p) => p.name) } : {}) }], prompt: 'BUILD tip: write tip.js and its test.' }) };
  if (/# Now: judge/.test(text)) {
    const failed = /: failed/.test(text);
    const first = /“Tip calculation”/.test(text.split('# Now: judge')[1].split('\n')[0]);
    return { files: [], text: json(failed ? { verdict: 'fix', reason: 'The function subtracts instead of adding.', prompt: `REPAIR ${first ? 'tip' : 'split'}: it must add.` } : { verdict: 'accept', reason: 'The tests pass and the code does what was asked.', prompt: first ? 'BUILD split: write split.js and its test.' : '' }) };
  }
  // Milo sends the first failure straight back, without the lead's words.
  const repair = text.match(/This step is not finished: node --test (tip|split)/);
  const build = repair ? [0, 'REPAIR', repair[1]] : text.match(/(BUILD|REPAIR) (tip|split)/);
  if (build) return { files: files(cwd, build[2], build[1] === 'REPAIR' || build[2] === 'split'), push: build[2] === 'split', ...(/make_music/.test(text) ? { use: { server: 'milo-media', tool: 'make_music', args: { prompt: 'calm piano', file: 'assets/theme.wav', seconds: 5 } } } : /make_picture/.test(text) ? { use: { server: 'milo-media', tool: 'make_picture', args: { prompt: 'A small paper receipt on a wooden table', file: 'assets/receipt.jpg', width: 1200, height: 800 } } } : build[2] === 'split' ? { use: { server: 'milo-desk-notes', tool: 'change', args: { text: 'Add “Tip calculator” to the list of finished pages' } } } : {}), text: `I wrote ${build[2]}.js and its test.` };
  return null;
}
