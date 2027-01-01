/** Skills, libraries, services and ideas that somebody looked through by hand, with what was found about each. Milo chooses from them, and the user sees all of them. */
export type CatalogueState = 'ready' | 'part' | 'library' | 'login' | 'service' | 'paid' | 'idea' | 'held' | 'unknown' | 'missing';
export type CatalogueItem = {
  name: string;
  group: string;
  /** What it does in a project. Two with the same job never work together. */
  job: string;
  state: CatalogueState;
  for: string;
  source?: string;
  licence?: string;
  price?: string;
  /** What Milo's check of its files said on that day. A newer version is always checked again. */
  check?: string;
  note?: string;
  /** The skill in it that Milo takes first for this job. */
  lead?: string;
};
export type Catalogue = { looked: string; never: string[][]; groups: { id: string; title: string; rule: string }[]; items: CatalogueItem[] };

/** In words for the user: what the state means for them. */
export const CATALOGUE_STATES: Record<CatalogueState, { name: string; says: string }> = {
  ready: { name: 'Ready', says: 'Milo can choose it by itself. Its files are checked again first.' },
  part: { name: 'In part', says: 'Only its single guides that pass the check are used, never the whole pack.' },
  library: { name: 'Library', says: 'Code that a project of yours can use. An agent installs it like any other package.' },
  login: { name: 'Needs your account', says: 'Milo asks you before anything signs in.' },
  service: { name: 'Website or service', says: 'You open it yourself. Milo only knows about it.' },
  paid: { name: 'Costs money', says: 'You buy it yourself, if you want it.' },
  idea: { name: 'Idea', says: 'Nothing to install.' },
  held: { name: 'Held back', says: 'Milo does not use it, for the reason below.' },
  unknown: { name: 'Not enough known', says: 'Milo does not use it, because nobody could look inside.' },
  missing: { name: 'Cannot be used now', says: 'It is not there, or not for this kind of computer.' },
};
/** Repository of a page on GitHub. */
export const repoOf = (url = '') => /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)/.exec(url)?.[1] ?? null;
