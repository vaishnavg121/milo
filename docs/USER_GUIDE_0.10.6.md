# Milo 0.10.6: a short guide

Milo is a general assistant now: ask questions, study, research, read documents, plan, or work on code. Each conversation decides for itself whether it has a project.

## Chat and Work

The two buttons in a conversation's header are Milo's modes:

- **Chat**: the agent answers, explains and researches. It changes no files and runs no commands. Claude Code may search the web or fetch a page, and asks you first each time.
- **Work**: the agent may edit files and run commands in the conversation's project, and asks you before each change.

An agent's own modes (for example OpenCode's Build and Plan) stay in the composer and are separate from these.

## A project for each conversation

Under the conversation title, the project chip says what this conversation works on:

- **No project**: the agent works in an empty folder of its own, so general questions never pick up a repository's instructions or files. It may get notes from Milo's memory, also from your projects. To keep a project's notes out, turn off **Share with your other projects** for it under Settings > Memory.
- **A project**: choose a Milo project, a recent folder, or **Open folder…**. Only this conversation changes; other conversations keep theirs.

Good to know:

- When you switch a conversation that never chose a project to **Work**, it uses the folder open in the tools. The chip and a note in the conversation say so, and you can change it.
- While its agent is working, a conversation's project cannot change. Let it finish or stop it, or start a new conversation.
- After a change, the agent starts a new session in the new folder; earlier messages stay.
- The files, editor and terminals show one folder at a time (the "tools"). Choose **Show in tools** in the project picker to open the conversation's project there.

## Workspace Hub

The Hub (toolbar button, Ctrl+Shift+B) shows the conversation's project, not the folder you opened last:

- Git branch, upstream, changes and diffs, commits, local and remote branches and worktrees.
- It also says when a project is a subfolder of a repository, contains other repositories, has merge conflicts, a merge or rebase in progress, or a detached HEAD.
- **No project** shows no Git at all.
- Switching branches asks you first, names the project and both branches, and refuses when anything is uncommitted or an agent is working.
- **Use here** on a worktree makes it this conversation's project.

## Side Chat and "Ask Side Chat"

Side Chat (Ctrl+Shift+J) is a second conversation beside the main one, for explanations, checks, research or a second opinion. It sees the main conversation and its attached documents, and changes nothing.

Select text in a reply (prose, code, a table or a formula) and choose **Ask Side Chat**. The excerpt, with where it came from, lands in the Side Chat draft with quick prompts: Explain, Simplify, Example, Check correctness, Prerequisites. Nothing is sent until you send it, and Main Chat keeps going.

## Attachments with Codex, Claude Code and Cursor

Use **+** in the composer to attach files:

- Documents (PDF, Word, PowerPoint, Excel, LibreOffice, e-books, notebooks and text) are read by Milo on this computer. Short ones go into your message. Of a long one the message carries the beginning, and the agent searches the rest in Milo's read-only copy.
- Pictures go to models that can see them. Other models get the words that Milo reads in them (English only).
- Click an attached file to see what the agents get to read.

Audio, video, programs, key files, and RAR, 7z and TAR archives are not understood or are refused. Password-protected files have to be unlocked first.

## Plugins

Open **Plugins** in the sidebar.

- **Reviewed by Milo** lists plugins Milo checked before listing them, with the date and how each was checked. Categories include development, documentation, research, academic (arXiv, paper search, Zotero), databases, deployment, productivity, finance, knowledge and design.
- **MCP Registry** searches the official MCP Registry live. These community listings are not reviewed by Milo. Milo builds each launch itself from the listed package and pinned version and shows it before anything runs.

When you add a plugin, Milo:

1. Shows what it will start or connect to.
2. Checks for the program it needs (Node.js, uv, Docker). Node.js and uv can be installed with winget after you confirm, in a terminal tab you can watch.
3. Links to where to get a key, when one is needed.
4. Asks which agents may use it.

Plugins work with Codex, Claude Code, Cursor and OpenCode. Antigravity is not connected yet; the Runtimes tab says why. When your draft clearly names something a reviewed plugin handles (for example arXiv papers or a Figma file), the composer shows a hint. Nothing is installed unless you add it.
