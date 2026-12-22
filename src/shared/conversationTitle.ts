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
    .replace(/^(?:please\s+)?(?:help me\s+|can you\s+|could you\s+)/i, '')
    .replace(/^(?:explain|implement)\s+/i, '')
    .replace(/[.!?:;,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/[\p{L}\p{N}]/u.test(title))
    return `Conversation — ${at.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}, ${at.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  title = title.split(' ').slice(0, 7).join(' ');
  title = [...title].slice(0, 64).join('');
  return title.charAt(0).toLocaleUpperCase() + title.slice(1);
}
