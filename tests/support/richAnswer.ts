import { DURATION } from '../fixtures/richReal';

/** An answer as a model writes it when it teaches something: an example to play with, a graph and a quiz. */
const block = (kind: string, data: object) => `\`\`\`${kind}\n${JSON.stringify(data)}\n\`\`\``;
export const TAUGHT = [
  'The **present value** of a bond is everything it pays later, counted in the money of today. Move the market interest and see how the price falls.',
  block('milo-example', {
    title: 'What is this bond worth today?', text: 'It pays a fixed amount each year, and its full value at the end.',
    inputs: [{ id: 'F', label: 'Value at the end', value: 1000, min: 100, max: 5000, step: 100, unit: '€' }, { id: 'c', label: 'Paid each year', value: 5, min: 0, max: 12, step: 0.25, unit: '%' }, { id: 'r', label: 'Market interest', value: 4, min: 0.5, max: 15, step: 0.25, unit: '%' }, { id: 'n', label: 'Years', value: 10, min: 1, max: 30, step: 1 }],
    results: [{ id: 'C', label: 'Payment each year', formula: 'F*c/100', unit: '€', digits: 2 }, { id: 'PV', label: 'Worth today', formula: 'sum(t, 1, n, C/(1+r/100)^t) + F/(1+r/100)^n', unit: '€', digits: 2, why: 'Each payment is divided by $(1+r)^t$.' }, { label: 'Above its value at the end', formula: 'PV-F', unit: '€', digits: 2 }],
    chart: { x: { label: 'Market interest (%)', from: 0.5, to: 15 }, y: { label: 'Worth today (€)' }, lines: [{ label: 'This bond', formula: 'sum(t, 1, n, C/(1+x/100)^t) + F/(1+x/100)^n' }, { label: 'Value at the end', formula: 'F' }] },
  }),
  'Longer bonds react more strongly to the same change:',
  block('milo-chart', { title: 'Loss when the market interest rises by one point', type: 'bar', x: { label: 'Years left', values: [2, 5, 10, 20, 30] }, y: { label: 'Loss (%)' }, series: [{ name: 'Pays 2%', values: [1.9, 4.6, 8.5, 14.6, 18.9] }, { name: 'Pays 6%', values: [1.9, 4.2, 7.1, 10.6, 12.4] }] }),
  block('milo-quiz', {
    title: 'Test yourself',
    questions: [
      { question: 'The market interest rises. What happens to the price of a bond that you own?', choices: ['It rises', 'It falls', 'It stays the same'], answer: 'It falls', why: 'Its later payments are discounted more.' },
      { question: 'What is $1000 in two years worth today, at 5% a year?', answer: 907.03, tolerance: 0.5, unit: '$', why: '$\\frac{1000}{1.05^2} = 907.03$' },
    ],
  }),
  `\`\`\`milo-example\n${DURATION}\n\`\`\``,
  block('milo-example', { title: 'Broken', inputs: [{ id: 'a', label: 'A', value: 1, min: 0, max: 2 }], results: [{ label: 'B', formula: 'window.close()' }] }),
].join('\n\n');
