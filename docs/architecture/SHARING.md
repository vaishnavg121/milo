# Sharing a chat

Somebody with Milo reads a chat of somebody else in their own Milo. Plan approved for the night of 1 January 2027; the first step was **one chat, by Cloudflare, for reading** (a.61), the second **answers in chats of one's own**, and the third **attached files** (both a.62), and **from one's own computer** as a second way (a.62). Still open: GitHub, folders and projects, and the phone.

## Parts

| Where | What |
|---|---|
| `relay/src/box.ts` | The box: what it keeps, who may do what. It knows nothing of the place it runs in. |
| `relay/src/share.ts` | The box as a Durable Object with storage, one for each shared chat, in the sharer's own Cloudflare account. |
| `src/main/share/ownBox.ts` | The same box in a file of this computer, and the door to it. |
| `relay/src/shareProtocol.ts` | What Milo and the box say to each other. |
| `src/main/share/shareService.ts` | Both sides in Milo: the user's own shared chats and those of others. |
| `src/main/share/boxLink.ts` | The line to a box, which comes back by itself. |
| `src/main/share/pieces.ts` | What of a message may leave the computer. |
| `src/main/share/seal.ts` | Keys, encryption, signatures and the six digits. |
| `Sharing.tsx`, `SharingSettings.tsx`, `views/Shared.tsx` | The share window, Settings > Sharing, and the page for reading. |

The relay for phones (`Room`) is as before and still stores nothing. A relay from before sharing answers 404 for `/share`; Milo says that it has to be set up once more. Connections to boxes are counted apart, so they never keep a phone out.

**A friend is not a phone.** Both only talk to the box. Where it lies on the sharer's own computer, its door (port 47822) knows only boxes, and is open only while a chat is shared this way. The identity for sharing (`credentials/share.key`) is not the one that phones know.

## The way in

1. The invitation (`milo://share#…`) has the address, the box, the owner's two public keys and a code. It works for one person, for a day.
2. The guest's Milo proves the code and promises a number. The owner's Milo names its own number, signed. Then the guest shows theirs. So nobody in between can try numbers until the digits fit.
3. Both screens show six digits made from everything above. The owner compares and says yes. Only then does the guest get a key.

## Locks

- Each message is encrypted for itself (XChaCha20-Poly1305), bound to its box, writer and place, and signed (Ed25519). The box sees sizes, times and public keys.
- Each epoch has a key, locked for each member (X25519). Removing a person starts a new epoch. Someone added later gets the earlier keys too, so they can read the history.
- Each piece counts only for its own writer: the owner's for the chat itself, its title and the list of people, a member's for their own answers. What arrives is read as strictly as anything from outside.
- Members are those whom the owner's Milo names in its own signed piece (`about.people`). The box alone cannot bring in a writer.
- Not covered: whoever runs the box can hold pieces back at the end, or forget them. Milo notices a gap in the middle. There is no forward secrecy: who gets both the box and a member's key file can read it.
- The building blocks are those of `@noble`, already used for the phone. **How they are put together has not been reviewed by somebody else yet.**

## What goes along

Finished messages, commands and the names of changed files. `redactSecrets` runs first, and folders of the computer are cut to file names. Attached files only when the user switches it on. Never: output of commands, side chats, incognito chats, memory, diary, accounts, keys. The filter goes by patterns, so the window says to read the chat first.

What is read from others lies in `shared/` beside Milo's data, not among the user's chats: it is in no memory, no diary, no search and goes to no agent.

## Going on in a chat of one's own (a.62)

Nobody writes into somebody else's chat. “Go on from here” starts a normal conversation in the reader's own Milo. Everything up to that message, over the answers that lead there, goes along as an attached document (`attachments.shared`), not as messages: it is other people's text, and the document says so. From there on the conversation is like any other, with the user's own agents, accounts, memory and diary. One difference: a free service that learns from chats gets nothing there (`chat.fromShare`), because the words are other people's. In Milo mode the user's own choice about such services counts.

With “The others read it too” Milo puts the finished messages of that conversation into the box, in the same way and through the same filters as the owner's. The pieces are `branch` (name, and which message it goes on from) and `message` with `branch`. A place is `<id>` in the shared chat or `<writer>.<branch>.<id>` in an answer, so an answer can be answered, also by the owner. Nothing is told before something was said there. “Keep it to myself”, and deleting the conversation, take it out of the box again (`gone`); who already received it may have a copy.

One member may keep 200 MB in the box and show 50 answers. When somebody is removed, their answers stay, and nothing new arrives. A relay from a.61 refuses answers, and Milo says that it has to be set up once more.

## Attached files (a.62)

"Attached files go along too" is off at first, one switch for each shared conversation and each answer, because a file goes as it is and nothing is blacked out in it. Never: folders, files that may hold passwords or keys (`AttachmentService.original`), files over 100 MB, and the document with which an answer begins.

- Files lie in a table of their own, in parts of 700 KB, and are fetched only when somebody looks at or saves one. Messages go first; a message names its file when all of it is there.
- Each file has its own key (`fileKey`), which stands in the encrypted message together with the SHA-256 of the whole. The reader checks both, so the box can hold a file back but not change it.
- A picture is shown when its bytes are PNG, JPEG, WebP or GIF, up to 10 MB. Everything else is only saved, with Windows' mark for files from outside. Milo opens nothing by itself.
- Switching it off, or deleting the message, takes the files out of the box. Nothing leaves by itself after some days yet; the share window shows the size.

## Two ways (a.62)

The sharer chooses for each chat: **Cloudflare** (the default) or **only on this computer**. Both run the same `Box`, so everything above holds for both, and the tests run the same cases on both.

On the own computer the box is a SQLite file in `shared/own/`. The invitation holds the addresses of the computer in its networks instead of one online, and only private ones are accepted (`nearAddresses`). The line is not TLS: who sits in the same network sees the sizes, times and public keys that Cloudflare would see otherwise, never a word. When the computer gets another address, members who are connected hear of it (`about.near`); who was away at that moment needs a new invitation. Windows' firewall may have to let Milo in, as for the phone.

The way of a chat cannot be changed while it is shared: stop, and share again.

## The end

"Stop and delete" empties the whole box, tables too, and the box confirms it. Without a connection the chat stays on the list as "not deleted yet" and Milo does it later. Deleting the chat in Milo does the same. Others keep what they received.

## Tests

`relay/test/share.test.ts` runs three Milos against the real box in Cloudflare's own runtime on this computer, and the newer cases against a box on the own computer too: in, along, removed, closed and opened again, turned off without a connection, strangers, answers and answers to answers, and that nobody can change what another wrote. `tests/unit/share.test.ts`: what may leave, and the locks. `tests/desktop/sharing.spec.ts`: two real windows. **Not tried: a real Cloudflare account, two people, two computers.**
