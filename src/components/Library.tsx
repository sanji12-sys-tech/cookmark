import { useMemo } from 'react';
import type { PlanEntry, Recipe } from '../types';
import { DAYS, today, type Meal } from '../lib/plan';
import { FILTERS, findRecipes, SORTS, type Finding, type Sort } from '../lib/library';
import { metaLine, tintFor } from '../lib/recipe';
import { href } from '../lib/router';
import { Photo } from './Photo';
import { RecipeCard } from './RecipeCard';
import { IconSearch } from './Icons';

interface Props {
  recipes: Recipe[];
  plan: PlanEntry[];
  meals: Meal[];
  finding: Finding;
  onFind: (f: Finding) => void;
  onToggleWeek: (r: Recipe) => void;
}

export function Library({ recipes, plan, meals, finding, onFind, onToggleWeek }: Props) {
  const visible = useMemo(() => findRecipes(recipes, finding), [recipes, finding]);
  const planned = new Set(plan.map((p) => p.id));
  const { query, filters, sort } = finding;
  const looking = !!query.trim() || filters.length > 0;
  const tonight = meals.filter((m) => m.day === today());

  return (
    <main className="page" tabIndex={-1}>
      {!looking && tonight.length > 0 ? (
        <section className="tonight" aria-label="Tonight’s meal">
          <Photo first src={tonight[0].recipe.photos[0]} tint={tintFor(tonight[0].recipe.id)} alt="" label="" iconSize={56} className="tonight__photo" />
          <div className="tonight__text">
            <p className="body-dim">{DAYS[today()]}’s meal</p>
            <h1 className="display">{tonight.map((m) => m.recipe.title).join(' and ')}</h1>
            <p className="body-dim">{metaLine(tonight[0].recipe)}</p>
            <div className="row wrap gap">
              <a className="btn btn--dark btn--lg" href={href.recipe(tonight[0].recipe.id)}>
                Open the recipe
              </a>
              <a className="btn btn--lg" href={href.week}>
                See the week
              </a>
            </div>
          </div>
        </section>
      ) : (
        <h1 className="display page__title">What are we cooking this week?</h1>
      )}

      <section className="tools" aria-label="Find a recipe">
        <label className="search">
          <IconSearch size={18} />
          <span className="sr-only">Search recipes</span>
          <input type="search" value={query} onChange={(e) => onFind({ ...finding, query: e.target.value })} placeholder="Dish or ingredients" />
        </label>
        <div className="chips chips--scroll" role="group" aria-label="Show only">
          {FILTERS.map((f) => {
            const on = filters.includes(f.id);
            return (
              <button key={f.id} type="button" className={`chip ${on ? 'chip--on' : ''}`} aria-pressed={on} onClick={() => onFind({ ...finding, filters: on ? filters.filter((x) => x !== f.id) : [...filters, f.id] })}>
                {f.label}
              </button>
            );
          })}
        </div>
        <div className="row between gap">
          <p className="small muted" role="status">
            {looking ? `${visible.length} of ${recipes.length} recipes` : `${recipes.length} saved ${recipes.length === 1 ? 'recipe' : 'recipes'}`}
          </p>
          <label className="select">
            <span className="sr-only">Sort by</span>
            <select value={sort} onChange={(e) => onFind({ ...finding, sort: e.target.value as Sort })}>
              {Object.entries(SORTS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      {recipes.length === 0 ? (
        <div className="empty">
          <p className="heading">No recipes yet</p>
          <p className="muted">Paste a YouTube, TikTok or recipe page link to save your first one.</p>
          <a className="btn btn--dark" href={href.add}>
            Add a recipe
          </a>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <p className="heading">No recipes match that</p>
          <p className="muted">Try fewer words, or turn off a filter.</p>
          <button type="button" className="btn" onClick={() => onFind({ ...finding, query: '', filters: [] })}>
            Show all recipes
          </button>
        </div>
      ) : (
        <div className="grid">
          {visible.map((r) => (
            <RecipeCard key={r.id} recipe={r} inWeek={planned.has(r.id)} onToggleWeek={() => onToggleWeek(r)} />
          ))}
        </div>
      )}
    </main>
  );
}
