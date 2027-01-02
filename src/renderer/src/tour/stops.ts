import type { Look, Move } from '../mascot/sprite';
import type { FilmName } from './films';

/** What happens before a stop is shown. Everything goes through the events and buttons that Milo has anyway. */
export type Before = { page?: string; settings?: string; /** A page inside these settings, by its `data-page`. */ inside?: string; newChat?: boolean; press?: string; menu?: boolean; /** Pressed only while the stop's own part is not there yet. */ open?: string };
export type Stop = {
  title: string;
  /** It has to be enough on its own: the short way shows only this. */
  text: string;
  /** What to do, one after the other. */
  steps?: string[];
  /** What the choices mean: a word, and what it does. */
  points?: [string, string][];
  /** What is lit. Without it, the popup stands in the middle. What stands after “ || ” is taken only when the first is not there. */
  at?: string;
  /** The user does it: a press on this goes on to the next stop. `say` tells them so. */
  press?: string;
  say?: string;
  before?: Before;
  film?: FilmName;
  /** An answer that can be touched, drawn by Milo's own parts; or a question to practise with. */
  live?: 'answer' | 'approve';
  act?: [Move, Look?];
};
export type Chapter = {
  id: string;
  name: string;
  /** What stands on the map. */
  sign: number;
  /** The cards of `GUIDE` that this part explains. A test fails when one is explained nowhere. */
  covers?: string[];
  stops: Stop[];
};

const mode = (n: number) => `.interface-mode button:nth-child(${n})`;
const BOX = 'form.agent-configuration, form.chat-composer, .composer-area form';
const button = (label: string) => `button[aria-label="${label}"]`;
/** In the second brain: what opens its options, and the button there for the facts. */
const OPTIONS = '.brain-bar > button:nth-of-type(4)', KNOW = '.brain-know';
/** One page of the settings. */
const inside = (settings: string, page: string): Pick<Stop, 'before' | 'at'> => ({ before: { settings, inside: page }, at: `[data-page="${page}"].is-open` });

export const DESKTOP: Chapter[] = [
  { id: 'system', name: 'How I work', sign: 9, covers: ['tour'], stops: [
    { film: 'system', title: 'I lead, the AIs work', text: 'You tell me what you want. I hand it to an AI, give it what it needs to know, look at what it does and bring you the result.', points: [['Me', 'this app. I keep your chats, files, memory and rules together.'], ['An agent', 'the AI that thinks and works, such as Codex, Claude Code or a free model.'], ['You', 'you decide what I may do. Nothing serious happens without your yes.']], act: ['talk'] },
    { before: { newChat: true }, at: '.interface-mode', title: 'Three ways to use me', text: 'These three buttons decide how much happens on your computer.', points: [['Chat', 'questions, texts and ideas. Nothing on your computer changes.'], ['Work', 'one agent changes files in a folder that you choose.'], ['Milo', 'I lead a whole team and build something big.']], act: ['plan', 'glasses'] },
    { at: '.sidebar', title: 'Everything starts on this side', text: 'New chats, your projects, videos and all the rest open from here. Your old chats stand below.', act: ['read'] },
    { film: 'house', title: 'What stays at home', text: 'Your chats, notes and memory are kept on this computer. What you send goes only to the AI that you chose.', act: ['salute', 'detective'] },
    { at: '.home-widget-actions button:first-child', title: 'Lost? Ask me how', text: 'Press “Ask Milo how” and say what you want to get done. I show you the best way and open it for you.', act: ['ask'] },
  ] },

  { id: 'helpers', name: 'Connect an AI', sign: 1, covers: ['accounts', 'usage', 'switch'], stops: [
    { before: { newChat: true }, at: '.model-chip', press: '.model-chip', say: 'Press the lit button', title: 'Who should answer?', text: 'I work with the AI you already have, or with free ones.', act: ['ask'] },
    { before: { open: '.model-chip' }, at: '.model-steps, .mention-chooser', film: 'helpers', title: 'Use what you have', text: 'With a ChatGPT plan, choose Codex. With a Claude plan, choose Claude Code. With no plan, “Connect free models” costs nothing.', act: ['plan'] },
    { ...inside('models', 'codex-management'), title: 'Set up Codex', text: 'Codex works with your ChatGPT account. You sign in on its own page, and I never see your password.', steps: ['Choose Codex in the list of models.', 'Is it missing? Press “Install Codex”, and I start its own installer.', 'Press “Sign in”. Your browser opens the page of ChatGPT.', 'Sign in there, and come back. This page then says “Signed in”.'], act: ['wave'] },
    { ...inside('models', 'claude-code-management'), title: 'Set up Claude Code', text: 'It is the same with your Claude account: install, sign in on its own page, and it is ready.', points: [['More accounts', '“Add another account” keeps up to eight for each. You choose one for each chat, and I never change it by myself.'], ['Keys', 'an API key also works, but each use of it costs money.']], act: ['wave', 'glasses'] },
    { ...inside('models', 'cursor-management'), title: 'Cursor and Antigravity', text: 'Cursor can answer in Chat, where it only reads. Antigravity can be set up here, but it cannot work in my chats yet.', act: ['think'] },
    { before: { newChat: true, open: '.model-chip' }, at: '.model-steps, .mention-chooser', title: 'Which model, and how hard?', text: 'First the AI, then its model, then how hard it thinks. Nothing changes before your last click.', points: [['Small model', 'quick, and uses little of your plan.'], ['Large model', 'better for hard things, and uses more.'], ['Thinking', 'more of it takes longer and is often better.']], act: ['think', 'glasses'] },
    { before: { newChat: true }, at: '.left-rings', title: 'Two rings show what is left', text: 'One ring is your plan, the other is the room in this chat. Click one to see the numbers.', points: [['Green', 'plenty is left.'], ['Yellow', 'less than 40 percent.'], ['Red', 'less than 15 percent.']], act: ['test', 'glasses'] },
    { before: { settings: 'usage' }, at: '.settings-content', title: 'All your limits in one place', text: 'Here you see how much of each plan is used, and when it starts again. Claude Code tells its numbers after its first answer.', act: ['read', 'glasses'] },
    { ...inside('models', 'work-limits'), film: 'relay', title: 'When a plan is used up', text: 'Another AI can go on in the same files, with everything it needs to know. You choose what happens in Work.', points: [['Stop and ask me', 'nothing goes on by itself.'], ['Free models', 'the best free one takes over.'], ['My own order', 'you say who comes next.']], act: ['run'] },
    { before: { newChat: true }, at: '.model-chip', film: 'relay', title: 'Change the AI in the middle', text: 'You can do that yourself in any chat. I show you what the next one will be told. You can change it before it is sent.', act: ['deliver'] },
  ] },

  { id: 'free', name: 'Free models', sign: 10, covers: ['free'], stops: [
    { film: 'gifts', title: 'Good AI for nothing', text: 'Many services let you use some of their models for free. I connect them for you, so work costs nothing from your plans.', points: [['How it works', 'each service gives you a key, which is like a ticket. I keep it in OpenCode, the program that runs the free models.'], ['The catch', 'each service has a limit, for example so many questions a day.']], act: ['love'] },
    { ...inside('models', 'opencode-management'), title: 'First, OpenCode', text: 'Free models run through OpenCode, a free program. It has to be installed once.', steps: ['Open “Connection” here, and install OpenCode if it is missing.', 'Press “Connect OpenCode”.', 'Some free models work at once, without any key.'], act: ['build'] },
    { before: { settings: 'models', inside: 'free-models' }, at: '#free-models .free-part:nth-child(2) .free-part-head', title: 'Then press “Connect all”', text: 'I go through all free services with you, one after the other. You can skip any of them.', steps: ['I open the page of the service in your browser.', 'You sign in there and make a key. I say what to press.', 'You copy the key and paste it here.', 'I check that it works, and go on to the next one.'], act: ['plan'] },
    { ...inside('models', 'free-models'), title: 'Which services are there?', text: 'You do not need all of them. Two or three are a good start, and more of them last longer.', points: [['OpenRouter', 'the easiest. Say yes in the browser, and there is nothing to copy.'], ['Z.ai, Groq, Cloudflare', 'say that they do not learn from your words.'], ['Groq', 'very fast, but only for small steps.'], ['NVIDIA, Google, Kilo', 'more models. Some of them may learn from you.']], act: ['read'] },
    { ...inside('models', 'free-models'), title: 'Who may learn from your words?', text: 'Some free services train their AI with what you write. Each one has a label here, and the switch beside it turns it off.', points: [['Private', 'says that it does not learn from you.'], ['May learn from it', 'do not use it for private things.'], ['New projects', 'start private. You allow the others yourself.']], act: ['salute', 'detective'] },
    { before: { settings: 'models', inside: 'free-models' }, at: '#free-models .free-part:first-child', title: 'A model on your own computer', text: 'With Ollama or LM Studio, the AI runs right here. It is private and has no limit. How good and how fast it is depends on your graphics card.', steps: ['Press “Get Ollama” and install it.', 'Download a model there that fits your computer.', 'Press “Check again” here. I find it by myself.'], act: ['build', 'helmet'] },
    { film: 'relay', title: 'When a free limit is reached', text: 'That service rests, and the next one goes on in the same place. When its limit starts again, it comes back.', act: ['run'] },
    { ...inside('models', 'free-models'), title: 'I keep an eye on them', text: 'Free offers change often. I look each day whether a model is still free, and stop using it when it is not.', points: [['Keys that end', 'I remind you 7 days before, and 1 day before.'], ['“Are they still free?”', 'looks at once.']], act: ['test', 'detective'] },
  ] },

  { id: 'talk', name: 'Ask and talk', sign: 0, covers: ['chat', 'together', 'side-chat', 'voice-typing'], stops: [
    { before: { newChat: true }, at: BOX, film: 'ask', title: 'Talk to me here', text: 'Write what you want in your own words. Enter sends it, and Shift + Enter makes a new line.', act: ['talk'] },
    { at: '.attachment-menu-container', title: 'Give me files and pictures', text: 'Press the plus, or drop files into the window. I read documents, pictures, tables and code.', points: [['How many', 'up to 50 files at once.'], ['How big', 'up to 100 MB each.']], act: ['deliver'] },
    { at: BOX, title: 'Or paste a link', text: 'Paste the link of a public post into your message, and I read it for you. I use no account for that.', points: [['Where', 'X, LinkedIn, Instagram, YouTube, TikTok and ordinary pages.'], ['How many', 'two links in one message.'], ['Not', 'private posts, or what a site shows only after a sign-in.']], act: ['read', 'glasses'] },
    { at: '.voice-button', title: 'Or just speak', text: 'Press the microphone or Ctrl + Shift + M, and your words appear in the box.', act: ['sing'] },
    { ...inside('general', 'voice-typing'), title: 'Set up your voice', text: 'Choose once who writes down what you say.', points: [['This computer', 'private, English only. One download of 661 MB.'], ['Online', 'about 100 languages, free, nothing to download. Your voice goes to that service while you speak.']], act: ['sing', 'headphones'] },
    { live: 'answer', title: 'Answers you can touch', text: 'Some answers have sliders, graphs, tables or a small quiz. Move a slider here.', act: ['write', 'graduate'] },
    { before: { newChat: true }, at: button('Call an agent'), film: 'team', title: 'Ask several at once', text: 'Type @ and a name, such as @Codex or @Claude, and give each one a task. They answer side by side, so that you can compare.', points: [['How many', 'up to four in one message.'], ['In Work', 'each has its own copy of your project. You choose whose changes you take.']], act: ['yay'] },
    { at: BOX, title: 'You do not have to wait', text: 'You can write the next message while an agent still works. Up to ten wait in line and go out by themselves. The square button stops the agent.', act: ['coffee'] },
    { at: button('Side chat'), title: 'A question on the side', text: 'Side Chat opens beside your chat with Ctrl + Shift + J. Ask something there without disturbing the work. It can only read.', points: [['Who answers', 'Codex or Claude Code. Free models cannot do this yet.']], act: ['think'] },
  ] },

  { id: 'order', name: 'Keep your chats', sign: 11, covers: ['folders', 'incognito'], stops: [
    { before: { newChat: true }, at: '.sidebar-scroll', film: 'tidy', title: 'Your chats stay here', text: 'Put them into folders, and pin the important ones to the top. You can also drag a chat into a folder.', act: ['deliver'] },
    { at: '.sidebar-chat-row || .sidebar-scroll', title: 'Three dots for each chat', text: 'This menu belongs to one chat.', points: [['Rename, pin, move', 'keep it in order.'], ['Share', 'a copy that anybody can read.'], ['Collaborators', 'people who read along.'], ['Delete', 'removes it and its files.']], act: ['read'] },
    { at: '.sidebar button:has(.lucide-search) || .sidebar', title: 'Find anything again', text: 'Press Ctrl + K and type a word. I look through all your chats and projects.', act: ['test', 'detective'] },
    { at: '.chat-header-actions .menu-container', title: 'Take a chat with you', text: 'This menu saves the open chat as a file: Markdown for reading, JSON for programs.', act: ['deliver'] },
    { at: '.incognito-button', title: 'A chat that leaves no trace', text: 'This button opens a hidden chat. It is in no list, no memory and no diary. Close it, and I delete it.', points: [['Good to know', 'the AI that answers still gets your words.']], act: ['salute', 'detective'] },
  ] },

  { id: 'files', name: 'Work with your files', sign: 2, covers: ['work', 'workspace', 'projects', 'github', 'files'], stops: [
    { before: { newChat: true }, at: mode(2), press: mode(2), say: 'Press Work', title: 'From talking to doing', text: 'In Work, an agent can change files and run programs for you.', act: ['wave', 'helmet'] },
    { before: { press: mode(2) }, at: '.project-chip, .project-picker, form .project-control', title: 'Choose a folder', text: 'The agent works in this folder and nowhere else. Your files stay where they are.', act: ['deliver'] },
    { live: 'approve', film: 'approve', title: 'I ask before I change things', text: 'The agent wants to change a file. Try it: nothing real happens here.', act: ['ask', 'helmet'] },
    { ...inside('models', 'Approvals in Work mode'), title: 'How often should I ask?', text: 'You choose, and it counts for every agent. You can change it at any time.', points: [['Ask every time', 'each change and each command waits for you.'], ['Ask for commands', 'changes in the folder are made, most commands wait.'], ['Only serious things', 'deleting, installing, the internet and anything outside the folder always wait.']], act: ['salute'] },
    { before: { newChat: true, press: mode(2) }, at: '.tools-trigger', title: 'All tools in one window', text: 'They open right beside the chat. Drag the line between them to make one larger.', points: [['Files and editor', 'look at a file and change it yourself.'], ['Terminal', 'type commands.'], ['Browser', 'see the page that is being made.'], ['Git', 'see exactly what was changed.']], act: ['build'] },
    { before: { page: 'projects' }, at: '.heading-actions', title: 'Your projects', text: 'A project is a folder that I know. Its chats, its memory and its rules stay together.', points: [['Open project', 'a folder that you already have.'], ['New project', 'an empty one.']], act: ['plan'] },
    { before: { page: 'plugins', press: '.plugins-tabs button:nth-child(3)' }, at: '.plugins-view', title: 'GitHub, without commands', text: 'GitHub keeps your projects online, with every older version. Sign in once, and I can bring a project here, save versions and send them back. Nothing is sent before you say so.', act: ['deliver'] },
    { before: { newChat: true, press: mode(2) }, at: BOX, film: 'cut', title: 'Change films and sounds too', text: 'Ask for it in Work: make an MP4 smaller, join two songs, take the sound out of a film, or make it louder.', act: ['write', 'headphones'] },
  ] },

  { id: 'milo', name: 'Let me build it', sign: 3, covers: ['milo-mode'], stops: [
    { before: { newChat: true }, at: mode(3), press: mode(3), say: 'Press Milo', title: 'This is where I come in', text: 'For something big, such as a website or an app, I lead a whole team for you.', act: ['salute', 'crown'] },
    { before: { press: mode(3) }, at: '[aria-label="How Milo starts"]', film: 'build', title: 'I plan, they build, I check', text: 'You tell me the idea. I make a plan, give each step to a fitting AI and test the result myself. “Discuss first” shows you the plan before anything is built.', act: ['plan', 'glasses'] },
    { film: 'steps', title: 'One page of choices', text: 'Before we start, you answer a few things. I remember them for next time.', points: [['Folder', 'where it is built.'], ['Who works', 'only free models, your plans, or both together.'], ['Budget', 'how much of your week I may use. It starts at 15 percent.'], ['At once', 'up to three agents side by side.']], act: ['think'] },
    { film: 'build', title: 'What the plan looks like', text: 'It has up to 16 small steps. Each step says what is made, who makes it and how I check it. You can change all of it.', act: ['plan', 'glasses'] },
    { film: 'team', title: 'They work, you watch', text: 'You see each step on the stage and can close the window in the meantime. I go on, as long as I run.', points: [['Talk', 'tell me something new at any time. The work does not stop.'], ['Pause or stop', 'with the buttons at the top.'], ['One step', 'guide it, change its AI, or take it over.']], act: ['coffee'] },
    { film: 'guide', title: 'I do not just believe them', text: 'I run the checks myself. For a website I open it, press the buttons and look at it in two sizes. When something is wrong, it goes back.', points: [['Two tries', 'then I plan the step anew.'], ['Still wrong', 'then I ask you.']], act: ['test', 'detective'] },
    { film: 'party', title: 'Then it is yours', text: 'You get a summary, what is still open, and a button to try it. Say what you want to change, and the next round starts.', act: ['yay', 'crown'] },
  ] },

  { id: 'videos', name: 'Make a video', sign: 4, covers: ['video', 'look', 'edit-recording', 'material'], stops: [
    { before: { page: 'videos' }, at: '#video-idea', film: 'video', title: 'One line becomes a video', text: 'Tell me the idea, who it is for, and what has to be in it. I write, draw, speak and film it.', act: ['sing', 'beret'] },
    { at: '.videos-page .routine-models', title: 'How should it look?', text: 'Leave it all to me, or choose.', points: [['Pictures', 'flat, 3D, or anime people who speak.'], ['Shape', 'upright for Shorts and Reels, or wide.'], ['Length', 'from 20 to 90 seconds.'], ['Kind', 'explains something, tells a story, shows a product.']], act: ['write', 'beret'] },
    { film: 'steps', title: 'You say yes before I film', text: 'So you never wait long for the wrong film.', steps: ['I write the words. You read and change them.', 'I speak them, and draw one picture for each scene.', 'You look at the pictures and say yes.', 'I film it, and add music and captions.'], act: ['plan'] },
    { film: 'video', title: 'Change only one part', text: 'Open a finished video and say it in your words, such as “make the second scene darker”. Only that scene is made again.', act: ['write', 'beret'] },
    { before: { page: 'videos' }, at: '.video-learn-open', title: 'Teach me a look', text: 'Show me a film, a picture, a website or a public post that you like. I learn its colours, letters and speed, and use them for your own videos.', points: [['Good to know', 'I copy the style, never the film itself.']], act: ['read', 'glasses'] },
    { before: { press: '.video-ways button:nth-child(2)' }, at: '.video-ways, .videos-page .routine-new', film: 'cut', title: 'Or bring your own recording', text: 'I cut pauses and mistakes, add captions and make the sound clear. You look at what stays first. Your file is never changed.', points: [['Say it', '“Make a 60 second reel with captions.”'], ['Limits', 'up to 8 files or one hour, in English.']], act: ['write', 'headphones'] },
    { before: { newChat: true, press: mode(2) }, at: '.project-chip', title: 'A whole folder of clips', text: 'Choose a folder with your films, photos, music and logo in Work. Say what you want, and I make one film from it.', act: ['deliver'] },
    { ...inside('models', 'media'), title: 'What I need for videos', text: 'Two things have to be there once. The video page tells you when one is missing, and opens the right place.', points: [['FFmpeg', 'a free program that joins the film.'], ['A voice', 'one free download. Or your own ElevenLabs account.'], ['Blender', 'only for the finest 3D. Free too.']], act: ['build'] },
  ] },

  { id: 'media', name: 'Pictures and music', sign: 12, covers: ['picture', 'music', 'clip'], stops: [
    { ...inside('models', 'media'), film: 'studio', title: 'Pictures, songs, voices', text: 'Agents can make all of these for you. Here you connect what you want to use. Most of it is free.', act: ['write', 'beret'] },
    { before: { settings: 'models', inside: 'media' }, at: '#media .free-part', title: 'Set up pictures', text: 'Cloudflare makes about 90 pictures a day for nothing. When they are used up, the next service goes on.', steps: ['Press “Open Cloudflare” and make a free account.', 'Copy the key there.', 'Press “Connect” and paste it.'], points: [['On your computer', 'a picture model can also be downloaded here.']], act: ['plan'] },
    { before: { newChat: true, press: mode(2) }, at: BOX, title: 'Then just ask for it', text: 'In Work, write what you need. The file lands in your folder.', points: [['A picture', '“a logo of a loaf of bread, two colours”'], ['Music', '“calm piano, one minute”'], ['A voice', '“read this text aloud”'], ['A clip', '“waves at sunset, four seconds”. This one is slow.']], act: ['sing', 'headphones'] },
  ] },

  { id: 'routines', name: 'Things that repeat', sign: 13, covers: ['routines', 'posts'], stops: [
    { before: { page: 'routines' }, at: '#routine-wish', film: 'daily', title: 'Say it once', text: 'The news each morning, or a report every Friday. I do it on time, again and again, and tell you.', act: ['coffee'] },
    { at: '#routine-wish', title: 'How a routine starts', text: 'You try it before it runs by itself.', steps: ['Write what should happen, and when.', 'I ask two or three short questions.', 'You see the plan on one page, and can change it.', 'I do it once as a trial.', 'You like it? Then switch it on.'], act: ['plan', 'glasses'] },
    { at: '.routines-page .routine-models', title: 'Who does the work?', text: 'Free models are set at first, so a routine takes nothing from your plans. For private things, leave the switch below off.', act: ['think'] },
    { ...inside('general', 'Startup and defaults'), title: 'I have to be awake', text: 'A routine runs only while your computer is on and I am running. Leave “Keep running when closed” on: then I stay beside the clock.', points: [['Missed one?', 'you choose: later that day, or not at all.'], ['Results', 'are in your Documents, in the folder “Milo Routines”.']], act: ['sleep'] },
    { before: { page: 'routines' }, at: '.routines-page .skill-kinds', title: 'Posts for LinkedIn and X', text: 'I can also write posts for you, for example three times a week. Each one waits for you. It goes out only when you press the button.', act: ['write'] },
  ] },

  { id: 'skills', name: 'Skills', sign: 14, covers: ['skills'], stops: [
    { before: { page: 'skills' }, at: '.plugins-tabs', film: 'guide', title: 'A guide makes the work better', text: 'A skill is a guide for one kind of work, such as design or writing. An agent reads it first and then works better.', act: ['think', 'graduate'] },
    { at: '.plugins-tabs button:nth-child(3)', press: '.plugins-tabs button:nth-child(3)', say: 'Press Catalogue', title: 'I choose them myself', text: 'I have looked through more than a hundred skills and tools. For each job I take the one that fits, and never two that disagree.', act: ['read', 'glasses'] },
    { before: { press: '.plugins-tabs button:nth-child(2)' }, at: '.plugins-body', title: 'Find one yourself', text: 'Search for a kind of work. Read the skill, and keep it if you like it.', act: ['test', 'detective'] },
    { film: 'guide', title: 'Every new skill is checked', text: 'A bad guide could lead an agent to do harm. So I look at each one five times, and “not sure” means no.', points: [['Who', 'who made it, and how long it is known.'], ['What others say', 'results of security scanners.'], ['Each file', 'by fixed rules.'], ['Every word', 'an AI without any tools reads all of it.'], ['Later', 'a changed file is checked again.']], act: ['salute', 'detective'] },
    { before: { newChat: true, press: mode(2) }, at: '.composer-skills', title: 'Use one in a chat', text: 'This button adds skills to this chat, up to three. When I know a good one for your wish, I offer it here.', act: ['wave', 'graduate'] },
  ] },

  { id: 'plugins', name: 'Plugins', sign: 15, covers: ['plugins'], stops: [
    { before: { page: 'plugins', press: '.plugins-tabs button:nth-child(1)' }, at: '.plugins-tabs', film: 'cable', title: 'A plugin gives agents hands', text: 'With plugins, agents can use other programs, such as GitHub, Notion, Figma or a browser.', points: [['Skill or plugin?', 'a skill is knowledge. A plugin is a tool.']], act: ['juggle'] },
    { at: '.plugin-list .plugin-row:nth-child(2)', title: 'Add one', text: 'The list shows plugins that I have looked at.', steps: ['Press “Add” and sign in, if it asks for it.', 'Choose which agents may use it. At first, none may.', 'Switch it on in the chat where you need it.'], act: ['plan'] },
    { before: { newChat: true }, at: '.composer-plugin-button', title: 'On only where you want it', text: 'This button shows the plugins of this chat. Each time an agent wants to do something with one, you are asked first.', act: ['ask'] },
    { before: { page: 'plugins', press: '.plugins-tabs button:nth-child(4)' }, at: '.plugins-view', title: 'The other tabs', text: 'You need them only now and then.', points: [['Installed', 'what you have, and which agents may use it.'], ['Updates', 'new versions. They wait for your click.'], ['Packages, Custom', 'for plugins that are not in my list.'], ['Diagnostics', 'helps when one does not work.']], act: ['test'] },
  ] },

  { id: 'brain', name: 'Your second brain', sign: 5, covers: ['brain'], stops: [
    { before: { page: 'brain' }, at: '.brain-view, .brain.is-empty .empty-state', title: 'Everything you know, as a sky', text: 'Each light is one of your notes from Obsidian, a free program for notes. Click a subject to fly into it.', act: ['love'] },
    { ...inside('memory', 'memory-vault'), title: 'Connect your notes', text: 'Your notes stay where they are, in your own folder.', steps: ['Install Obsidian, or take any folder with notes.', 'Choose that folder here.', 'Tick the folders that I may read.'], act: ['plan'] },
    { before: { page: 'brain' }, at: '.brain-dock', film: 'memory', title: 'Is it in my notes?', text: 'Type a word here, and the right notes light up. Click one to see what it is linked with, or open it in Obsidian.', act: ['read', 'glasses'] },
    { before: { page: 'brain' }, at: '.brain-bar', title: 'Eighteen skies', text: 'A galaxy, a tree of light, an ocean and more. Choose one here. “Options” changes what is shown.', act: ['yay'] },
    { film: 'house', title: 'Only you can see it', text: 'This picture gives nothing to any agent. A note that is marked private, or not marked at all, never goes to one.', act: ['salute', 'detective'] },
    { before: { page: 'brain', open: OPTIONS }, at: KNOW, film: 'cable', title: 'What agents may know', text: 'Agents can get short facts about how you work, such as “Wants small changes”. This is off until you switch it on, under “Options”.', points: [['The first 50', 'I ask you about each one.'], ['After that', 'harmless ones go without a question. One that may be private always waits for your yes.'], ['Look now and then', 'you can remove any fact. What an agent already got cannot be taken back.']], act: ['ask', 'detective'] },
  ] },

  { id: 'memory', name: 'What I remember', sign: 16, covers: ['memory', 'diary'], stops: [
    { before: { settings: 'memory' }, at: '.settings-content', film: 'notebook', title: 'You say it only once', text: 'I write down what matters, and the next agent reads it. You can read, change and delete every line here.', act: ['read', 'glasses'] },
    { ...inside('memory', 'memory-user'), title: 'About you', text: 'Tell me who you are and how you like things, such as “I study, explain it simply”. Every agent gets it. Do not write passwords here.', points: [['New lines', 'an agent can suggest one. It is kept only after your yes.']], act: ['write'] },
    { ...inside('memory', 'memory-main'), title: 'What helps everywhere', text: 'These lines go along into all projects. Agents add to them while they work.', points: [['Each project', 'also has its own memory: what was decided, what worked and what did not.']], act: ['read'] },
    { ...inside('memory', 'memory-recipes'), title: 'Keep what turned out well', text: 'Do you like a result? Choose “Keep as a recipe” in the menu of the chat. The next similar thing is made the same way.', act: ['love'] },
    { before: { settings: 'memory', inside: 'memory-vault' }, at: '#memory-vault .memory-part:nth-of-type(3) || #memory-vault', film: 'notebook', title: 'A diary that writes itself', text: 'Each night I can write a page about your chats into your notes, and collect the subjects. Switch it on here.', points: [['Who writes it', 'only services that do not learn from your words.']], act: ['sleep'] },
  ] },

  { id: 'look', name: 'Make it yours', sign: 7, covers: ['appearance'], stops: [
    { before: { newChat: true }, at: '.day-night', press: '.day-night', say: 'Press it and watch', title: 'Day or night?', text: 'One button changes the whole window.', act: ['yay', 'shades'] },
    { before: { settings: 'appearance' }, at: '.look-chooser', title: 'Try it before you keep it', text: 'The small window plays each change first, also the way from day to night. “Use this look” keeps it, and “Undo” goes back.', points: [['Dark, Light', 'the two you know.'], ['True Black', 'for the darkest night.'], ['System', 'follows Windows.']], act: ['write', 'beret'] },
    { at: '#theme-kind || #theme-palette', title: 'Choose your colours', text: 'There are more than 160 palettes in two lists, and I change colour with them.', points: [['Colours', 'first the kind, such as one tone, two tones or three tones.'], ['Palette', 'then one of that kind. Its search looks through all of them.']], act: ['juggle'] },
    { at: '#moving-way', title: 'A background that lives', text: 'Fine dots move behind everything: stars, sea, candle light and 66 more. They hold still while you type.', act: ['love'] },
    { at: '#light-dark', title: 'How day becomes night', text: 'Choose how the change runs over the window, in seven ways.', act: ['yay'] },
    { ...inside('appearance', 'moving-background'), title: 'More calm, or more life', text: 'Here you set how strong, how fine and how fast the dots are. The first switch turns them off.', act: ['coffee'] },
    { ...inside('appearance', 'accent-colours'), title: 'Your very own colours', text: 'Pick one, two or three colours yourself. I choose the colour of the letters, so that you can always read them.', act: ['write', 'beret'] },
    { ...inside('appearance', 'typography'), title: 'Letters you like to read', text: 'Each part of Milo can have its own font: the buttons, the chat, the code.', act: ['read', 'glasses'] },
    { ...inside('appearance', 'glass-motion'), title: 'Less movement', text: 'Is it too much? Here you make panels see-through or plain, and turn movement down. “Milo mode” changes my landscape.', act: ['sleep'] },
    { ...inside('general', 'Interface'), title: 'Larger or smaller', text: 'Make everything larger here, or with Ctrl and the plus key. The side with your chats can also be narrow.', act: ['test'] },
  ] },

  { id: 'home', name: 'Your start page', sign: 17, stops: [
    { before: { newChat: true }, at: '.home-widget-actions button:nth-child(2)', title: 'Put what you need here', text: 'Small cards on the start page show you things at a glance.', points: [['GitHub', 'your activity and projects.'], ['Projects', 'go on where you stopped.'], ['Usage', 'what your plans have left.'], ['Agents', 'who is working now.']], act: ['coffee'] },
    { at: button('Workspace hub'), title: 'See everything at once', text: 'The hub shows all that is open: chats, agents and files. Ctrl + Shift + B opens it.', act: ['plan'] },
  ] },

  { id: 'phone', name: 'Take me with you', sign: 8, covers: ['phone'], stops: [
    { before: { settings: 'phone' }, at: '#phone-access', film: 'pocket', title: 'Me, in your pocket', text: 'The same chats and projects on your Android phone. Your computer does the work, so leave it on.', act: ['wave'] },
    { at: '.phone-add || #phone-access', title: 'Connect your phone', text: 'It takes about a minute, in the same Wi-Fi.', steps: ['Install the Android app of Milo on the phone.', 'Switch on “Phone access” here, and press “Show the code”.', 'Scan the code with the app.', 'Both show six digits. Are they the same? Then say yes here.'], points: [['Safe', 'everything between the two is encrypted.']], act: ['plan'] },
    { at: '#phone-access', title: 'Also away from home', text: 'With your own free Cloudflare account it works anywhere. This page leads you through it once the phone is connected.', act: ['run'] },
    { film: 'approve', title: 'What the phone can do', text: 'Almost everything. Ask, say yes to agents, start a project, get your files, and change my settings.', points: [['Lock', 'it can ask for your fingerprint before a yes.'], ['Home screen', 'my widgets stand there too.']], act: ['yay'] },
  ] },

  { id: 'share', name: 'Share with others', sign: 18, covers: ['share-link', 'sharing'], stops: [
    { before: { settings: 'sharing' }, at: '#sharing', film: 'share', title: 'Show somebody a chat', text: '“Share” makes a copy that anybody can read in a browser, without Milo. It shows only what was there when you made it.', points: [['A file', 'works at once. Send it as you like.'], ['A link', 'needs your own free Cloudflare account. You can switch it off again.']], act: ['salute'] },
    { at: '#sharing', film: 'team', title: 'Work with friends', text: '“Collaborators” are people who have Milo too. They read along, and new messages reach them. To go on, they make a chat of their own.', steps: ['Open the menu of a chat, a folder or a project.', 'Choose “Collaborators” and make a link.', 'Send it to your friend.'], points: [['Files', 'go along only if you switch that on.'], ['Who pays', 'each one uses their own AI.']], act: ['wave'] },
  ] },

  { id: 'safe', name: 'Notices and safety', sign: 19, covers: ['notifications', 'data'], stops: [
    { before: { settings: 'notifications' }, at: '#notifications', film: 'bell', title: 'I call you when it matters', text: 'For each kind of news, choose the computer, the phone or both. In the quiet hours I make no sound.', act: ['salute'] },
    { ...inside('general', 'Startup and defaults'), title: 'Closed, but still working', text: 'When you close the window, agents go on with their work. I stay beside the clock, where you can also quit me.', act: ['coffee'] },
    { ...inside('general', 'Updates'), title: 'New versions', text: 'I tell you when there is a new one. Nothing is downloaded or installed without your click.', act: ['yay'] },
    { ...inside('privacy', 'Local data'), title: 'Where your things are', text: 'All of it is in one folder on this computer. Here you open it and see how much room it takes.', act: ['deliver'] },
    { ...inside('privacy', 'Privacy and export'), title: 'What leaves this computer', text: 'This page says it exactly. Passwords stay with each AI’s own program, and keys are locked by Windows.', act: ['salute', 'detective'] },
    { ...inside('general', 'keyboard-shortcuts'), title: 'Faster with keys', text: 'Four are enough to start with. All the others are in this list.', points: [['Ctrl + N', 'new chat'], ['Ctrl + K', 'search'], ['Ctrl + Shift + M', 'speak'], ['Ctrl + ,', 'settings']], act: ['run'] },
    { before: { settings: 'advanced' }, at: '.settings-content', title: 'When something is wrong', text: 'Diagnostics shows what happened, without your texts or keys. You can copy it and send it with a report.', act: ['test', 'helmet'] },
    { before: { settings: 'general' }, at: '.settings-find', title: 'You don’t have to remember all this', text: 'Type a word here, and the right setting opens. Or press “Ask Milo how” on the start page.', act: ['wave'] },
  ] },
];

const BAR = (n: number) => `.phone-bar button:nth-child(${n})`;
const MENU = '.icon-button[aria-label="Open menu"]';
const there = (section: string, page?: string): Pick<Stop, 'before' | 'at'> => ({ before: { page: 'computer', settings: section, inside: page }, at: page ? `[data-page="${page}"].is-open` : '.settings-content' });
export const PHONE: Chapter[] = [
  { id: 'link', name: 'How we are connected', sign: 9, covers: ['phone'], stops: [
    { before: { page: 'start' }, at: '.phone-host', film: 'pocket', title: 'I work at home', text: 'The work happens on your computer, so leave it on with Milo open. Green means we are connected.', act: ['wave'] },
    { before: { page: 'settings' }, at: '.control-group', title: 'Connect your computer', text: 'Once is enough, in the same Wi-Fi.', steps: ['On the computer: Settings, Phone, “Show the code”.', 'Here: “Connect your computer”, and scan the code.', 'Compare the six digits, and say yes on the computer.'], act: ['plan'] },
    { at: '.control-group', title: 'Also away from home', text: 'Open “Away from home” here. With your own free Cloudflare account, we stay connected anywhere. Nobody in between can read it.', act: ['run'] },
    { film: 'house', title: 'When the computer is off', text: 'You can still read the chats that you opened here before. New answers come when the computer is back.', act: ['sleep'] },
  ] },
  { id: 'hello', name: 'Ask and talk', sign: 0, covers: ['chat', 'voice-typing', 'together', 'switch'], stops: [
    { before: { page: 'start' }, at: BOX, film: 'ask', title: 'Talk to me here', text: 'Write what you want in your own words, and tap the arrow.', act: ['talk'] },
    { at: '.attachment-menu-container', title: 'Photos and files', text: 'Tap the plus to take a photo, or to add a file from your phone. You can also paste the link of a public post.', act: ['deliver'] },
    { at: '.voice-button', title: 'Or just speak', text: 'Tap the microphone, and your words appear in the box.', act: ['sing', 'headphones'] },
    { at: BOX, title: 'Who answers?', text: 'Tap the box to open it. The sign in it shows the AI. Tap the sign to take another one, also in the middle of a chat. The rings show how much is left.', points: [['@', 'type it to ask several at once.']], act: ['think', 'glasses'] },
    { live: 'answer', title: 'Answers you can touch', text: 'Some answers have sliders, graphs or a quiz. Move a slider here.', act: ['write', 'graduate'] },
  ] },
  { id: 'chats', name: 'Your chats', sign: 11, covers: ['folders', 'incognito', 'share-link', 'sharing'], stops: [
    { before: { page: 'start' }, at: MENU, press: MENU, film: 'swipe', say: 'Tap the lit button', title: 'Where are my chats?', text: 'All chats from your computer are in this menu. You can also swipe to the right.', act: ['ask'] },
    { before: { menu: true }, at: '.phone-drawer', title: 'The same chats, everywhere', text: 'Start on the computer, go on here. Hold a chat to pin it, move it or share it.', act: ['read'] },
    { before: { menu: true }, at: '.phone-drawer .incognito-button', title: 'A chat that leaves no trace', text: 'This button opens a hidden chat. Close it, and I delete it.', act: ['salute', 'detective'] },
  ] },
  { id: 'yes', name: 'Say yes from anywhere', sign: 2, covers: ['work', 'notifications'], stops: [
    { before: { page: 'start' }, at: mode(2), title: 'Work on your files from here', text: 'In Work, an agent changes files on your computer. Choose the folder in the box below.', act: ['build', 'helmet'] },
    { live: 'approve', film: 'approve', title: 'I ask, you tap', text: 'When an agent at home wants to change a file, the question comes to you. Try it: nothing real happens.', act: ['ask', 'helmet'] },
    { ...there('notifications'), film: 'bell', title: 'I call you when it matters', text: 'For each kind of news, choose the computer, the phone or both. Your phone looks for news about every half hour while Milo is closed.', act: ['salute'] },
    { before: { page: 'settings' }, at: '.control-group:has([aria-label="Ask before I approve"]) || .phone-ways', title: 'Lock the important things', text: 'Switch on “Ask before I approve” in these settings. Then the phone wants your fingerprint before a yes is sent.', act: ['salute', 'detective'] },
  ] },
  { id: 'milo', name: 'Let me build it', sign: 3, covers: ['milo-mode'], stops: [
    { before: { page: 'start' }, at: BAR(3), press: BAR(3), say: 'Tap Milo', title: 'Start something big', text: 'A website, an app, a report: I lead a whole team on your computer.', act: ['salute', 'crown'] },
    { before: { page: 'milo' }, film: 'build', title: 'I plan, they build, I check', text: 'You read the plan and say yes. I tell you when it is ready.', points: [['Discuss first', 'I ask you questions, then you see the plan.'], ['Quick', 'I start at once.']], act: ['plan', 'glasses'] },
    { film: 'team', title: 'Watch and steer', text: 'See each step, talk to me, pause it or stop it. You can put the phone away: the work goes on at home.', act: ['coffee'] },
  ] },
  { id: 'files', name: 'Your files', sign: 6, covers: ['projects', 'files'], stops: [
    { before: { page: 'files' }, at: '.phone-scroll', title: 'What we made, with you', text: 'The newest files from your computer. Tap one to open it, save it or send it to somebody.', points: [['Newest', 'what was made last.'], ['Projects', 'all files, folder by folder.']], act: ['deliver'] },
  ] },
  { id: 'home', name: 'Your start page', sign: 17, stops: [
    { before: { page: 'home' }, at: '.phone-widgets', title: 'Your day on one page', text: 'Tap “Add widgets” and choose: GitHub, projects, usage or agents.', act: ['coffee'] },
    { film: 'pocket', title: 'Also on your home screen', text: 'My widgets can stand beside your other apps.', steps: ['Hold an empty place on your phone’s home screen.', 'Choose Widgets, then Milo.', 'Drag the one you like to its place.'], act: ['yay'] },
    { before: { page: 'home' }, at: '.phone-widgets', title: 'Other colours for GitHub', text: 'The GitHub widget can have its own colours, whatever the app looks like.', steps: ['Tap “Add widgets” or “Arrange widgets”.', 'Go to “Colours of the GitHub widget”.', 'Choose a palette, and dark or light. A small picture shows it.'], act: ['write', 'beret'] },
  ] },
  { id: 'more', name: 'Videos and routines', sign: 4, covers: ['video', 'look', 'edit-recording', 'routines', 'posts'], stops: [
    { before: { page: 'videos' }, at: '#video-idea', film: 'video', title: 'One line becomes a video', text: 'Tell me the idea. You read the words and look at the pictures, and then I film it on your computer.', act: ['sing', 'beret'] },
    { at: '.video-ways', film: 'cut', title: 'Or your own recording', text: 'I cut pauses and mistakes, and add captions. Your file stays as it is.', act: ['write', 'headphones'] },
    { before: { page: 'routines' }, at: '.routine-new', film: 'daily', title: 'Things that repeat', text: 'The news each morning, or a report every Friday. Say it once, try it, and switch it on.', act: ['coffee'] },
  ] },
  { id: 'teach', name: 'Skills and plugins', sign: 14, covers: ['skills', 'plugins'], stops: [
    { before: { page: 'skills' }, at: '.plugins-tabs', film: 'guide', title: 'A guide makes the work better', text: 'A skill is a guide for one kind of work. I choose fitting ones myself, and check each new one first.', act: ['think', 'graduate'] },
    { before: { page: 'plugins' }, at: '.plugins-tabs', film: 'cable', title: 'A plugin gives agents hands', text: 'GitHub, Notion, Figma and more. Each use asks you first.', act: ['juggle'] },
  ] },
  { id: 'brain', name: 'Notes and memory', sign: 5, covers: ['brain', 'memory', 'diary'], stops: [
    { before: { page: 'brain' }, at: '.brain-view, .brain.is-empty .empty-state', title: 'Everything you know, as a sky', text: 'Each light is one of your notes from Obsidian. Tap a subject to fly into it. Only you can see this.', act: ['love'] },
    { at: '.brain-dock || .brain', title: 'Is it in my notes?', text: 'Type a word, and the right notes light up. Below you choose one of eighteen skies.', act: ['read', 'glasses'] },
    { ...there('memory'), film: 'notebook', title: 'What I remember', text: 'What you told me about yourself, and what we learned in each project. You can change or delete every line.', act: ['read'] },
  ] },
  { id: 'computer', name: 'Free models and limits', sign: 10, covers: ['free', 'accounts', 'usage', 'data'], stops: [
    { ...there('models', 'free-models'), film: 'gifts', title: 'Good AI for nothing', text: 'Connect free services here or on the computer. “Connect all” goes through them with you.', points: [['Private', 'says that it does not learn from you.'], ['May learn from it', 'not for private things.']], act: ['love'] },
    { ...there('usage'), title: 'How much is left?', text: 'Here you see each plan, how much is used, and when it starts again.', act: ['test', 'glasses'] },
    { before: { page: 'settings' }, at: '.phone-ways', title: 'All settings of your computer', text: 'You can change them from here too, if the computer allows it. The phone asks for your fingerprint first.', act: ['plan'] },
  ] },
  { id: 'look', name: 'Make it yours', sign: 7, covers: ['appearance'], stops: [
    { before: { page: 'start' }, at: '.day-night', press: '.day-night', say: 'Tap it and watch', title: 'Day or night?', text: 'One button changes everything.', act: ['yay', 'shades'] },
    { before: { page: 'computer', settings: 'appearance' }, at: '.look-chooser', title: 'Try it before you keep it', text: 'Choose the kind of colours, a palette, a moving background, and how day becomes night. The small window plays it first. “Use this look” keeps it.', act: ['write', 'beret'] },
  ] },
];

/** The short way: one look at each thing. It uses the same stops, without their steps and choices. */
const pick = (from: Chapter[], id: string, name: string, sign: number, titles: string[]): Chapter => ({
  id: `short-${id}`, name, sign,
  stops: titles.map((t) => {
    const { steps: _steps, points: _points, ...stop } = from.flatMap((c) => c.stops).find((s) => s.title === t)!;
    return stop;
  }),
});
export const SHORT_DESKTOP: Chapter[] = [
  pick(DESKTOP, 'hello', 'Say hello', 0, ['I lead, the AIs work', 'Talk to me here', 'Answers you can touch', 'Your chats stay here']),
  pick(DESKTOP, 'helpers', 'Choose who answers', 1, ['Who should answer?', 'Use what you have', 'Good AI for nothing', 'Two rings show what is left']),
  pick(DESKTOP, 'do', 'Get things done', 3, ['From talking to doing', 'I ask before I change things', 'This is where I come in', 'I plan, they build, I check']),
  pick(DESKTOP, 'make', 'Make and repeat', 4, ['One line becomes a video', 'Say it once', 'A guide makes the work better', 'A plugin gives agents hands']),
  pick(DESKTOP, 'yours', 'Make me yours', 7, ['Everything you know, as a sky', 'You say it only once', 'Day or night?', 'Me, in your pocket']),
];
export const SHORT_PHONE: Chapter[] = [
  pick(PHONE, 'hello', 'Say hello', 0, ['I work at home', 'Talk to me here', 'Where are my chats?', 'The same chats, everywhere']),
  pick(PHONE, 'do', 'Get things done', 3, ['I ask, you tap', 'Start something big', 'I plan, they build, I check', 'What we made, with you']),
  pick(PHONE, 'yours', 'And much more', 7, ['One line becomes a video', 'Good AI for nothing', 'Day or night?']),
];

/** The answer that can be touched. It is written as a model writes it, so Milo's own parts draw it. */
export const TOUCH = ['```milo-example', JSON.stringify({
  title: 'What a little saving becomes',
  inputs: [{ id: 'm', label: 'Saved each month', value: 50, min: 10, max: 300, step: 10, unit: '€' }, { id: 'n', label: 'Years', value: 10, min: 1, max: 30, step: 1 }],
  results: [{ id: 'P', label: 'Paid in', formula: 'm*12*n', unit: '€', digits: 0 }, { id: 'V', label: 'With 5% a year', formula: 'm*((1+0.05/12)^(12*n)-1)/(0.05/12)', unit: '€', digits: 0 }],
  chart: { x: { label: 'Years', from: 0, to: 30 }, y: { label: '€' }, lines: [{ label: 'With 5% a year', formula: 'm*((1+0.05/12)^(12*x)-1)/(0.05/12)' }, { label: 'Paid in', formula: 'm*12*x' }] },
}), '```'].join('\n');
