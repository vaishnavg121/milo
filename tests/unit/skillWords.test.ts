// What a message is about, in general words. The user's own words are never sent unless they ask for a skill.
import assert from 'node:assert/strict';
import test from 'node:test';
import { offerKind, suggestWords } from '../../src/main/chatSkills';
import { askedFor } from '../../src/shared/skills';

test('a message names the kind of work, and what is to come out of it counts most', () => {
  const want: [string, string, string?][] = [
    ['Write a LinkedIn post about my new project', 'linkedin post'], ['Draft an email to my landlord', 'email writing'], ['Update my resume for a data job', 'resume'],
    ['Make slides for the talk on Friday', 'slides'], ['Turn this into a Word document', 'docx'], ['Cut a short video from these pictures', 'video'], ['Translate the app into German', 'localization'],
    ['Build an Android app for my notes', 'android app'], ['A Chrome extension that hides comments', 'browser extension'], ['Scrape the prices of these shops', 'web scraping'],
    ['make the login page look nicer', 'ui design'], ['Add a login with Google', 'authentication', ''], ['Fix the bug in the cart', 'debugging', ''], ['Draw a chart of sales by month', 'data visualization'],
    ['The button on this page does nothing', 'ui design', ''], ['Check the code for security holes', 'security review'], ['Change the colour of the header', 'ui design', ''], ['Rename the variable', '', ''],
    ['Let users train a model on their data', 'machine learning'], ['I need a rest from this', 'api design', ''],
  ];
  for (const [message, words, offer = words] of want) assert.deepEqual([message, suggestWords(null, message), offerKind(message)], [message, words, offer]);
});

test('“Find me a skill for …” gives the words after it, and nothing else does', () => {
  const want: [string, string][] = [
    ['Find me a skill for making charts', 'charts'], ['find a good skill for cold emails', 'cold emails'], ['Can you please search for skills about accessibility?', 'accessibility'], ['Is there a skill for writing invoices?', 'invoices'],
    ['Milo, get me the best skill that helps me with landing pages.', 'landing pages'], ['I need a skill for pdf extraction', 'pdf extraction'],
    ['Find the skill level of each player', ''], ['Add a list of skills to my resume', ''], ['Show the skills of the team on the page', ''], ['Find me a skill', ''], ['Find me a skill for charts\nand then build the page', ''], ['Fix the skill for charts', ''],
  ];
  for (const [message, words] of want) assert.deepEqual([message, askedFor(message)?.words || ''], [message, words]);
  assert.ok(askedFor(`Find me a skill for ${'very long words '.repeat(9)}`)!.words.length <= 60);
  assert.deepEqual(['Find me a plugin for live train times', 'is there a connector for my calendar?', 'Find me a skill for charts'].map((m) => askedFor(m)?.what), ['plugin', 'plugin', 'skill']);
  assert.equal(askedFor('Write a plugin for WordPress'), null);
});
