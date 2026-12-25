import { useState } from 'react';
import type { Recipe } from '../types';
import { findRecipes } from '../lib/library';
import { metaLine, tintFor } from '../lib/recipe';
import { Modal } from './Modal';
import { Photo } from './Photo';
import { IconClose, IconSearch } from './Icons';

interface Props {
  /** "Tuesday", or "this week" */
  when: string;
  /** Recipes that aren't planned yet. */
  recipes: Recipe[];
  onPick: (r: Recipe) => void;
  onClose: () => void;
}

/** Choose a recipe for a day. */
export function MealPicker({ when, recipes, onPick, onClose }: Props) {
  const [query, setQuery] = useState('');
  const visible = findRecipes(recipes, { query, filters: [], sort: 'overdue' });
  return (
    <Modal label={`Pick a meal for ${when}`} onClose={onClose} width={560}>
      <div className="row between gap">
        <h2 className="title title--sm">Pick a meal for {when}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <IconClose size={18} />
        </button>
      </div>
      <label className="search search--wide">
        <IconSearch size={18} />
        <span className="sr-only">Search recipes</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Dish or ingredients" />
      </label>
      {visible.length === 0 && <p className="muted">{recipes.length ? 'No recipes match that.' : 'Every recipe is already in this week.'}</p>}
      <ul className="picker">
        {visible.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onPick(r)}>
              <Photo src={r.photos[0]} tint={tintFor(r.id)} alt="" label="" iconSize={22} className="picker__photo" />
              <span>
                <span className="picker__title">{r.title}</span>
                <span className="small muted">{metaLine(r)}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
