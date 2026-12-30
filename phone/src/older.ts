/**
 * The computer refuses what it does not know. For what this app is made to ask, that means that Milo there is older
 * than this app: the phone says so, and what to do, instead of repeating the refusal.
 */
export function older(e: Error, speech = false): Error {
  if (!/only be done on your computer/.test(e.message)) return e;
  return new Error(speech ? 'Your computer writes down what you say, and its Milo is too old for that. Press “Check for updates” in Milo’s Settings there.' : 'This needs a newer Milo on your computer. Update it there.');
}
