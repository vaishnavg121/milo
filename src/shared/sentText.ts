/** What stays in the message box once `sent` is on its way: only what was written after it meanwhile. */
export const withoutSent = (sent: string) => (now: string) => {
  const [text, message] = [now.trimStart(), sent.trim()];
  return text.startsWith(message) ? text.slice(message.length).trimStart() : now;
};
