/** Local-only title: never inspects attachments or invokes inference. */
export function conversationTitle(prompt: string, at = new Date()) {
  const text =
    prompt
      .replace(/```[\s\S]*?(?:```|$)/g, ' ')
      .split(/\r?\n/)
      .find(
        (line) => /[\p{L}]/u.test(line) && !/^\s*(?:https?:|[A-Za-z]:\\|at |\[?\d{4}-)/.test(line),
      ) || '';
  let title = text
    .replace(/https?:\/\/\S+/g, '')
    .replace(/(?:[A-Za-z]:\\|\/)[^\s]+/g, '')
    .replace(/[#*`_<>]/g, '')
    // Whom the user calls is no title.
    .replace(/^(?:@[a-z][\w-]*[\s,:]+(?:(?:and|und|&)\s+(?=@))?)+/i, '')
    .replace(/^(?:please\s+)?(?:help me\s+|can you\s+|could you\s+)/i, '')
    // Nor is how long the answer may be.
    .replace(/^(?:in|with|using)\s+(?:\S+\s+){1,3}(?:words?|sentences?|lines?|paragraphs?)\s*[:,]\s*(?=\S)/i, '')
    .replace(/^(?:explain|implement)\s+/i, '')
    .replace(/[.!?:;,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[\p{L}\p{N}]/u.test(title))
    return `Conversation — ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  const words = title.split(' ');
  // Cut in the middle, it does not end on a word that waits for the next one: “A small page for one person that”.
  const last = words.slice(0, 7);
  // Nor on one after “a” or “the”, which is mostly not the thing itself yet: “with a small”.
  if (words.length > 7 && /^(?:an?|the)$/i.test(last.at(-2)!)) last.pop();
  while (words.length > 7 && last.length > 3 && /^(?:\d+|a|an|the|that|which|who|where|when|and|or|but|of|for|to|in|on|at|by|with|from|as|is|are|was|were|it|its|my|your|this|these|shows?|lets?|has|have)$/i.test(last.at(-1)!)) last.pop();
  title = [...last.join(' ')].slice(0, 64).join('');
  // Not in the middle of a bracket, and not a few words into the next sentence.
  const open = title.lastIndexOf('(');
  if (open > 0 && !title.includes(')', open)) title = title.slice(0, open);
  const end = title.search(/[.!?:;](?:\s|$)/);
  if (end >= 12) title = title.slice(0, end);
  title = title.replace(/[\s.!?:;,]+$/, '');
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
}
