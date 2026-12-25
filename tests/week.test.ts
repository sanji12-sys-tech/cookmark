import test from 'node:test';
import assert from 'node:assert/strict';
import { aisleOf } from '../src/lib/aisles';
import { findRecipes, type Finding } from '../src/lib/library';
import { mealsOf, spreadOut } from '../src/lib/plan';
import { buildShoppingList, itemLine, notesMarkdown } from '../src/lib/shopping';
import type { Recipe } from '../src/types';

const recipe = (id: string, title: string, ingredients: [string, string][], more: Partial<Recipe> = {}): Recipe => ({
  id, title, creator: '', source: 'Web', link: '', minutes: 20, servings: 4, tags: [], photos: [], nutrition: null, allergens: [], createdAt: 0,
  ingredients: ingredients.map(([q, name]) => ({ q, name })), ...more
});
const adobo = recipe('a', 'Adobo', [['6 cloves', 'garlic'], ['500 g', 'chicken thighs'], ['', 'water']], { createdAt: 1 });
const tapa = recipe('b', 'Tapa', [['3', 'garlic cloves'], ['500 g', 'beef sirloin']], { createdAt: 2, minutes: 45 });
const plan = [{ id: 'a', day: null, servings: 8 }, { id: 'b', day: 0, servings: null }, { id: 'gone', day: 1, servings: null }];

test('the shopping list adds up amounts, follows servings and names each dish', () => {
  const list = buildShoppingList(mealsOf(plan, [adobo, tapa]), [{ id: 'x1', name: 'Dish soap' }]);
  const garlic = list.find((i) => i.name === 'Garlic')!;
  assert.equal(itemLine(garlic), 'Garlic, 15 cloves in all — 3 cloves for Tapa, 12 cloves for Adobo');
  assert.equal(list.find((i) => i.name === 'Chicken thighs')?.forLine, '1 kg for Adobo');
  assert.ok(!list.some((i) => i.name === 'Water'));
  assert.equal(list.find((i) => i.extraId === 'x1')?.name, 'Dish soap');
});

test('the Apple Notes file keeps its layout', () => {
  const meals = mealsOf(plan, [adobo, tapa]);
  const note = notesMarkdown(buildShoppingList(meals), meals, '2 meals planned');
  assert.ok(note.startsWith('# Grocery list for this week\n2 meals planned\n\n## Meals\n- Monday: Tapa'));
  assert.match(note, /\n## Shopping list\n\*\*Fruit & veg\*\*\n- \[ \] Garlic, 15 cloves in all/);
});

test('meals are in day order, and spreading fills free days from today', () => {
  assert.deepEqual(mealsOf(plan, [adobo, tapa]).map((m) => [m.recipe.id, m.factor]), [['b', 1], ['a', 2]]);
  const any = (id: string) => ({ id, day: null, servings: null });
  assert.deepEqual(spreadOut([any('a'), { ...any('b'), day: 6 }, any('c')], 5).map((p) => p.day), [5, 6, 0]);
});

test('beans go with the cans, green beans with the veg', () => {
  assert.equal(aisleOf('Black beans'), 'Cans & jars');
  assert.equal(aisleOf('Lentils'), 'Cans & jars');
  assert.equal(aisleOf('Green beans'), 'Fruit & veg');
});

test('search needs every word, and filters and sorting work', () => {
  const find = (f: Partial<Finding>) => findRecipes([adobo, tapa], { query: '', filters: [], sort: 'newest', ...f }).map((r) => r.id);
  assert.deepEqual(find({}), ['b', 'a']);
  assert.deepEqual(find({ query: 'garlic, beef' }), ['b']);
  assert.deepEqual(find({ filters: ['quick'] }), ['a']);
  assert.deepEqual(find({ sort: 'quickest' }), ['a', 'b']);
});
