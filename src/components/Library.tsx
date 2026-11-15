import { useMemo, useState } from 'react';
import type { Recipe, Tag } from '../types';
import { isHighProtein } from '../lib/recipe';
import { RecipeCard } from './RecipeCard';
import { IconArrow, IconSearch } from './Icons';

type Filter = 'all' | 'quick' | 'protein' | Tag;

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'quick', label: '30 min or less' },
  { id: 'protein', label: 'High protein' },
  { id: 'filipino', label: 'Filipino' },
  { id: 'rice', label: 'Best with rice' },
  { id: 'beef', label: 'Beef' },
  { id: 'mealprep', label: 'Meal prep' }
];

interface Props {
  recipes: Recipe[];
  week: string[];
  weekSummary: string;
  onOpen: (id: string) => void;
  onToggleWeek: (id: string) => void;
  onGoWeek: () => void;
}

export function Library({ recipes, week, weekSummary, onOpen, onToggleWeek, onGoWeek }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return recipes.filter((r) => {
      if (filter === 'quick' && r.minutes > 30) return false;
      if (filter === 'protein' && !isHighProtein(r)) return false;
      if (filter !== 'all' && filter !== 'quick' && filter !== 'protein' && !r.tags.includes(filter)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.creator.toLowerCase().includes(q) ||
        r.ingredients.some((i) => i.name.toLowerCase().includes(q))
      );
    });
  }, [recipes, query, filter]);

  return (
    <main className="page">
      <section className="page__head">
        <div>
          <p className="small muted">{recipes.length} saved recipes</p>
          <h1 className="display">What are we cooking this week?</h1>
        </div>
        <button type="button" className="btn btn--soft" onClick={onGoWeek}>
          <span className="dot" />
          {weekSummary}
          <IconArrow />
        </button>
      </section>

      <section className="tools">
        <label className="search">
          <IconSearch size={18} />
          <span className="sr-only">Search recipes</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by dish, ingredient or creator" />
        </label>
        <div className="chips" role="group" aria-label="Filter recipes">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={`chip ${filter === f.id ? 'chip--on' : ''}`} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      </section>

      {visible.length === 0 ? (
        <div className="empty">
          <p className="heading">No recipes match that</p>
          <p className="muted">Try another ingredient, or clear the filter.</p>
        </div>
      ) : (
        <div className="grid">
          {visible.map((r) => (
            <RecipeCard key={r.id} recipe={r} inWeek={week.includes(r.id)} onOpen={() => onOpen(r.id)} onToggleWeek={() => onToggleWeek(r.id)} />
          ))}
        </div>
      )}
    </main>
  );
}
