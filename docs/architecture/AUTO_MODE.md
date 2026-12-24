# Auto Mode

The owner's decisions (2026-12-24): the user gives a project statement, and the first time they are needed should be the finished prototype. There is no plan approval. The lead agent is chosen as dynamically as the workers. Every signed-in account is in the list Jev chooses from.

## How a run goes

`src/main/autoService.ts` is a saved state machine, one run per conversation and one active run in Milo:

1. **Plan.** Jev picks the lead (read-only Chat mode). It reads the folder and answers with steps, a check for each, and the first prompt, as JSON.
2. **Work.** Jev picks a model and thinking level for the step. The worker runs in Work mode in a conversation of its own.
3. **Check.** Milo runs the step's checks (`autoChecks.ts`): one simple command, or a file that must exist. An agent's word is never enough.
4. **Review.** The lead sees the report and the real output, and accepts, writes a fix prompt, or plans differently. Milo refuses an accept while a check fails. After two fixes a new lead takes over; after one new plan the user is asked.
5. **Test.** All checks run again. Agents have no browser, so Milo opens a finished web page once, unseen and closed off (`pageLook.ts`), and tells the tester its text and errors. A tester, a model that built none of it while there is one, uses the prototype. Blockers go back to planning, up to two rounds.
6. **Finish.** The result, how to run it, the evidence, known problems and assumptions are written into the conversation. Feedback starts at step 1 again.

## Who decides what

- **Jev** (`autoRouter.ts`) chooses among options that Milo lists and says whether a question truly needs the user. It gets no account names, only "Account 1". Without a key, an answer or a clear preference, fixed rules choose.
- **The lead** writes prompts and judges. It cannot edit.
- **Milo** owns permissions, checks, limits and stopping.

## Handing work over

Agents never have to work out where things stand. Milo writes a short handoff from facts it already has (`handoff` in `autoPrompts.ts`): the goal, finished steps and their files, earlier attempts at this step, the real output of failed checks and what was refused. An agent that already worked on the step continues in its own conversation, if its context is at most 70% full, and hears only what is new.

## OpenCode

`autoOpenCode.ts` runs a second OpenCode program for the project folder, so the session the user has open is not touched; it ends when no run is active. It does steps and tests, never the lead: its Chat mode has no tools, so it could not read the project. Only models that cost nothing by OpenCode's price list, can use tools and belong to a provider the user set up are offered, six at most. Listed models are often silent, so all are asked first, at once, to list the folder: only those that do it within 20 seconds count, for the next 30 minutes. The switch next to Start is on at first and says that code goes to those providers. A model that fails is left out for the rest of the run; the others stay. A request that needs the user is rejected with a reason, after which OpenCode goes on with its turn.

## Permissions without the user

`CliRuntimeService` asks `unattended(chatId)`, which is set only while Auto Mode's own turn runs. The approval level is then "serious"; whatever would show a card is refused, and the agent is told why. Agents' questions are not answered. The sandboxes, the path checks and the read-only Chat mode are the same as always, with one difference: a Codex lead may run commands that only read the project, because Codex has no other way to look at it and asks before each one. With the user's switch, `npm install <names>` from the registry is allowed.

## Limits

- The limits of all accounts of one service count together. When one is used up, work goes to the other service or waits for the reset and then continues by itself. Only the user can choose another account (`auto.account`).
- API-key routes are never candidates. A Claude Code turn is stopped when it reports a reached limit or paid extra usage.
- 80 agent turns between two messages of the user, 45 minutes for one turn, 5 minutes for one check.
- Closing Milo pauses a working run. A waiting run goes on waiting after a restart.
