import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amountFound, checkIngredients, namesFood, quoteFound, ownWords, servingsFound } from '../server/verify';
import { findPageRecipe, findTextRecipe, isoMinutes } from '../server/recipePage';
import { doubts } from '../server/doubts';
import { nameFor } from '../server/extract';
import { generalWords, isGeneral } from '../server/foods';
import { notListed } from '../server/photo';
import { disagreements, parseScreenshots, withoutComments } from '../server/screenshots';
import { readTikTok, recipeLinks, sourceOf, vttText, youtubeId, type LinkInfo } from '../server/sources';
import { checkReply, readWithoutAi } from '../server/extract';
import { isPublicIp } from '../server/web';
import { parseIngredientLine } from '../src/lib/recipe';

test('a quote must really be in the source', () => {
  const text = 'Ingredients:\n• 500g Beef Mince\n• 1½ cups rice';
  assert.ok(quoteFound('500 g beef mince', text));
  assert.ok(quoteFound('1 1/2 cups rice', text));
  assert.ok(!quoteFound('300 g broccoli', text));
  assert.ok(!quoteFound('', text));
  // "50 g" is not proof of "500 g"
  assert.ok(!quoteFound('00 g beef', text));
});

test('a quote must be about the ingredient it backs up', () => {
  assert.ok(namesFood('beef mince', '500g beef mince'));
  assert.ok(namesFood('coriander, chopped', '1 bunch cilantro'));
  assert.ok(namesFood('red capsicum', '1 red bell pepper'));
  assert.ok(namesFood('limes', 'juice of one lime'));
  assert.ok(!namesFood('broccoli', '500g beef mince'));
  assert.ok(!namesFood('chopped parsley', '1 onion, chopped'));
});

test('amounts must be in the quote', () => {
  assert.ok(amountFound('500 g', '500g beef mince'));
  assert.ok(amountFound('2', 'two eggs'));
  assert.ok(amountFound('1 1/2 cups', '1½ cups of rice'));
  assert.ok(!amountFound('600 g', 'some chicken breast'));
});

test('made-up ingredients are dropped and made-up amounts are cleared', () => {
  const texts = new Map([['S1', 'Today I am using steak, garlic and 2 tbsp butter']]);
  const r = checkIngredients(
    [
      { q: '', name: 'steak', source: 'S1', quote: 'steak' },
      { q: '4 cloves', name: 'garlic', source: 'S1', quote: 'garlic' },
      { q: '2 tbsp', name: 'butter', source: 'S1', quote: '2 tbsp butter' },
      { q: '300 g', name: 'broccoli', source: 'S1', quote: '300 g broccoli' },
      { q: '1', name: 'red capsicum', source: 'S9', quote: 'capsicum' }
    ],
    texts
  );
  assert.deepEqual(r.kept.map((i) => [i.q, i.name]), [['', 'steak'], ['', 'garlic'], ['2 tbsp', 'butter']]);
  assert.deepEqual(r.dropped, ['broccoli', 'red capsicum']);
  assert.deepEqual(r.amountCleared, ['garlic']);
});

const info = (text: string): LinkInfo => ({
  source: 'YouTube', url: '', title: 'Healthy chicken and rice meal prep', creator: 'Chef', photos: [], blocked: [], notes: [],
  texts: [{ id: 'S1', kind: 'description', label: 'Video description', text }]
});

test('with nothing proven there is no nutrition and no allergens either', () => {
  const r = checkReply(
    {
      title: 'Chicken and rice', minutes: 45, servings: 4, tags: ['rice'],
      ingredients: [{ source: 'S1', quote: '600 g chicken breast', q: '600 g', name: 'chicken breast', group: '' }],
      steps: [{ source: 'S1', quote: 'cook the rice', text: 'Cook the rice.', at: null }],
      nutrition: { kcal: 430, protein: 38, carbs: 40, fat: 9, sat: 2, fibre: 3, sugar: 6, sodium: 900 },
      allergens: ['Soy']
    },
    info('Use my discount code!')
  );
  assert.deepEqual([r.ingredients, r.steps, r.nutrition, r.allergens], [[], [], null, []]);
  assert.deepEqual(r.dropped, ['chicken breast']);
});

test('finds the recipe a page publishes for Google', () => {
  const html = `<script type="application/ld+json">{"@graph":[{"@type":"WebPage"},{"@type":["Recipe"],"name":"Steak &amp; Mash",
    "author":{"name":"Jack"},"recipeYield":["4","4 servings"],"totalTime":"PT1H5M","recipeIngredient":["500g steak","2 tbsp butter"],
    "recipeInstructions":[{"@type":"HowToSection","itemListElement":[{"@type":"HowToStep","text":"Sear the <b>steak</b>."}]},{"@type":"HowToStep","text":"Mash."}]}]}</script>`;
  const r = findPageRecipe(html)!;
  assert.equal(r.title, 'Steak & Mash');
  assert.deepEqual(r.ingredients, ['500g steak', '2 tbsp butter']);
  assert.deepEqual(r.steps, ['Sear the steak.', 'Mash.']);
  assert.equal(r.minutes, 65);
  assert.equal(r.servings, 4);
  assert.equal(findPageRecipe('<script type="application/ld+json">{broken</script>'), null);
  assert.equal(isoMinutes('PT45M'), 45);
});

test('reads a written-out recipe from a description, and nothing from a plug', () => {
  const r = findTextRecipe('My favourite!\n\nIngredients:\n- 500 g beef\n- 2 tbsp soy sauce\nFor the sauce:\n- Salt to taste\n\nMethod\n1. Brown the beef in a pan.\n2. Add the sauce and simmer.\n\nFollow me\nhttps://x.com');
  assert.deepEqual(r.ingredients, [{ line: '500 g beef', group: '' }, { line: '2 tbsp soy sauce', group: '' }, { line: 'Salt to taste', group: 'For the sauce' }]);
  assert.deepEqual(r.steps, ['Brown the beef in a pan.', 'Add the sauce and simmer.']);
  assert.deepEqual(findTextRecipe('Get 50% off knives\n10 minutes a day\nhttps://shop.com').ingredients, []);
  assert.equal(readWithoutAi(info('Use my code'), parseIngredientLine), null);
});

// The layout of a real video whose recipe the old import replaced with chicken and rice.
const STEAK = `This is the kind of meal I used to cut out.

👇 RECIPE (Full Written Version)
https://chef.example/steak-bites-diane-mash/

Serves: 5 | Prep Time: 15 mins | Cook Time: 25 mins | Total Time: 40 mins

Mash

1kg (2.2lb) - Potatoes, Peeled & Chopped
Salt - To Taste

Steak

900g (2lb) - Beef Steak (Rump or Sirloin), Cut into Pieces

Diane Sauce

3 - Garlic Cloves, Finely Minced
1 ½ Tbsp (23ml) - Worcestershire Sauce
Salt & Black Pepper - To Taste

To Garnish (Optional)

Fresh Parsley, Finely Chopped

👇 JOIN MY CHANNEL MEMBERSHIP
Get early access to 3 videos`;

test('copies a grouped recipe from a description exactly', () => {
  const r = readWithoutAi(info(STEAK), parseIngredientLine)!;
  assert.deepEqual(
    r.ingredients.map((i) => [i.group, i.q, i.name]),
    [
      ['Mash', '1 kg', 'potatoes, peeled & chopped'],
      ['Mash', '', 'salt, to taste'],
      ['Steak', '900 g', 'beef steak (rump or sirloin), cut into pieces'],
      ['Diane Sauce', '3', 'garlic cloves, finely minced'],
      ['Diane Sauce', '1 ½ tbsp', 'worcestershire sauce'],
      ['Diane Sauce', '', 'salt & black pepper, to taste'],
      ['To Garnish (Optional)', '', 'fresh parsley, finely chopped']
    ]
  );
  assert.deepEqual([r.servings, r.minutes], [5, 40]);
});

test('a list with a blank line after every item keeps its short items', () => {
  const r = findTextRecipe('Ingredients:\n\n500 g beef\n\nSalt\n\n2 tbsp oil\n\nPepper\n\n1 onion');
  assert.deepEqual(r.ingredients.map((i) => i.line), ['500 g beef', 'Salt', '2 tbsp oil', 'Pepper', '1 onion']);
});

test('reports lines the AI skipped', () => {
  const r = checkReply(
    { title: 'Steak', minutes: 40, servings: 5, tags: [], steps: [], nutrition: null, allergens: [], ingredients: ['1kg (2.2lb) - Potatoes', 'Salt - To Taste', '900g (2lb) - Beef Steak', '3 - Garlic Cloves', 'Salt & Black Pepper', 'Fresh Parsley'].map((quote) => ({ source: 'S1', quote, q: '', name: quote, group: '' })) },
    info(STEAK)
  );
  assert.deepEqual(r.missed, ['1 ½ Tbsp (23ml) - Worcestershire Sauce']);
});

test('picks the recipe link and skips shops and socials', () => {
  const d = 'Full recipe here: https://bit.ly/abc\nhttps://www.instagram.com/chefjackovens\nhttps://www.luvele.com/?ref=q\nUse my code https://www.koiknives.com/discount/JackOvens\nhttps://chefjackovens.com/steak-bites-diane-mash/\nhttps://chefjackovens.com';
  assert.deepEqual(recipeLinks(d, 'Chef Jack Ovens'), ['https://bit.ly/abc', 'https://chefjackovens.com/steak-bites-diane-mash/']);
});

test('only real YouTube links count as YouTube', () => {
  assert.equal(youtubeId('https://youtu.be/yUc3DkZIZOw?si=1'), 'yUc3DkZIZOw');
  assert.equal(youtubeId('https://m.youtube.com/shorts/yUc3DkZIZOw'), 'yUc3DkZIZOw');
  assert.equal(sourceOf('https://evil.com/?youtube.com'), 'Web');
});

test('never opens addresses on this computer or home network', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.1.1', '172.20.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', 'fd00::1', 'nope']) assert.ok(!isPublicIp(ip), ip);
  for (const ip of ['1.1.1.1', '172.32.0.1', '2606:4700::1111']) assert.ok(isPublicIp(ip), ip);
});

test('splits a line into amount and name', () => {
  const cases: [string, string, string][] = [
    ['500g chicken', '500g', 'chicken'], ['1 1/2 cups plain flour', '1 1/2 cups', 'plain flour'], ['½ tsp salt', '½ tsp', 'salt'],
    ['2-3 cloves garlic', '2-3 cloves', 'garlic'], ['2 eggs', '2', 'eggs'], ['salt to taste', '', 'salt to taste'], ['1 lemon', '1', 'lemon'], ['1 large onion', '1', 'large onion']
  ];
  for (const [line, q, name] of cases) assert.deepEqual(parseIngredientLine(line), { q, name });
});

const tiktokPage = (detail: object) =>
  `<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">${JSON.stringify({ __DEFAULT_SCOPE__: { 'webapp.video-detail': detail } })}</script></html>`;

test('reads a TikTok caption with its line breaks', () => {
  const contents = ['Paprika chicken', '', '80 g Plain flour', '2 tbsp Paprika', 'Salt', '2 Chicken breasts', '150 ml Chicken stock', 'Have a go and let me know'].map((desc) => ({ desc }));
  const post = readTikTok(tiktokPage({ statusCode: 0, itemInfo: { itemStruct: { desc: 'all on one line', contents, author: { nickname: 'Jon' }, video: { cover: 'https://c/x.jpg', subtitleInfos: [{ Url: 'https://s/fil', LanguageCodeName: 'fil-PH' }, { Url: 'https://s/en', LanguageCodeName: 'eng-US' }] } } } }));
  assert.ok(post && post !== 'gone');
  assert.deepEqual([post.creator, post.cover, post.subtitles], ['Jon', 'https://c/x.jpg', 'https://s/en']);
  // No "Ingredients" heading, but still clearly a list. The chat after it isn't one.
  assert.deepEqual(findTextRecipe(post.caption).ingredients.map((i) => i.line), ['80 g Plain flour', '2 tbsp Paprika', 'Salt', '2 Chicken breasts', '150 ml Chicken stock']);
});

test('a removed TikTok, or a page without one, gives nothing', () => {
  assert.equal(readTikTok(tiktokPage({ statusCode: 10204, statusMsg: 'author_status' })), 'gone');
  assert.equal(readTikTok('<html>Please verify</html>'), null);
  assert.equal(readTikTok('<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__">{broken</script>'), null);
});

test('video times and numbered steps are not an ingredient list', () => {
  assert.deepEqual(findTextRecipe('0:00 Intro\n0:45 500 g beef\n2:10 2 cups rice\n3:30 1 tbsp oil\n5:00 Done').ingredients, []);
  assert.deepEqual(findTextRecipe('1. Add 1 cup rice\n2. Add 2 cups water\n3. Add 1 tsp salt\n4. Add 1 tbsp oil').ingredients, []);
});

test('subtitles become plain words, and only real TikTok links count', () => {
  assert.equal(vttText('WEBVTT\n\n1\n00:00:00.000 --> 00:00:02.000\nCoat the chicken\n\n2\n00:00:02.000 --> 00:00:04.000\nin <b>cornflour</b> &amp; salt'), 'Coat the chicken in cornflour & salt');
  assert.equal(sourceOf('https://vm.tiktok.com/ZMabc/'), 'TikTok');
  assert.equal(sourceOf('https://nottiktok.com/x'), 'Web');
});

test('points out ingredients the two screenshot readings disagree on', () => {
  const ing = (q: string, name: string, quote: string) => ({ q, name, quote });
  const kept = [ing('500 g', 'chicken', '500 g chicken'), ing('1/2 tsp', 'chilli flakes', '1/2 tsp chilli flakes'), ing('1/2 cup', 'flour', '1/2 cup flour'), ing('', 'salt', 'salt')];
  const r = disagreements(kept, {
    text: 'Ingredients\n500 g chicken\n1/2 tsp chilli flakes\n1/2 cup flour\n[unclear] salt',
    second: 'Ingredients\n500g chicken\n1/3 tsp chilli flakes\n1 1/2 cup flour\nsalt\n2 tbsp honey'
  });
  assert.deepEqual(r.check, ['1/2 tsp chilli flakes (or is it “1/3 tsp chilli flakes”?)', '1/2 cup flour (or is it “1 1/2 cup flour”?)', 'salt']);
  assert.deepEqual(r.onlySecond, ['2 tbsp honey']);
  const same = 'Ingredients\n2 eggs\n1/2 cup flour (plain)';
  assert.deepEqual(disagreements([ing('2', 'eggs', '2 eggs'), ing('1/2 cup', 'flour', '1/2 cup flour')], { text: same, second: same }), { check: [], onlySecond: [] });
  // One reading saw nothing: everything needs checking.
  assert.equal(disagreements([ing('2', 'eggs', '2 eggs')], { text: same, second: '' }).check.length, 1);
});

test('what viewers wrote never counts as the recipe', () => {
  assert.equal(withoutComments('2 eggs\nSalt\n\nViewers’ comments:\n1 cup sugar works too'), '2 eggs\nSalt');
  assert.equal(withoutComments('**Viewers\' comments:**\n1 cup sugar'), '');
  assert.equal(withoutComments('My viewers love this\n2 eggs'), 'My viewers love this\n2 eggs');
});

test('only takes a few normal pictures', () => {
  const ok = 'data:image/jpeg;base64,AAAA';
  assert.deepEqual(parseScreenshots(undefined), []);
  assert.deepEqual(parseScreenshots([ok]), [{ mime: 'image/jpeg', base64: 'AAAA' }]);
  for (const bad of ['x', [ok, ok, ok, ok, ok, ok, ok], ['https://a.com/x.jpg'], ['data:image/svg+xml;base64,AAAA'], [5]]) assert.equal(parseScreenshots(bad), null);
});

test('a food keeps the creator’s own words, unless it is the same food in Australia', () => {
  for (const [name, quote] of [['coriander', '1 cup cilantro'], ['spring onion, sliced', '2 scallions'], ['beef mince', '1 lb ground beef'], ['red capsicum', '1 red bell pepper'], ['cornflour, for slurry', '1 tbsp corn starch'], ['cornflour', '½ cup corn flour'], ['breadcrumbs', '1 cup bread crumbs'], ['tomatoes', '1 tomato']]) assert.ok(ownWords(name, quote), name);
  for (const [name, quote] of [['thickened cream', '150 ml Double cream'], ['tomato sauce', '1 tbsp ketchup'], ['beef mince', '1 lb ground pork'], ['cream', '1 cup half and half']]) assert.ok(!ownWords(name, quote), name);
  const r = checkReply(
    { title: 'x', minutes: null, servings: 4, tags: [], steps: [], nutrition: null, allergens: [], ingredients: [{ source: 'S1', quote: '150 ml Double cream', q: '150 ml', name: 'thickened cream', group: '' }] },
    info('Ingredients\n150 ml Double cream\n4 cloves garlic')
  );
  assert.deepEqual([r.ingredients[0].q, r.ingredients[0].name, r.servings], ['150 ml', 'double cream', null]);
  assert.ok(servingsFound(4, 'Serves four') && servingsFound(5, 'Serves: 5 | Prep Time: 15 mins'));
});

test('unclear ingredients ask to be double-checked, clear ones don’t', () => {
  const ing = (q: string, name: string, from: 'captions' | 'description' | 'screenshot' = 'description') => ({ q, name, quote: `${q} ${name}`.trim(), from });
  assert.deepEqual(doubts({ ingredients: [ing('500 g', 'beef'), ing('', 'salt, to taste'), ing('', 'black pepper'), ing('', 'spring onions, to serve')] }), []);
  const spoken = doubts({ ingredients: [ing('', 'soy sauce', 'captions'), ing('', 'honey', 'captions')] });
  assert.match(spoken.join('\n'), /spoken in the video[^]*No amount was found for: soy sauce; honey\./);
  // The sentence also mentions salt, but it's the chicken that has no amount.
  assert.match(doubts({ ingredients: [{ q: '', name: 'chicken', quote: 'Season the chicken with salt and pepper', from: 'description' }] }).join(), /No amount was found for: chicken\./);
  const shot = doubts({ ingredients: [ing('2 tbsp', 'honey', 'screenshot')], shots: { text: '2 tbsp honey\n[unclear] garlic', second: '3 tbsp honey' } });
  assert.match(shot.join('\n'), /Hard to read in your screenshots: 2 tbsp honey[^]*couldn’t be read/);
  assert.match(doubts({ ingredients: [ing('1', 'egg')], dropped: ['cream'], missed: ['2 tbsp oil'] }).join('\n'), /2 tbsp oil[^]*cream/);
  assert.deepEqual(doubts({ ingredients: [], dropped: ['cream'] }), []);
});

test('reads the words a creator typed on the screen of a TikTok', () => {
  const post = readTikTok(
    tiktokPage({ statusCode: 0, itemInfo: { itemStruct: { desc: 'My beef sinigang', author: { nickname: 'Pau' }, video: {}, stickersOnItem: [{ stickerType: 4, stickerText: ['Beef Sinigang', 'Seguidillas beans\n(sigarilyas)', '2 tbsp oyster sauce'] }, { stickerType: 9, stickerText: ['Beef Sinigang'] }, {}] } } })
  );
  assert.ok(post && post !== 'gone');
  assert.equal(post.onScreen, 'Beef Sinigang\nSeguidillas beans (sigarilyas)\n2 tbsp oyster sauce');
});

test('foods named in Tagalog are proven by the Tagalog word', () => {
  for (const [name, quote] of [['garlic', 'bawang'], ['onion', 'sibuyas'], ['fish sauce', 'konting patis'], ['tomatoes', 'kamatis'], ['bay leaves', 'dahon ng laurel'], ['vinegar', 'maglagay ng suka'], ['ginger, sliced', 'luya'], ['mackerel', 'macarel'], ['canned mackerel', 'lata ng macarel']]) {
    assert.ok(namesFood(name, quote), name);
    assert.ok(ownWords(name, quote), name);
  }
  for (const [name, quote] of [['ginger', 'bawang'], ['soy sauce', 'patis'], ['salt', 'basin'], ['vinegar', 'pasukan']]) assert.ok(!namesFood(name, quote), name);
  assert.ok(amountFound('2 cups', 'dalawang tasa ng tubig'));
  assert.ok(!amountFound('3 cups', 'dalawang tasa ng tubig'));
});

test('words in other alphabets can be quoted', () => {
  assert.ok(quoteFound('豚バラ肉 500g', '材料\n豚バラ肉 500g\n水 2リットル'));
  assert.ok(!quoteFound('牛肉 500g', '材料\n豚バラ肉 500g'));
});

test('an unproven name is told apart from words that were never there', () => {
  const texts = new Map([['S1', 'season with yangnyeom and serve']]);
  const r = checkIngredients([{ q: '', name: 'chilli sauce', source: 'S1', quote: 'yangnyeom' }, { q: '', name: 'butter', source: 'S1', quote: 'butter' }], texts);
  assert.deepEqual([r.kept, r.dropped, r.unproven], [[], ['butter'], [{ name: 'chilli sauce', quote: 'yangnyeom' }]]);
  const said = doubts({ ingredients: [{ q: '1', name: 'egg', quote: '1 egg', from: 'captions' }], unproven: r.unproven }).join('\n');
  assert.match(said, /“yangnyeom” \(maybe chilli sauce\)/);
  assert.doesNotMatch(said, /doesn’t mention/);
});

test('hashtags under a list are not ingredients', () => {
  assert.deepEqual(findTextRecipe('Ingredients\n1 kilo chicken\n1/2 cup soy sauce\nBoiled eggs\n#adobo #fypシ゚ #easyrecipe').ingredients.map((i) => i.line), ['1 kilo chicken', '1/2 cup soy sauce', 'Boiled eggs']);
});

test('finds a recipe link without https, and ignores a directory of other recipes', () => {
  assert.deepEqual(recipeLinks('Full recipe: christieathome.com/blog/honey-garlic-chicken/', 'christieathome'), ['https://christieathome.com/blog/honey-garlic-chicken/']);
  assert.deepEqual(recipeLinks('Mix 1/2 cup soy.Add 3.5/4 of it. Email me: a@b.com/x', 'x'), []);
  const more = ['CHICKEN FEET RECIPES', 'POTATO RECIPE', 'BEEF RECIPES', 'SAUSAGE RECIPE', 'CAKE RECIPES'].map((l, n) => `${l}: https://rb.gy/abc${n}`).join('\n');
  assert.deepEqual(recipeLinks(more, 'Kusina ni Lola'), []);
  assert.deepEqual(recipeLinks(`Full recipe: https://lola.example/adobo-recipe\n${more}`, 'Kusina ni Lola'), ['https://lola.example/adobo-recipe']);
});

test('a typo isn’t reported as missed when another source spells it right', () => {
  const adobo = info('Ingredients\n1 kilo chicken\n1/2 cup soy sauce\n6 cloves garlic\n2 bag leaves');
  adobo.texts.push({ id: 'S2', kind: 'onscreen', label: 'screen', text: '2 bay leaves' });
  const row = (source: string, quote: string, name: string) => ({ source, quote, q: '', name, group: '' });
  const reply = (rows: ReturnType<typeof row>[]) => ({ title: 'Adobo', minutes: null, servings: null, tags: [], steps: [], nutrition: null, allergens: [], ingredients: [row('S1', '1 kilo chicken', 'chicken'), row('S1', '1/2 cup soy sauce', 'soy sauce'), row('S1', '6 cloves garlic', 'garlic'), ...rows] });
  assert.deepEqual(checkReply(reply([row('S2', '2 bay leaves', 'bay leaves')]), adobo).missed, []);
  assert.deepEqual(checkReply(reply([]), adobo).missed, ['2 bag leaves']);
});

test('points out foods the creator mentions that aren’t in the list', () => {
  const adobo: LinkInfo = { ...info('Ingredients\n1 kilo chicken\n1/2 cup soy sauce\n6 cloves garlic\n#beef #garlicbread'), title: 'Adobo' };
  adobo.texts.push({ id: 'S2', kind: 'captions', label: 'said', text: 'add the soy sauce at oyster sauce, bawang and green onions. You can substitute 250g milk + 1 tbsp vinegar, or honey' });
  const reply = { title: 'Adobo', minutes: null, servings: null, tags: [], steps: [], nutrition: null, allergens: [], ingredients: [['1 kilo chicken', 'chicken'], ['1/2 cup soy sauce', 'soy sauce'], ['6 cloves garlic', 'garlic']].map(([quote, name]) => ({ source: 'S1', quote, q: '', name, group: '' })) };
  assert.deepEqual(checkReply(reply, adobo).mentioned, ['oyster sauce', 'spring onion']);
  assert.match(doubts({ ingredients: checkReply(reply, adobo).ingredients, mentioned: ['oyster sauce'] }).join('\n'), /mentioned, but not in the list below: oyster sauce/i);
});

test('says it once when a video gives no amounts at all', () => {
  const plain = (name: string, q = '') => ({ q, name, from: 'onscreen' as const, quote: name });
  const names = ['beef', 'onions', 'tomatoes', 'taro', 'okra'];
  assert.deepEqual(doubts({ ingredients: names.map((n) => plain(n)) }), ['No amounts were found for any of the ingredients.']);
  assert.match(doubts({ ingredients: [plain('rice', '1 cup'), ...names.map((n) => plain(n))] }).join(), /No amount was found for: beef; onions/);
});

test('names a food, not the sentence it was in', () => {
  assert.equal(nameFor({ name: 'pancit canton noodles', quote: 'letting the noodles absorb' }), 'noodles');
  assert.equal(nameFor({ name: 'thickened cream', quote: '1 cup double cream' }), 'double cream');
});

test('says so when the creator doesn’t name the foods', () => {
  assert.deepEqual(generalWords('Chinese sausage, fresh veggies, and crispy pork #veggies'), ['fresh veggies']);
  assert.deepEqual(generalWords('2 tbsp vegetable oil'), []);
  assert.ok(isGeneral('fresh vegetables'));
  assert.ok(!isGeneral('vegetable oil') && !isGeneral('carrot'));
  assert.match(doubts({ ingredients: [{ q: '', name: 'pork', from: 'description', quote: 'pork' }], general: ['fresh veggies'] }).join(), /only says “fresh veggies” and doesn’t write down which/);
});

test('only offers foods from the photo that aren’t listed', () => {
  const have = [{ name: 'crispy pork', quote: 'crispy pork' }, { name: 'noodles', quote: 'the noodles' }];
  assert.deepEqual(notListed(['carrot', 'pork', 'egg noodle', 'spring onion'], have), ['carrot', 'spring onion']);
});
