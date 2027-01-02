// One template for all diary notes, used by Milo and by the big import.
// The model only fills in JSON. This file makes the look, so every model gives the same pages.
//   renderDay, renderProject, renderLearned: JSON in, { text, problems } out
//   checkFacts(json, messages): compares the JSON with the chat it came from
// problems is a list of plain sentences. Give them back to the model for one more try.

const colours = `  classDef start fill:#2d2440,stroke:#a882ff,stroke-width:2px,color:#ffffff
  classDef step fill:#2a2a2a,stroke:#6e6e6e,stroke-width:1px,color:#e6e6e6
  classDef choice fill:#1a1a1a,stroke:#a882ff,stroke-width:2px,color:#ffffff
  classDef problem fill:#111111,stroke:#d0d0d0,stroke-width:3px,color:#ffffff
  classDef done fill:#6b4fc0,stroke:#6b4fc0,stroke-width:2px,color:#ffffff`
const shapes = { start: t => `(["${t}"]):::start`, step: t => `["${t}"]:::step`, choice: t => `{{"${t}"}}:::choice`, problem: t => `["${t}"]:::problem`, done: t => `(["${t}"]):::done` }
const boxes = { remember: ['example', 'Worth remembering'], result: ['example', 'Result'], watch: ['quote', 'Watch out'] }
const emoji = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\uFE0F]/gu
const groups = ['Pull requests and issues', 'Repos', 'Docs and tools']

// Text by a model or from a chat must not turn into links, tags, HTML or plugin code.
export function safe(text) {
  return String(text ?? '').split(/(`[^`\n]+`|(?<=^|[^!\]])\[[^\]\n[]{1,90}\]\(https:\/\/[^\s()<>]+\))/).map((bit, i) => i % 2 ? bit.replace(/^`\s*(\$?=)/, '` $1').replace(/<%/g, '< %')
    : bit.replace(emoji, '').replace(/^#{1,6}\s+/gm, '').replace(/</g, '&lt;').replace(/\[\[/g, '[ [').replace(/!\[/g, '! [').replace(/\[([^\]\n]*)\]\(([^)\n]*)\)/g, '$1')
      .replace(/(^|\s)#(?=[\p{L}_])/gu, '$1\\#').replace(/([%=~])(?=\1)/g, '$1\u200b').replace(/\$/g, '\\$').replace(/ {2,}/g, ' ')).join('').trim()
}
const line = t => safe(t).replace(/\s*\n\s*/g, ' ')
export const cleanName = t => Array.from(String(t || '').normalize('NFC').replace(emoji, '').replace(/[\p{Cc}\p{Cf}\\/:*?"<>|#^[\]%`$]/gu, ' ').replace(/\s+/g, ' ').trim()).slice(0, 60).join('').replace(/^[. ]+|[. ]+$/g, '')
const link = (path, name) => `[[${path}|${String(name).replace(/[[\]|]/g, ' ')}]]`
const quoted = text => text.split('\n').map(l => l ? '> ' + l : '>').join('\n')
const box = (type, title, body) => `> [!${type}] ${title}\n${quoted(body)}`
const day = (d, o) => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...o })
export const longDay = d => day(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
const shortDay = d => day(d, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')
const top = o => '---\n' + Object.entries(o).map(([k, v]) => `${k}: ${typeof v === 'string' && k !== 'date' ? JSON.stringify(v) : v}`).join('\n') + '\n---\n'

function chart(c, say) {
  const list = c.boxes || [], arrows = c.arrows || [], ids = new Map(list.map((b, i) => [b.id, 'N' + i]))
  if (list.length < 3 || list.length > 8) say(`A chart has ${list.length} boxes. Use 3 to 8.`)
  if (list.filter(b => b.kind === 'start').length !== 1) say('A chart needs exactly one start box.')
  if (!list.some(b => b.kind === 'done' || b.kind === 'problem')) say('A chart needs an end: a done or problem box.')
  for (const b of list) {
    if (!shapes[b.kind]) say(`Box kind "${b.kind}" does not exist. Use start, step, choice, problem or done.`)
    if (Array.from(b.text || '').length > 48) say(`Shorten this box to 32 characters: ${b.text}`)
    if (!arrows.some(a => a.from === b.id || a.to === b.id)) say(`No arrow touches this box: ${b.text}`)
    if (b.kind === 'choice' && arrows.filter(a => a.from === b.id).some(a => !a.label)) say(`Every arrow out of a choice needs a label: ${b.text}`)
  }
  const word = t => String(t || '').replace(emoji, '').replace(/["`<>[\]{}|\\#;]/g, ' ').replace(/\s+/g, ' ').trim()
  const good = arrows.filter(a => ids.has(a.from) && ids.has(a.to))
  if (good.length < arrows.length) say('An arrow points to a box that does not exist.')
  if (!c.lesson) say('A chart needs "lesson": one sentence on what to take from it.')
  return [c.intro && safe(c.intro), '```mermaid\nflowchart TD\n' + list.map(b => `  ${ids.get(b.id)}${(shapes[b.kind] || shapes.step)(word(b.text))}`).join('\n') + '\n' +
    good.map(a => `  ${ids.get(a.from)} -->${a.label ? `|"${word(a.label)}"|` : ''} ${ids.get(a.to)}`).join('\n') + '\n' + colours + '\n```', c.lesson && safe(c.lesson)].filter(Boolean).join('\n\n')
}

// ctx: { root, by, before, after, notes: Map(message id -> path of the chat note), projects: [names], learned: [names] }
// The first time a project or subject is named on a page, the name becomes a link.
function autoLink(text, ctx, seen) {
  for (const [path, name] of ctx.known || []) {
    if (seen.has(path)) continue
    const bits = text.split(/(`[^`\n]+`|\[\[[^\]]*\]\]|\[[^\]\n]*\]\([^)]*\))/), find = new RegExp('(?<![\\p{L}\\p{N}])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}])', 'iu')
    const at = bits.findIndex((b, i) => i % 2 === 0 && find.test(b))
    if (at < 0) continue
    bits[at] = bits[at].replace(find, m => link(path, m)); text = bits.join(''); seen.add(path)
  }
  return text
}
function blocks(list, ctx, say) {
  const out = [], seen = ctx.seen ||= new Set()
  let last = ''
  const source = ids => {
    const good = (ids || []).filter(id => ctx.notes.has(id))
    if ((ids || []).length > good.length) say('A source message id does not exist. Copy the ids exactly.')
    const id = good[0]
    if (!id || id === last) return ''
    last = id
    return ` (${link(ctx.notes.get(id) + '#^m-' + id, 'chat')})`
  }
  for (const b of list || []) {
    if (b.p !== undefined) { if (!b.from?.length) say(`This paragraph names no source message: ${String(b.p).slice(0, 60)}`); out.push(autoLink(safe(b.p), ctx, seen) + source(b.from)) }
    else if (b.sub) out.push('### ' + cleanName(b.sub))
    else if (b.list) out.push(b.list.map(t => '- ' + line(t)).join('\n') + (b.from ? '\n\n' + source(b.from).trim() : ''))
    else if (b.steps) out.push(b.steps.map((t, i) => `${i + 1}. ` + line(t)).join('\n') + (b.from ? '\n\n' + source(b.from).trim() : ''))
    else if (b.table) {
      const { head = [], rows = [] } = b.table
      if (head.length < 2 || head.length > 4) say('A table needs 2 to 4 columns.')
      if (rows.some(r => r.length !== head.length)) say('Every table row needs as many cells as the head.')
      const row = r => '| ' + head.map((_, i) => line(r[i]).replace(/\|/g, '\\|') || ' ').join(' | ') + ' |'
      out.push([row(head), '|' + head.map(() => ' --- |').join(''), ...rows.map(row)].join('\n'))
    }
    else if (b.code) out.push('```' + (/^\w{0,12}$/.test(b.code.lang || '') ? b.code.lang || '' : '') + '\n' + String(b.code.text).replace(/`{3,}/g, "'''").replace(/<%/g, '< %') + '\n```')
    else if (b.chart) out.push(chart(b.chart, say))
    else if (b.box) { const k = boxes[b.box.kind]; if (!k) say('A box is "remember", "result" or "watch".'); else out.push(box(...k, safe(b.box.text) + source(b.box.from))) }
    else say('Unknown block. Use p, sub, list, steps, table, code, chart or box.')
  }
  return out.filter(Boolean).join('\n\n')
}
const open = (title, list) => list?.length ? box('quote', title, list.map(t => '- [ ] ' + line(t)).join('\n')) : ''
const short = (list, say, extra) => { if (!list?.length || list.length > 6) say('"inShort" needs 1 to 6 points.'); return box('example', 'In short', (extra ? safe(extra) + '\n\n' : '') + (list || []).map(p => '- ' + (typeof p === 'string' ? line(p) : line(p.text) + (p.link ? ' (' + p.link + ')' : ''))).join('\n')) }
function linkBox(json, pages, say) {
  const web = {}
  for (const l of json.links || []) {
    if (!/^https:\/\/[^\s()<>]+$/.test(l.url || '')) { say(`Not a usable web address: ${l.url}`); continue }
    ;(web[groups.includes(l.group) ? l.group : 'Docs and tools'] ||= []).push(`[${line(l.name).replace(/[[\]]/g, '')}](${l.url})${/^(open|merged|closed)$/i.test(l.state || '') && /\/(?:pull|issues)\/\d/.test(l.url) ? ', ' + l.state.toLowerCase() : ''}`)
  }
  const parts = groups.filter(g => web[g]).map(g => `**${g}**\n` + web[g].map(l => '- ' + l).join('\n'))
  if (pages.length) parts.push('**My pages**\n' + pages.map(l => '- ' + l).join('\n'))
  return parts.length ? box('quote', 'Links', parts.join('\n\n')) : ''
}
// An empty root means the pages stand at the top of the vault.
export const paths = (root, r = root ? root + '/' : '') => ({ day: d => `${r}Diary/${d.slice(0, 4)}/${d}`, project: n => `${r}Projects/${cleanName(n)}`, learned: n => `${r}Things I learned/${cleanName(n)}` })
const base = by => ({ private: true, 'made-by': by })
const finish = (parts, problems) => ({ text: parts.filter(Boolean).join('\n\n').replace(/\n{3,}/, '\n\n') + '\n', problems: [...new Set(problems)] })

// ctx.projects and ctx.learned: names of all pages there are
const pageContext = (ctx, at, own) => ({ ...ctx, seen: new Set([own]), known: [...(ctx.projects || []).map(n => [at.project(n), cleanName(n)]), ...(ctx.learned || []).map(n => [at.learned(n), cleanName(n)])] })
export function renderDay(json, ctx) {
  const problems = [], say = t => problems.push(t), at = paths(ctx.root)
  const names = new Set()
  ctx = pageContext(ctx, at, null)
  const parts = (json.parts || []).map(p => { let h = cleanName(p.heading) || 'More', n = 2; while (names.has(h)) h = cleanName(p.heading) + ' ' + n++; names.add(h); return { ...p, h } })
  if (!parts.length) say('A day needs at least one part.')
  const nav = [ctx.before && '← ' + link(at.day(ctx.before), shortDay(ctx.before)), ctx.after && link(at.day(ctx.after), shortDay(ctx.after)) + ' →'].filter(Boolean).join(' · ')
  const points = (json.inShort || []).map(p => ({ text: p.text, link: parts[p.part] ? link(at.day(json.date) + '#' + parts[p.part].h, parts[p.part].h) : '' }))
  const mine = [...new Set(parts.flatMap(p => [...(p.projects || []).map(n => link(at.project(n), cleanName(n))), ...(p.learned || []).map(n => link(at.learned(n), cleanName(n)))]))]
  return finish([top({ title: longDay(json.date), type: 'diary', date: json.date, ...base(ctx.by) }), nav, short(points, say),
    ...parts.map(p => '## ' + p.h + '\n\n' + blocks(p.blocks, ctx, say)), open('Still open', json.open), linkBox(json, mine, say)], problems)
}
export function renderProject(json, ctx) {
  const problems = [], say = t => problems.push(t), at = paths(ctx.root)
  ctx = pageContext(ctx, at, at.project(json.name))
  return finish([top({ title: cleanName(json.name), type: 'project', ...base(ctx.by) }), short(json.inShort, say, json.state), open('Still to do', json.todo), json.chart && chart(json.chart, say),
    ...(json.story || []).map(s => `## ${longDay(s.date)}\n\n${blocks(s.blocks, ctx, say)}\n\nThe whole day: ${link(at.day(s.date), shortDay(s.date))}`), linkBox(json, (json.learned || []).map(n => link(at.learned(n), cleanName(n))), say)], problems)
}
export function renderLearned(json, ctx) {
  const problems = [], say = t => problems.push(t), at = paths(ctx.root)
  ctx = pageContext(ctx, at, at.learned(json.name))
  if (!json.example?.length) say('A learned page needs "example": what I saw or did myself.')
  return finish([top({ title: cleanName(json.name), type: 'learned', ...base(ctx.by) }), short(json.inShort, say), blocks(json.blocks, ctx, say), json.example?.length && '## From my own work\n\n' + blocks(json.example, ctx, say),
    linkBox(json, [...(json.days || []).map(d => link(at.day(d), shortDay(d))), ...(json.projects || []).map(n => link(at.project(n), cleanName(n)))], say)], problems)
}

// The building blocks, for other ways to lay out the same notes (the topic pages)
export const kit = { link, box, day, top, base, finish, blocks, short, open, linkBox, chart, safe, autoLink, line }

// ---------- Small slips of free models, put right without asking again. source: the text of the chats
const THEY = { he: 'they', she: 'they', him: 'them', his: 'their', her: 'their', himself: 'themselves', herself: 'themselves' }, ARE = { is: 'are', was: 'were', has: 'have', does: 'do', "'s": "'re", '’s': '’re' }
export const they = t => t.replace(/\b(he|she|him|his|her|himself|herself)\b(?:( )(is|was|has|does)\b|('s|’s)(?!\w))?/gi, (all, word, gap, verb, short) => {
  const to = THEY[word.toLowerCase()], said = word[0] === word[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to, subject = to === 'they'
  return said + (verb ? gap + (subject ? ARE[verb.toLowerCase()] : verb) : short ? (subject ? ARE[short.toLowerCase()] : short) : '')
})
export function mend(json, source) {
  const guessed = !/\b(?:he|she|him|his|her)\b/i.test(source)
  const fix = t => { const x = t.replace(/\s*\((?:message )?m\d+(?:,\s*m\d+)*\)/gi, ''); return guessed ? they(x) : x }
  const walk = v => typeof v === 'string' ? fix(v) : Array.isArray(v) ? v.map(walk) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, ['code', 'url', 'from', 'to', 'id'].includes(k) ? x : ['blocks', 'example'].includes(k) ? walk((Array.isArray(x) ? x : x ? [x] : []).map(b => typeof b === 'string' ? { p: b } : b)) : walk(x)])) : v
  return walk(json)
}

// ---------- Facts. messages: [{ id, you, text }] of the chats the page came from
const flat = t => String(t).replace(/(\d)[,\u202f\u00a0](?=\d{3}\b)/g, '$1').replace(/[`*_\\]/g, '').replace(/\s+/g, ' ').toLowerCase()
export function details(text) {
  const found = new Set(), t = String(text).replace(/```[\s\S]*?```/g, ' ')
  for (const m of t.matchAll(/`([^`\n]{2,60})`/g)) found.add(m[1])
  for (const m of t.matchAll(/https?:\/\/[^\s)>\]]+/g)) found.add(m[0].replace(/[.,]$/, ''))
  for (const m of t.matchAll(/(?<=^|[^\w.])\d[\d.,:]*\d(?![\w)])/g)) found.add(m[0])
  return [...found].filter(x => flat(x).trim().length > 1)
}
const strings = v => typeof v === 'string' ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => ['from', 'part', 'date', 'id', 'kind', 'group', 'days'].includes(k) ? [] : strings(x)) : []
// kind 'day' must keep the details. Project and learned pages are summaries, so nothing has to be complete there.
const numbers = t => new Set(t.match(/\d[\d.:]*\d/g) || [])
export function checkFacts(json, messages, kind = 'day') {
  const problems = [], source = flat(messages.map(m => m.text).join('\n')), all = strings(json).join('\n'), page = flat(all)
  const wanted = details(messages.map(m => m.text).join('\n')), there = numbers(page), lost = wanted.filter(d => { const f = flat(d).trim(); return /^\d[\d.:]*\d$/.test(f) ? !there.has(f) : !page.includes(f) })
  if (kind === 'day' && wanted.length && lost.length / wanted.length > 0.3) problems.push('These details are missing: ' + lost.slice(0, 40).join(' ; '))
  const real = numbers(source), wrong = (page.replace(/https?:\S+/g, ' ').match(/(?<=^|[^\w.])\d[\d.:]*\d/g) || []).filter(n => !real.has(n))
  if (wrong.length) problems.push('These numbers do not stand in the chat: ' + [...new Set(wrong)].join(' ; '))
  const urls = [...(json.links || []).map(l => l.url), ...[...all.matchAll(/\]\((https:\/\/[^\s()<>]+)\)/g)].map(m => m[1])]
  for (const url of new Set(urls)) { const n = url?.match(/\/(?:pull|issues)\/(\d+)/)?.[1]; if (url && !source.includes(flat(url)) && !(n && source.includes(n))) problems.push('This address does not come from the chat: ' + url) }
  if (!/\b(?:I|[Mm]y|[Mm]e)\b/.test(all)) problems.push('Write in first person: I, my, me.')
  // A chat about an app may speak of the people who use it. The person and the model of this chat are never called that.
  const people = /\busers?\b/i.test(source) ? /\bthe (?:user|assistant) (?:then |also |later )?(?:ask|want|said|says|told|tell|wrote|write|report|mention|request|chose|decid|explain|suggest|recommend|answer(?!\w* the (?:permission|system|dialog|prompt))|repl|confirm|thank|not(?:ed|iced))|\bthe assistant\b/i : /\bthe user\b|\bthe assistant\b/i
  if (people.test(all)) problems.push('Never write "the user" or "the assistant". It is "I" and "Claude" or "ChatGPT".')
  if (!/\b(he|she|his|her)\b/i.test(source) && /\b(he|she)\b/i.test(all)) problems.push('Do not guess "he" or "she". Use the name or "they".')
  // Did I really do it? A paragraph about a choice or action must rest on a message by me.
  const mine = new Set(messages.filter(m => m.you).map(m => m.id)), known = new Set(messages.map(m => m.id))
  const did = /\bI(?:'ve|'m| have| am)? (?:decided|chose|chosen|picked|used|added|tested|sent|installed|ran|run|fixed|went with|switched|moved|built|bought|booked|deleted|keeping|using|kept)\b/
  const rests = (text, from) => {
    if ((from || []).some(id => !known.has(id))) problems.push('This passage points to a message that is not in these chats: ' + text.slice(0, 80))
    if (did.test(text) && !(from || []).some(id => mine.has(id))) problems.push('No message by me says I did this. Write "suggested" or name my message: ' + text.slice(0, 80))
  }
  // A diary tells it in its own words. Copied passages also put Claude's words into my mouth.
  const words = t => flat(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), said = ' ' + messages.map(m => words(m.text)).join(' | ') + ' '
  const copied = text => { const w = words(text).split(' '); for (let i = 0; i + 20 <= w.length; i++) if (said.includes(' ' + w.slice(i, i + 20).join(' ') + ' ')) return problems.push('This passage is copied from the chat. Tell it in your own words, and say who said it: ' + text.slice(0, 80)) }
  const walk = v => { if (Array.isArray(v)) return v.forEach(walk); if (!v || typeof v !== 'object') return
    if (typeof v.p === 'string') { rests(v.p, v.from); copied(v.p) }
    if (Array.isArray(v.list || v.steps)) rests((v.list || v.steps).join(' '), v.from)
    if (v.box) rests(String(v.box.text), v.box.from)
    Object.values(v).forEach(walk) }
  walk(json)
  return { problems, details: wanted.length, kept: wanted.length - lost.length }
}
