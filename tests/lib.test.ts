import test from 'node:test';
import assert from 'node:assert/strict';
import { addAmounts, scaleAmount } from '../src/lib/quantity';
import { findTimers, ingredientsIn } from '../src/lib/cook';
import { ingredientsToText, stepsToText, textToIngredients, textToSteps, youtubeId } from '../src/lib/recipe';

test('scales amounts', () => {
  const cases: [string, number, string][] = [
    ['500 g', 2, '1 kg'], ['1 1/2 cups', 2, '3 cups'], ['½ tsp', 0.5, '¼ tsp'], ['2-3 cloves', 2, '4–6 cloves'], ['1 clove', 3, '3 cloves'], ['1', 1.5, '1½'],
    ['3 cans', 1 / 3, '1 can'], ['a splash', 2, 'a splash'], ['', 2, ''], ['1 1/2 cups', 1, '1 1/2 cups'], ['2 bunches', 0.5, '1 bunch'], ['1 cup', 1 / 3, '⅓ cup'], ['250ml', 6, '1.5 L'], ['100 g', 1 / 3, '33 g'], ['1 tsp', 1.2, '1¼ tsp'], ['3 cloves', 1.2, '3½ cloves'], ['1 tsp', 0.6, '⅔ tsp']
  ];
  for (const [q, f, want] of cases) assert.equal(scaleAmount(q, f), want, `${q} × ${f}`);
});

test('adds amounts only when they can be added', () => {
  assert.equal(addAmounts(['500 g', '1 kg']), '1.5 kg');
  assert.equal(addAmounts(['6 cloves', '3 cloves', '']), '9 cloves + some');
  assert.equal(addAmounts(['500 g', '250 g', '2 tbsp']), '750 g + 2 tbsp');
  assert.equal(addAmounts(['2 tbsp', '100 ml']), '');
  assert.equal(addAmounts(['500 g']), '');
  assert.equal(addAmounts(['1 cup', 'a splash', '1 cup']), '');
});

test('finds timers in a step', () => {
  const t = (s: string) => findTimers(s).map((x) => x.label);
  assert.deepEqual(t('Boil for 12 minutes, then rest 4 min.'), ['12 min', '4 min']);
  assert.deepEqual(t('Braise 1 hour 30 minutes'), ['1 hr 30 min']);
  assert.deepEqual(t('Bake 15-20 minutes at 190 C'), ['15 min']);
  assert.deepEqual(t('Add 2 tbsp soy sauce'), []);
});

test('matches a step to its ingredients', () => {
  const list = ['chicken breast, diced', 'onion powder', 'brown onion', 'low sodium soy sauce', 'olive oil', 'potatoes, peeled'].map((name) => ({ q: '', name }));
  const names = (s: string) => ingredientsIn(s, list).map((i) => i.name);
  assert.deepEqual(names('Fry the onion, then add the chicken and soy sauce.'), ['chicken breast, diced', 'brown onion', 'low sodium soy sauce']);
  assert.deepEqual(names('Boil the potato until soft.'), ['potatoes, peeled']);
});

test('the edit form keeps groups and step times', () => {
  const list = [{ q: '1 kg', name: 'potatoes' }, { q: '3', name: 'garlic cloves', group: 'Diane sauce' }, { q: '', name: 'salt', group: 'Diane sauce' }, { q: '', name: 'parsley' }];
  assert.deepEqual(textToIngredients(ingredientsToText(list)), list);
  const steps = [{ text: 'Boil the potatoes.', at: 135 }, { text: 'Mash.' }, { text: 'Rest.', at: 3725 }];
  assert.deepEqual(textToSteps(stepsToText(steps)), steps);
});

test('finds the video id', () => {
  assert.equal(youtubeId('https://www.youtube.com/watch?v=yUc3DkZIZOw&t=3'), 'yUc3DkZIZOw');
  assert.equal(youtubeId('https://www.youtube.com/results?search_query=x'), '');
});
