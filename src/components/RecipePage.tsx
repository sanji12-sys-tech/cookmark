import { useEffect, useState } from 'react';
import type { PlanEntry, Recipe, RecipeSource } from '../types';
import { actions } from '../lib/store';
import { safeLink } from '../lib/links';
import { byGroup, fmtClock, fmtTime, neverChecked, nutritionTiles, tagLine, tintFor, youtubeId } from '../lib/recipe';
import { scaleAmount } from '../lib/quantity';
import { baseServings } from '../lib/plan';
import { currentCooking, keepCooking } from '../lib/cooking';
import { go, href } from '../lib/router';
import { toast } from '../lib/toast';
import { Photo } from './Photo';
import { Stepper } from './Stepper';
import { BackLink } from './BackLink';
import { IconCheck, IconEdit, IconHeart, IconPlay, IconPlus, IconPrint, IconTrash, IconWarn } from './Icons';

interface Props {
  recipe: Recipe;
  planned: PlanEntry | undefined;
  onToggleWeek: () => void;
}

const CAME_FROM: Record<RecipeSource['kind'], string> = {
  pasted: 'text you pasted',
  screenshot: 'your screenshots',
  page: 'the recipe page',
  description: 'the video description',
  onscreen: 'the words on the video',
  'creator-comment': 'the creator’s own comment',
  captions: 'the video’s captions',
  'viewer-comment': 'a viewer’s comment'
};

const daysAgo = (at: number) => {
  const days = Math.floor((new Date().setHours(23, 59, 59, 999) - at) / 86400000);
  return days < 1 ? 'today' : days === 1 ? 'yesterday' : days < 60 ? `${days} days ago` : new Date(at).toLocaleDateString('en-AU', { month: 'long', year: 'numeric' });
};

export function RecipePage({ recipe: r, planned, onToggleWeek }: Props) {
  const base = baseServings(r);
  const [makes, setMakes] = useState(planned?.servings ?? base);
  const [photo, setPhoto] = useState(0);
  /** Where the video is playing from, in seconds; null while the photo shows. */
  const [playFrom, setPlayFrom] = useState<number | null>(null);
  const [notes, setNotes] = useState(r.notes ?? '');
  useEffect(() => setNotes(r.notes ?? ''), [r.notes]);

  const video = youtubeId(r.link);
  const link = safeLink(r.link);
  const steps = r.steps ?? [];
  const factor = makes / base;
  const current = Math.min(photo, Math.max(0, r.photos.length - 1));
  const inProgress = currentCooking();
  const resume = inProgress?.id === r.id && steps.length > 0 ? inProgress : null;

  const saveNotes = () => {
    if (notes.trim() !== (r.notes ?? '')) actions.patchRecipe(r.id, { notes: notes.trim() });
  };
  const watch = (at: number) => {
    setPlayFrom(at);
    document.getElementById('media')?.scrollIntoView({ block: 'nearest' });
  };
  const remove = () => {
    const undo = actions.deleteRecipe(r.id);
    go(href.library, { replace: true });
    toast(`Deleted “${r.title}”`, { label: 'Undo', run: undo });
  };

  return (
    <main className="page recipe" tabIndex={-1}>
      <BackLink to={href.library} label="Recipes" />

      <div className="recipe__top">
        <div className="recipe__media" id="media">
          {playFrom !== null && video ? (
            <iframe
              key={playFrom}
              className="recipe__video"
              src={`https://www.youtube-nocookie.com/embed/${video}?autoplay=1&playsinline=1&rel=0&start=${playFrom}`}
              title={`Video: ${r.title}`}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          ) : (
            <Photo first key={r.photos[current]} src={r.photos[current]} tint={tintFor(r.id)} alt={r.title} label={r.photos.length ? '' : 'No photo yet'} iconSize={56} className="recipe__photo" />
          )}
          {r.photos.length > 1 && (
            <div className="thumbs" role="group" aria-label="Photos">
              {r.photos.map((p, i) => (
                <button
                  key={i}
                  type="button"
                  className={`thumb ${i === current && playFrom === null ? 'thumb--on' : ''}`}
                  aria-label={`Show photo ${i + 1}`}
                  aria-pressed={i === current && playFrom === null}
                  onClick={() => {
                    setPhoto(i);
                    setPlayFrom(null);
                  }}
                >
                  <img src={p} alt="" referrerPolicy="no-referrer" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="recipe__intro">
          <h1 className="display">{r.title}</h1>
          <p className="body-dim">
            By {r.creator}
            {r.sample ? '' : ` on ${r.source}`}
          </p>
          <p className="small muted">
            {[fmtTime(r.minutes), tagLine(r), r.timesCooked ? `cooked ${r.timesCooked === 1 ? 'once' : `${r.timesCooked} times`}, last ${daysAgo(r.lastCooked ?? 0)}` : ''].filter(Boolean).join(' · ')}
          </p>
          <div className="row wrap gap">
            {steps.length > 0 && (
              <a className="btn btn--dark btn--lg" href={href.cook(r.id)} onClick={() => !resume && keepCooking({ id: r.id, step: 0, makes, timers: [], at: Date.now() })}>
                {resume ? `Continue from step ${resume.step + 1}` : 'Start cooking'}
              </a>
            )}
            {video ? (
              <button type="button" className={`btn btn--lg ${steps.length ? '' : 'btn--dark'}`} onClick={() => watch(0)}>
                <IconPlay />
                Watch the video
              </button>
            ) : (
              link && (
                <a className={`btn btn--lg ${steps.length ? '' : 'btn--dark'}`} href={link} target="_blank" rel="noopener noreferrer">
                  {/results\?search_query/.test(r.link) ? 'Find a video' : r.source === 'Web' ? 'Open the recipe page' : `Open on ${r.source}`}
                </a>
              )
            )}
            <button type="button" className="btn btn--lg" onClick={onToggleWeek} aria-pressed={!!planned}>
              {planned ? <IconCheck /> : <IconPlus />}
              {planned ? 'In this week' : 'Add to this week'}
            </button>
            <button type="button" className="icon-btn" onClick={() => actions.patchRecipe(r.id, { favourite: !r.favourite })} aria-pressed={!!r.favourite} aria-label="Favourite" title="Favourite">
              <IconHeart size={20} filled={r.favourite} className={r.favourite ? 'clay' : ''} />
            </button>
          </div>
        </div>
      </div>

      {neverChecked(r) && (
        <div className="notice">
          <IconWarn size={20} className="warn" />
          <div>
            <p className="strong">These ingredients were never checked against the video.</p>
            <p className="small">An earlier version of the import could guess ingredients. Check them now, and look over the result before anything is saved.</p>
          </div>
          <a className="btn" href={href.recheck(r.id)}>
            Check the source
          </a>
        </div>
      )}

      <div className="recipe__cols">
        <section className="recipe__ingredients" aria-label="Ingredients">
          <div className="row between wrap gap">
            <h2 className="heading">Ingredients</h2>
            <Stepper value={makes} unit={r.servings ? 'servings' : 'batches'} onChange={setMakes} />
          </div>
          {r.ingredients.length === 0 && <p className="muted">No ingredients saved. Use Edit to add them.</p>}
          {byGroup(r.ingredients).map((g, n) => (
            <div key={n}>
              {g.group && <h3 className="group">{g.group}</h3>}
              <ul className="ing-list">
                {g.items.map((i, k) => (
                  <li key={k}>
                    <span className="ing-list__q">{scaleAmount(i.q, factor)}</span>
                    <span>{i.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <Provenance r={r} />
        </section>

        <section className="recipe__method" aria-label="Method">
          <h2 className="heading">Method</h2>
          {steps.length ? (
            <ol className="method">
              {steps.map((s, n) => (
                <li key={n}>
                  <p>{s.text}</p>
                  {s.at !== undefined && video && (
                    <button type="button" className="btn btn--small" onClick={() => watch(s.at!)}>
                      <IconPlay size={12} />
                      Watch from {fmtClock(s.at)}
                    </button>
                  )}
                </li>
              ))}
            </ol>
          ) : (
            <p className="muted">
              No steps saved{video ? ', so follow the video' : ''}. Add them with Edit to use cook mode, with one step at a time and timers.
            </p>
          )}

          <label className="field notes-field">
            <span className="heading">Your notes</span>
            <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveNotes} placeholder="Less chilli next time, double the sauce…" />
          </label>
        </section>
      </div>

      <section className="panel" aria-label="Nutrition">
        <div className="row between wrap gap-sm">
          <h2 className="heading">Nutrition</h2>
          <span className="small muted">Estimated, per serving</span>
        </div>
        {r.nutrition ? (
          <div className="tiles">
            {nutritionTiles(r.nutrition).map((t) => (
              <div key={t.label} className={`tile ${t.high ? 'tile--high' : ''}`}>
                <p className="tile__label">
                  {t.label}
                  {t.high && ' (high)'}
                </p>
                <p className="tile__value">
                  {t.value}
                  <span> {t.unit}</span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted small">No nutrition saved for this recipe.</p>
        )}
        <div className="row wrap gap-sm allergens">
          <span className="row strong">
            <IconWarn className="warn" />
            Allergens
          </span>
          {r.allergens.length ? (
            r.allergens.map((a) => (
              <span key={a} className="pill pill--warn">
                {a}
              </span>
            ))
          ) : (
            <span className="small muted">None noted. Always check the labels.</span>
          )}
        </div>
      </section>

      <div className="row wrap gap-sm">
        <a className="btn" href={href.edit(r.id)}>
          <IconEdit />
          Edit recipe
        </a>
        <button type="button" className="btn" onClick={() => window.print()}>
          <IconPrint />
          Print
        </button>
        <button type="button" className="btn btn--quiet" onClick={remove}>
          <IconTrash />
          Delete
        </button>
      </div>
    </main>
  );
}

/** One line under the ingredients saying where they were copied from. */
function Provenance({ r }: { r: Recipe }) {
  if (!r.sources?.length) return null;
  return (
    <p className="small muted provenance">
      Copied from{' '}
      {r.sources.map((s, n) => (
        <span key={n}>
          {n > 0 && ' and '}
          {safeLink(s.url) ? (
            <a href={safeLink(s.url)} target="_blank" rel="noopener noreferrer">
              {CAME_FROM[s.kind]}
              {s.kind === 'page' ? ` (${s.label})` : ''}
            </a>
          ) : (
            CAME_FROM[s.kind]
          )}
        </span>
      ))}
      .
    </p>
  );
}
