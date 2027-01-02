/**
 * What Milo can do, one card for each thing. “Ask Milo” answers only from these cards, so a feature without a card does not exist
 * for it. Change the card together with the feature: a test fails when a page, a setting or a tool has none, or a card names
 * something that is gone.
 */
export type GuidePage = 'chats' | 'projects' | 'workspace' | 'agents' | 'plugins' | 'skills' | 'routines' | 'videos' | 'brain';
/** What the button does. It opens something and fills in the user's words. It never starts work. */
export type GuideGo =
  | { chat: 'milo' | 'work' | 'chat' }
  | { page: GuidePage }
  | { videos: 'make' | 'edit' }
  | { settings: string; target?: string }
  | { incognito: true }
  | { tour: true };
/** What something needs. Milo looks at each of them itself. */
export const GUIDE_NEEDS = {
  agent: 'Codex or Claude Code signed in', free: 'a free model connected', any: 'Codex, Claude Code or a free model', ffmpeg: 'FFmpeg', listen: 'the download for voice typing', voice: 'the download for the voice',
  blender: 'Blender', pictures: 'a service or download for pictures', music: 'the download for music', film: 'a service or download for filmed clips', github: 'a GitHub sign-in', phone: 'the phone app, paired', vault: 'a folder of notes that is chosen in Settings',
} as const;
export type GuideNeed = keyof typeof GUIDE_NEEDS;
export type GuideCard = {
  id: string;
  name: string;
  /** What it is for, in one or two sentences. */
  what: string;
  /** Words people use for it, for finding the card. */
  words: string;
  /** When something else is better. */
  not?: string;
  needs?: GuideNeed[];
  /** Makes it better, but it goes without. */
  better?: GuideNeed[];
  where: string;
  go: GuideGo;
  limits?: string;
  /** What it takes from a paid plan. `none`: nothing. `choice`: only if the user picks Codex or Claude. */
  uses: 'none' | 'choice' | 'plan';
  /** Whether it was used for real, and not only in tests with stand-ins. */
  tried: 'yes' | 'partly' | 'no';
  /** The settings (labels in the settings list) and tools that this card stands for. */
  covers?: string[];
};

export const GUIDE: GuideCard[] = [
  { id: 'milo-mode', name: 'Milo mode', what: 'Builds a whole project from a description: a website, an app, a script or a document. Several models share the steps, and Milo checks and tests the result himself.', words: 'build make create website web page landing app application program game tool project shop portfolio dashboard prototype script automate code from scratch slides presentation report document', not: 'For one small change or a question, a conversation is quicker.', needs: ['any'], better: ['agent'], where: 'New chat, then Milo', go: { chat: 'milo' }, limits: 'One project at a time. Up to 16 steps in a plan.', uses: 'choice', tried: 'yes', covers: ['Jev (optional)'] },
  { id: 'work', name: 'Work mode', what: 'One agent works in the files of a project: repairs, changes, new parts, tests. It asks before anything serious.', words: 'fix bug error repair change edit file code refactor add feature test run command project folder repository existing', not: 'For something large and new, Milo mode plans it and checks it.', needs: ['any'], where: 'New chat, then Work', go: { chat: 'work' }, uses: 'choice', tried: 'yes', covers: ['Approvals in Work mode', 'Permission rules'] },
  { id: 'chat', name: 'A conversation', what: 'Questions, explanations, texts and ideas. Files can be attached, and nothing on the computer is changed.', words: 'question ask explain write text email letter translate summarise summarize idea learn homework read pdf file attach document study help advice', needs: ['any'], where: 'New chat', go: { chat: 'chat' }, uses: 'choice', tried: 'yes', covers: ['Send with Enter'] },
  { id: 'incognito', name: 'Incognito', what: 'A conversation that is not kept: no list, no memory, no diary. Closing it deletes it.', words: 'incognito private secret hidden not saved delete conversation nobody see trace', not: 'The service that answers still gets your words.', needs: ['any'], where: 'The round button beside New chat', go: { incognito: true }, limits: 'One at a time, and not for Milo mode.', uses: 'choice', tried: 'no' },
  { id: 'together', name: 'Several agents at once', what: 'Write @Codex, @Claude or @Free in one message to give each a task, and see their answers side by side.', words: 'compare several agents models together same time parallel team second opinion side by side at mention', needs: ['any'], better: ['agent'], where: 'In the message box, type @', go: { chat: 'chat' }, limits: 'Up to four in one message.', uses: 'choice', tried: 'partly' },
  { id: 'side-chat', name: 'Side Chat', what: 'A second conversation beside the main one, for a question that should not disturb it.', words: 'side chat second question beside without disturbing', needs: ['agent'], where: 'In a conversation, Ctrl+Shift+J', go: { chat: 'chat' }, limits: 'It only reads. Free models of OpenCode do not work there.', uses: 'plan', tried: 'partly' },
  { id: 'switch', name: 'Change the agent in a conversation', what: 'Another agent or account goes on where the last one stopped, with everything it needs to know.', words: 'switch change agent account model handoff continue limit reached other', needs: ['any'], where: 'The model’s name in the message box', go: { chat: 'chat' }, uses: 'choice', tried: 'partly', covers: ['When a limit is reached'] },
  { id: 'video', name: 'Make a video', what: 'Milo writes, draws, speaks and films a short video from an idea, flat, in 3D or with anime people who speak the words, with music and captions. You check the words and the pictures first.', words: 'video make create explain explainer film reel short shorts youtube instagram animation animated 3d cartoon anime character story voice narration advert promo', not: 'For a film you recorded, choose Edit my recording.', needs: ['any', 'ffmpeg'], better: ['voice', 'listen', 'blender'], where: 'Videos, then Make a video', go: { videos: 'make' }, limits: '10 to 90 seconds. No filmed people, no real places.', uses: 'choice', tried: 'yes' },
  { id: 'look', name: 'Learn a look for videos', what: 'From a film, a picture, a website or a description, Milo keeps colours, letters, movement and tempo as a look for your videos.', words: 'style look learn copy brand colours same like this video reference teach design', needs: ['any'], where: 'Videos, then Learn a look', go: { videos: 'make' }, limits: 'The picture or film itself is not used in the video.', uses: 'choice', tried: 'no' },
  { id: 'edit-recording', name: 'Edit my recording', what: 'Cuts a film or a sound of yours: pauses, mistakes, a short reel, captions, titles, cleaner sound. Your file stays as it is.', words: 'edit cut trim my video recording talk podcast lecture reel short clip pauses mistakes silence captions subtitles zoom phone footage highlights', not: 'For a film from nothing but an idea, choose Make a video.', needs: ['ffmpeg'], better: ['listen', 'free'], where: 'Videos, then Edit my recording', go: { videos: 'edit' }, limits: 'It cuts and writes. It adds no effects to faces and removes no people.', uses: 'choice', tried: 'partly' },
  { id: 'material', name: 'Use a folder with your own material', what: 'Milo looks at every film, photo and sound in a folder, hears what is said, and makes a film from them, with captions, music and your logo. Your files stay as they are.', words: 'folder assets material clips photos pictures logo music footage raw files build everything from my own reel ad together combine collection', not: 'To cut one recording by what is said, choose Edit my recording.', needs: ['any', 'ffmpeg'], where: 'New chat with that folder, then Work or Milo mode', go: { chat: 'work' }, limits: 'It understands spoken English only.', uses: 'choice', tried: 'partly', covers: ['make_film'] },
  { id: 'files', name: 'Change a sound or film file', what: 'Converts, joins, mixes, cuts one part, adds sound or changes the loudness of a file in a project.', words: 'convert mp3 mp4 wav join merge mix audio sound loud volume extract compress format file', not: 'To cut by what is said, choose Edit my recording.', needs: ['any', 'ffmpeg'], where: 'New chat, then Work', go: { chat: 'work' }, uses: 'choice', tried: 'partly', covers: ['edit_media'] },
  { id: 'picture', name: 'Make a picture', what: 'An agent makes pictures in a conversation or a project.', words: 'picture image photo draw illustration logo icon poster generate wallpaper art', needs: ['any', 'pictures'], where: 'New chat, then Work', go: { chat: 'work' }, limits: 'Writing inside pictures often goes wrong.', uses: 'choice', tried: 'yes', covers: ['make_picture', 'Pictures, voice and video'] },
  { id: 'music', name: 'Make music and sounds', what: 'Songs, background music, spoken words and sound effects, made on this computer.', words: 'music song beat melody sound effect voice speak read aloud speech audio generate background', needs: ['any', 'music'], where: 'New chat, then Work', go: { chat: 'work' }, uses: 'choice', tried: 'partly', covers: ['make_sound', 'make_music', 'make_effect'] },
  { id: 'clip', name: 'Make a filmed clip', what: 'A few seconds of film that look real, from a description or a picture.', words: 'realistic real filmed clip ai video generate scene people nature footage text to video', not: 'For something that explains or tells, Make a video is better.', needs: ['any', 'film'], where: 'New chat, then Work', go: { chat: 'work' }, limits: 'A few seconds, and slow on this computer.', uses: 'choice', tried: 'partly', covers: ['make_video'] },
  { id: 'routines', name: 'Routines', what: 'Work that repeats: each day, each week, or when something changes. Milo does it and tells you.', words: 'every day daily weekly morning repeat schedule automatic regularly remind reminder watch check news later timer', needs: ['any'], where: 'Routines', go: { page: 'routines' }, limits: 'Only while Milo runs. It can run in the background.', uses: 'choice', tried: 'partly', covers: ['Keep running when closed'] },
  { id: 'posts', name: 'Posts for LinkedIn and X', what: 'Milo writes a post, and it goes out only after you press the button.', words: 'post linkedin twitter x social media publish write share tweet', needs: ['any'], where: 'Routines', go: { page: 'routines' }, limits: 'Not Instagram, YouTube or Facebook.', uses: 'choice', tried: 'no' },
  { id: 'projects', name: 'Projects', what: 'Opens a folder of yours, so that conversations and agents know its files.', words: 'project open folder files directory import existing workspace', where: 'Projects', go: { page: 'projects' }, uses: 'none', tried: 'yes', covers: ['Project intelligence'] },
  { id: 'workspace', name: 'Editor, terminal, browser and Git', what: 'Tools beside the conversation: an editor for files, a terminal, a small browser for your page, and Git.', words: 'editor terminal powershell browser preview git diff files tools shell commit see page', where: 'Projects, then Open workspace', go: { page: 'workspace' }, uses: 'none', tried: 'yes', covers: ['Editor font size', 'Terminal font size', 'Wrap editor lines', 'Reset workspace layout', 'Browser and Git', 'Open ordinary links', 'Restore browser pages', 'Default browser zoom'] },
  { id: 'github', name: 'GitHub', what: 'Brings a repository to this computer, saves versions, pushes and opens pull requests.', words: 'github repository clone push pull request commit version upload code publish online backup', needs: ['github'], where: 'Projects', go: { page: 'projects' }, uses: 'none', tried: 'partly' },
  { id: 'folders', name: 'Folders, pins and search', what: 'Keeps conversations in order: folders, pins, and a search over all of them.', words: 'organise organize find search conversation chat folder pin old sort tidy list export', where: 'The sidebar', go: { page: 'chats' }, uses: 'none', tried: 'yes', covers: ['Sidebar behavior'] },
  { id: 'brain', name: 'Second brain', what: 'A moving picture of all notes in your Obsidian vault, in eighteen designs: subjects, pages, days and chats, and the links between them. Only you see it.', words: 'second brain graph map notes obsidian vault picture galaxy nebula visual links subjects topics', needs: ['vault'], where: 'Second brain', go: { page: 'brain' }, limits: 'It shows titles and links. It gives agents nothing.', uses: 'none', tried: 'partly' },
  { id: 'skills', name: 'Skills', what: 'Guides that make agents better at one kind of work. Milo picks fitting ones by himself, and you can read and choose them.', words: 'skill guide better quality design catalogue learn method agents find', where: 'Skills', go: { page: 'skills' }, uses: 'none', tried: 'partly', covers: ['Skills'] },
  { id: 'plugins', name: 'Plugins', what: 'Tools for your agents: Figma, Notion, Linear, a browser, documentation and more.', words: 'plugin mcp connect notion figma linear slack google drive calendar gmail database tool extension server', where: 'Plugins', go: { page: 'plugins' }, limits: 'Each use of a tool asks you.', uses: 'none', tried: 'partly', covers: ['Plugins'] },
  { id: 'free', name: 'Free models', what: 'Connects free services, or a model on this computer, so that work costs nothing from your plans.', words: 'free model cost money cheap save plan limit groq cloudflare gemini openrouter nvidia ollama local offline key connect no internet private', where: 'Settings, AI & Agents', go: { settings: 'models', target: '#free-models' }, limits: 'Free services have daily limits. Some learn from what you write, and Milo says which.', uses: 'none', tried: 'yes', covers: ['Free models', 'OpenCode runtime', 'Inference providers', 'Model catalog', 'Model diagnostics'] },
  { id: 'accounts', name: 'Accounts', what: 'Signs in to Codex, Claude Code and others, also with several accounts.', words: 'account sign in login codex claude cursor second several connect api key logout', where: 'Settings, Account Management', go: { settings: 'accounts' }, limits: 'Up to eight accounts for Codex and Claude Code each.', uses: 'none', tried: 'yes', covers: ['Connections', 'Antigravity setup'] },
  { id: 'usage', name: 'Usage and limits', what: 'Shows how much of each plan is left and when it starts again.', words: 'usage limit left quota percent reset when week hours tokens how much plan remaining performance statistics', where: 'Settings, Usage & Limits', go: { settings: 'usage' }, uses: 'none', tried: 'yes', covers: ['Usage of your plans', 'Usage of a conversation', 'Performance'] },
  { id: 'voice-typing', name: 'Voice typing', what: 'You speak, and Milo writes it into the message box.', words: 'voice speak dictate microphone talk speech typing write language hindi telugu', where: 'Settings, General', go: { settings: 'general', target: '#voice-typing' }, limits: 'On this computer it understands English. Other languages go over a free service.', uses: 'none', tried: 'yes', covers: ['Voice typing'] },
  { id: 'phone', name: 'Milo on your phone', what: 'The same conversations and projects on an Android phone, while the computer is on.', words: 'phone mobile android app remote away outside pair qr code', needs: ['phone'], where: 'Settings, Phone', go: { settings: 'phone' }, limits: 'Android only. The computer does the work, so it has to run.', uses: 'none', tried: 'yes', covers: ['Milo on your phone'] },
  { id: 'share-link', name: 'Share', what: 'A link or a file with a copy of one chat, which anybody reads in a browser, without Milo.', words: 'share chat link send show friend public browser page read only file html without milo copy', where: 'The menu of the chat, then Share', go: { settings: 'sharing' }, limits: 'It shows the chat as it was when you shared it, until you bring it up to date. A link needs your own free Cloudflare account; a file needs nothing.', uses: 'none', tried: 'partly', covers: [] },
  { id: 'sharing', name: 'Collaborators', what: 'People with Milo read one of your chats, a folder or a project in their own Milo, and new messages reach them. They go on from it in a chat of their own, which all of you can read.', words: 'collaborate collaborators add people friend colleague invite invitation together team read along folder project', where: 'The menu of the chat, then Collaborators', go: { settings: 'sharing' }, limits: 'Files go along only if you switch that on, up to 100 MB each. The others need Milo on a computer, and you need a free Cloudflare account, or all of you are in the same network.', uses: 'none', tried: 'partly', covers: ['Sharing chats'] },
  { id: 'memory', name: 'Memory', what: 'What Milo remembers about you and about each project. You can read, change and delete it.', words: 'remember memory know me preferences forget notes learned about notebook recipe', where: 'Settings, Memory', go: { settings: 'memory' }, uses: 'none', tried: 'yes', covers: ['About you', 'Useful in every project', 'Recipes', 'Project memory'] },
  { id: 'diary', name: 'Diary and notes in Obsidian', what: 'Each night Milo writes a diary of your conversations and pages for projects and subjects into your own folder of notes.', words: 'obsidian vault notes diary journal log second brain knowledge markdown archive', needs: ['vault', 'free'], where: 'Settings, Memory', go: { settings: 'memory', target: '#memory-vault' }, limits: 'Only services that do not learn from your words write it.', uses: 'none', tried: 'partly', covers: ['Your vault'] },
  { id: 'appearance', name: 'Looks', what: 'Colours (164 palettes), dark or light with the sun and moon at the top right, the moving background of fine dots, fonts, the landscape and how much moves.', words: 'theme palette colour color dark light sun moon font size look appearance moving background dots dinosaur animation motion', where: 'Settings, Appearance', go: { settings: 'appearance' }, uses: 'none', tried: 'yes', covers: ['Typography', 'Font library', 'Appearance mode', 'Palette', 'Moving background', 'Light and dark', 'Accent colors', 'Milo landscape', 'Glass and motion', 'Application zoom'] },
  { id: 'notifications', name: 'Notifications', what: 'When Milo tells you something, on the computer and on the phone, and the quiet hours.', words: 'notification notify sound quiet silent tell alert disturb night', where: 'Settings, Notifications', go: { settings: 'notifications' }, uses: 'none', tried: 'yes', covers: ['Notifications'] },
  { id: 'data', name: 'Your data and updates', what: 'Where Milo keeps your data, updates, shortcuts and reports for errors.', words: 'data privacy backup export update version shortcut keyboard diagnostics problem report licence about where stored', where: 'Settings, Data & Privacy', go: { settings: 'privacy' }, uses: 'none', tried: 'yes', covers: ['About & Legal', 'Keyboard shortcuts', 'Application data location', 'Updates of Milo', 'Application information', 'Diagnostics'] },
  { id: 'tour', name: 'Show me around', what: 'Milo leads you through the whole app: what each part is for, and how to set it up. All of it, only the basics, or one part.', words: 'tour walkthrough tutorial new beginner start explain app around introduction how does milo work show learn first time guide', where: 'Ask Milo, or Settings, General', go: { tour: true }, limits: 'It explains. It changes nothing.', uses: 'none', tried: 'yes', covers: ['Show me around'] },
];

export type GuideAnswer = {
  id: string;
  question: string;
  /** `no`: Milo cannot do it, and the cards are only the nearest thing. */
  can: 'yes' | 'partly' | 'no';
  /** The answer in a few plain sentences. Null: no free model answered, and only the fitting cards are shown. */
  text: string | null;
  /** The best way first. */
  ways: GuideWay[];
};
export type GuideOperations = {
  /** Which way in Milo fits a wish. Free models that do not learn from it answer. */
  /** Its window opened. */
  'guide.begin': { input: undefined; output: boolean };
  /** `cards`: only what fits the words, at once and without a model. */
  'guide.ask': { input: { id: string; question: string; cards?: boolean }; output: GuideAnswer };
};
export type GuideWay = {
  id: string; name: string; what: string; where: string; go: GuideGo;
  /** Why this one, for this wish. */
  why?: string;
  limits?: string;
  uses: string;
  tried: string;
  /** What is not there yet, in plain words. */
  missing: string[];
  better: string[];
};
