# Sharing a chat

Somebody with Milo reads a chat of somebody else in their own Milo. Plan approved for the night of 1 January 2027; this is its first step: **one chat, by Cloudflare, for reading**. Still open: branches (a friend writes and gets a chat of their own), pictures and documents, from PC to PC, GitHub, folders and projects, and the phone.

## Parts

| Where | What |
|---|---|
| `relay/src/share.ts` | The box: one Durable Object with storage for each shared chat, in the sharer's own Cloudflare account. |
| `relay/src/shareProtocol.ts` | What Milo and the box say to each other. |
| `src/main/share/shareService.ts` | Both sides in Milo: the user's own shared chats and those of others. |
| `src/main/share/boxLink.ts` | The line to a box, which comes back by itself. |
| `src/main/share/pieces.ts` | What of a message may leave the computer. |
| `src/main/share/seal.ts` | Keys, encryption, signatures and the six digits. |
| `Sharing.tsx`, `SharingSettings.tsx`, `views/Shared.tsx` | The share window, Settings > Sharing, and the page for reading. |

The relay for phones (`Room`) is as before and still stores nothing. A relay from before sharing answers 404 for `/share`; Milo says that it has to be set up once more. Connections to boxes are counted apart, so they never keep a phone out.

**A friend is not a phone.** They never reach the other's computer: both only talk to the box. The identity for sharing (`credentials/share.key`) is not the one that phones know.

## The way in

1. The invitation (`milo://share#…`) has the address, the box, the owner's two public keys and a code. It works for one person, for a day.
2. The guest's Milo proves the code and promises a number. The owner's Milo names its own number, signed. Then the guest shows theirs. So nobody in between can try numbers until the digits fit.
3. Both screens show six digits made from everything above. The owner compares and says yes. Only then does the guest get a key.

## Locks

- Each message is encrypted for itself (XChaCha20-Poly1305), bound to its box, writer and place, and signed (Ed25519). The box sees sizes, times and public keys.
- Each epoch has a key, locked for each member (X25519). Removing a person starts a new epoch. Someone added later gets the earlier keys too, so they can read the history.
- Only the owner's pieces count as messages of the chat. What arrives is read as strictly as anything from outside.
- Not covered: whoever runs the box can hold pieces back at the end, or forget them. Milo notices a gap in the middle. There is no forward secrecy: who gets both the box and a member's key file can read it.
- The building blocks are those of `@noble`, already used for the phone. **How they are put together has not been reviewed by somebody else yet.**

## What goes along

Finished messages, commands and the names of changed files. `redactSecrets` runs first, and folders of the computer are cut to file names. Never: attachments, output of commands, side chats, incognito chats, memory, diary, accounts, keys. The filter goes by patterns, so the window says to read the chat first.

What is read from others lies in `shared/` beside Milo's data, not among the user's chats: it is in no memory, no diary, no search and goes to no agent.

## The end

"Stop and delete" empties the whole box, tables too, and the box confirms it. Without a connection the chat stays on the list as "not deleted yet" and Milo does it later. Deleting the chat in Milo does the same. Others keep what they received.

## Tests

`relay/test/share.test.ts` runs three Milos against the real box in Cloudflare's own runtime on this computer: in, along, removed, closed and opened again, turned off without a connection, strangers. `tests/unit/share.test.ts`: what may leave, and the locks. `tests/desktop/sharing.spec.ts`: two real windows. **Not tried: a real Cloudflare account, two people, two computers.**
