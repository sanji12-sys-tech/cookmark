import { useState } from 'react';
import { SCREENSHOTS_ON, type ImportDraft, type Recipe } from '../types';
import { cropToFood } from '../lib/photos';
import { ingredientKey, splitIngredient } from '../lib/ingredients';
import { href } from '../lib/router';
import { BackLink } from './BackLink';
import { BLANK_SEED, RecipeForm, type FormSeed } from './RecipeForm';
import { IconCheck, IconSpark } from './Icons';
import { Screenshots } from './Screenshots';

interface Props {
  /** An older recipe to read again from its link, or nothing to add a new one. */
  recheck?: Recipe;
  /** A link to start from, e.g. from an iPhone shortcut. */
  startLink?: string;
  onSave: (r: Recipe) => void;
  onCancel: () => void;
}

const keysOf = (list: { name: string }[]) => new Map(list.flatMap((i) => splitIngredient(i.name)).map((c) => [ingredientKey(c.name), c.name]));

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Add a recipe: from a link, screenshots or text you paste, or by typing it in. */
export function ImportPage({ recheck, startLink = '', onSave, onCancel }: Props) {
  const [mode, setMode] = useState<'import' | 'manual'>('import');
  const [link, setLink] = useState(recheck?.link ?? startLink);
  const [text, setText] = useState('');
  const [textOpen, setTextOpen] = useState(false);
  const [shots, setShots] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  // Goes up with each read, so the form starts over from the new result.
  const [reads, setReads] = useState(0);

  const read = async () => {
    const url = link.trim();
    const pasted = text.trim();
    if (url ? !/^https?:\/\/\S+$/i.test(url) : !pasted && !shots.length) {
      setError(url ? 'That link isn’t complete. It should start with https://' : `Add a link${SCREENSHOTS_ON ? ', a screenshot' : ''} or the recipe’s text first.`);
      return;
    }
    setError('');
    setBusy(true);
    try {
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, text: pasted, ...(shots.length ? { images: shots } : {}), ...(recheck?.photos.length ? { photo: false } : {}) })
      }).catch(() => {
        throw new Error('Can’t reach Cookmark right now. Check your connection and try again.');
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || 'Something went wrong reading that. Try again.');
      const d = data as ImportDraft;
      // Crop the cover photo to the finished dish and brighten the colours.
      if (d.photos[0]) d.photos = [await cropToFood(d.photos[0], d.photoCrop).catch(() => d.photos[0])];
      setDraft(d);
      setReads((n) => n + 1);
      setTextOpen(false);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong reading that. Try again.');
    }
    setBusy(false);
  };

  const pasteLink = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (/^https?:\/\/\S+$/.test(t)) setLink(t);
      else if (t) {
        setText(t);
        setTextOpen(true);
      }
    } catch {
      setError('Your browser didn’t allow that. Press and hold in the box, then choose Paste.');
    }
  };

  const found = draft?.ingredients.length ?? 0;
  const seed = draft && toSeed(draft, recheck);
  const showText = textOpen || (!!draft && !found);

  const textBox = (
    <label className="field">
      The recipe’s text
      <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the ingredients and method, or the video’s transcript" />
    </label>
  );
  const readButton = (label: string) => (
    <button type="button" className="btn btn--dark btn--lg" onClick={read} disabled={busy}>
      {busy ? <span className="spinner spinner--small" /> : <IconSpark className="clay" />}
      {busy ? 'Reading…' : label}
    </button>
  );

  return (
    <main className="page page--narrow" tabIndex={-1}>
      <BackLink to={recheck ? href.recipe(recheck.id) : href.library} label={recheck ? recheck.title : 'Recipes'} />
      <h1 className="display">{recheck ? 'Check the source' : 'Add a recipe'}</h1>

      {!recheck && !draft && (
        <div className="segmented" role="group" aria-label="How to add">
          <button type="button" aria-pressed={mode === 'import'} className={mode === 'import' ? 'is-on' : ''} onClick={() => setMode('import')}>
            Read it for me
          </button>
          <button type="button" aria-pressed={mode === 'manual'} className={mode === 'manual' ? 'is-on' : ''} onClick={() => setMode('manual')}>
            Type it in
          </button>
        </div>
      )}

      {mode === 'manual' && !recheck ? (
        <RecipeForm seed={{ ...BLANK_SEED, sources: [] }} submitLabel="Save recipe" onSave={onSave} onCancel={onCancel} />
      ) : (
        <>
          {!draft && (
            <div className="form">
              {recheck && (
                <p className="lead">
                  Cookmark will read the video’s page again and list only the ingredients written there. Your saved recipe stays as it is until you press Save.
                </p>
              )}
              <div className="field">
                <label htmlFor="link">YouTube, TikTok or recipe page</label>
                <span className="row wrap gap">
                  <input
                    id="link"
                    className="grow"
                    type="url"
                    value={link}
                    onChange={(e) => setLink(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), read())}
                    placeholder="https://…"
                    disabled={busy}
                  />
                  {!link && (
                    <button type="button" className="btn btn--lg" onClick={pasteLink}>
                      Paste
                    </button>
                  )}
                </span>
              </div>
              {SCREENSHOTS_ON && <Screenshots shots={shots} onChange={setShots} disabled={busy} />}
              {showText ? (
                textBox
              ) : (
                <button type="button" className="link-btn" onClick={() => setTextOpen(true)}>
                  Paste the recipe’s text instead, or as well
                </button>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div>{readButton('Read the recipe')}</div>
              <div className="hint-box" role={busy ? 'status' : undefined}>
                {busy ? (
                  <p>{shots.length ? 'Reading your screenshots twice, to catch misread amounts.' : 'Reading what the creator wrote, their recipe link and any captions.'} This can take up to a minute.</p>
                ) : (
                  <>
                    <p className="strong">Only what’s really written</p>
                    <p className="small">
                      Cookmark reads the video’s description or caption, the creator’s recipe link, YouTube comments and any subtitles it can open. Instagram and Facebook don’t let apps read their posts, so {SCREENSHOTS_ON ? 'add screenshots of those' : 'paste their caption as text'} instead. Every ingredient has to match words that were read. Anything that doesn’t is left out, and you’re told.
                    </p>
                  </>
                )}
              </div>
            </div>
          )}

          {draft && seed && (
            <>
              <section className="findings" aria-label="What Cookmark read">
                <h2 className="heading">{found ? `Found ${count(found, 'ingredient')}${draft.steps.length ? ` and ${count(draft.steps.length, 'step')}` : ''}` : 'No written ingredient list found'}</h2>
                {!found && (
                  <p>
                    {recheck ? 'Your saved recipe hasn’t changed. ' : 'Nothing has been guessed. '}
                    Open the recipe page or the video’s transcript, copy the text and paste it below{SCREENSHOTS_ON && ', or add a screenshot of it'}. If it’s only shown in the video, watch it and type the ingredients in.
                  </p>
                )}
                <ul className="sources">
                  {draft.sources.map((s, n) => (
                    <li key={n}>
                      {s.used ? <IconCheck className="clay" /> : <span className="sources__dash" aria-hidden="true" />}
                      <span>
                        {s.url ? (
                          <a href={s.url} target="_blank" rel="noopener noreferrer">
                            {s.label}
                          </a>
                        ) : (
                          s.label
                        )}
                        <span className="muted">{s.used ? ', where the ingredients came from' : ', read but not needed'}</span>
                      </span>
                    </li>
                  ))}
                  {draft.blocked.map((b) => (
                    <li key={b.url}>
                      <span className="sources__dash" aria-hidden="true" />
                      <span>
                        <a href={b.url} target="_blank" rel="noopener noreferrer">
                          {b.label}
                        </a>
                        <span className="muted">
                          {' '}
                          doesn’t let apps read it. {found ? 'For the full method, open it, copy the recipe, and paste it here.' : 'Open it yourself, copy the recipe, and paste it here.'}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                {found > 0 && draft.check.length > 0 && <DoubleCheck draft={draft} hasShots={shots.length > 0} />}
                {draft.warnings.map((w, i) => (
                  <p key={i} className="small">
                    {w}
                  </p>
                ))}
                {recheck && found > 0 && <Changes before={recheck} after={draft} />}
                {found > 0 && (
                  <details className="evidence">
                    <summary>See the exact words behind each ingredient</summary>
                    <ul>
                      {draft.ingredients.map((i, n) => (
                        <li key={n}>
                          <span>{[i.q, i.name].filter(Boolean).join(' ')}</span>
                          <q className="muted">{i.quote}</q>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
                {SCREENSHOTS_ON && (showText || shots.length > 0) && <Screenshots shots={shots} onChange={setShots} disabled={busy} />}
                {showText ? (
                  <>
                    {textBox}
                    {error && (
                      <p className="error" role="alert">
                        {error}
                      </p>
                    )}
                    <div className="row wrap gap">
                      {readButton('Read again')}
                      {found > 0 && <span className="small muted">This replaces what’s in the form below.</span>}
                    </div>
                  </>
                ) : (
                  <button type="button" className="link-btn" onClick={() => setTextOpen(true)}>
                    {SCREENSHOTS_ON ? 'Add text or screenshots and read again' : 'Paste the recipe’s text and read again'}
                  </button>
                )}
              </section>
              {(found > 0 || !recheck) && (
                <>
                  <h2 className="title title--sm">{found ? 'Check it, then save' : 'Or type it in yourself'}</h2>
                  <RecipeForm key={reads} seed={seed} submitLabel={recheck ? 'Save the checked recipe' : 'Save recipe'} onSave={onSave} onCancel={onCancel} />
                </>
              )}
            </>
          )}
        </>
      )}
    </main>
  );
}

/** The form's starting point: what was read, on top of the saved recipe when re-checking one. */
function toSeed(d: ImportDraft, old?: Recipe): FormSeed {
  const sources = d.sources.filter((s) => s.used).map(({ used: _, ...s }) => s);
  return {
    ...old,
    title: d.title || old?.title || '',
    creator: d.creator || old?.creator || '',
    source: d.source,
    link: d.link,
    minutes: d.minutes ?? old?.minutes ?? null,
    servings: d.servings ?? old?.servings ?? null,
    tags: d.tags.length ? d.tags : old?.tags ?? [],
    photos: old?.photos.length ? old.photos : d.photos,
    ingredients: d.ingredients.map(({ q, name, group }) => ({ q, name, ...(group ? { group } : {}) })),
    steps: d.steps,
    // Estimates made from the old ingredient list would be wrong now.
    nutrition: d.nutrition,
    allergens: d.allergens,
    sources
  };
}

/** Shown whenever an ingredient or amount isn't certain: what to look at, and where. */
function DoubleCheck({ draft, hasShots }: { draft: ImportDraft; hasShots: boolean }) {
  const against = draft.link ? (draft.source === 'Web' ? 'the recipe page' : 'the video') : hasShots ? 'your screenshots' : 'the original';
  return (
    <div className="changes double-check" role="note">
      <p className="strong">Double-check the ingredients against {against}</p>
      <ul>
        {draft.check.map((c, n) => (
          <li key={n}>{c}</li>
        ))}
      </ul>
      {draft.link && (
        <a className="btn" href={draft.link} target="_blank" rel="noopener noreferrer">
          Open {against}
        </a>
      )}
    </div>
  );
}

/** What a re-check would change about the saved ingredients. */
function Changes({ before, after }: { before: Recipe; after: ImportDraft }) {
  const was = keysOf(before.ingredients);
  const now = keysOf(after.ingredients);
  const gone = [...was].filter(([k]) => !now.has(k)).map(([, name]) => name);
  const added = [...now].filter(([k]) => !was.has(k)).map(([, name]) => name);
  if (!gone.length && !added.length) return <p className="small">The same ingredients as your saved recipe. Check the amounts below.</p>;
  return (
    <dl className="changes">
      {gone.length > 0 && (
        <>
          <dt>In your saved recipe, but not in the source</dt>
          <dd>{gone.join(', ')}</dd>
        </>
      )}
      {added.length > 0 && (
        <>
          <dt>In the source, but missing from your recipe</dt>
          <dd>{added.join(', ')}</dd>
        </>
      )}
    </dl>
  );
}
