import type { Recipe } from '../types';
import { metaLine, tagLine, tintFor } from '../lib/recipe';
import { Photo } from './Photo';
import { IconCheck, IconClock, IconImage, IconPlus } from './Icons';

interface Props {
  recipe: Recipe;
  inWeek: boolean;
  onOpen: () => void;
  onToggleWeek: () => void;
}

export function RecipeCard({ recipe: r, inWeek, onOpen, onToggleWeek }: Props) {
  return (
    <article className="card">
      <button type="button" className="card__open" onClick={onOpen}>
        <div className="card__media">
          <Photo src={r.photos[0]} tint={tintFor(r.id)} alt={r.title} label="Recipe photo" />
          <span className="pill pill--light card__source">{r.source}</span>
          {r.photos.length > 0 && (
            <span className="pill pill--dark card__count">
              <IconImage size={12} />
              {r.photos.length}
            </span>
          )}
          {inWeek && <span className="pill pill--dark card__week">This week</span>}
        </div>
        <div className="card__body">
          <p className="small muted">{tagLine(r)}</p>
          <h3 className="card__title">{r.title}</h3>
          <p className="small muted row">
            <IconClock size={14} />
            {metaLine(r)}
          </p>
        </div>
      </button>
      <div className="card__foot">
        {inWeek ? (
          <button type="button" className="btn btn--dark btn--block" onClick={onToggleWeek}>
            <IconCheck />
            Added to this week
          </button>
        ) : (
          <button type="button" className="btn btn--block" onClick={onToggleWeek}>
            <IconPlus />
            Add to this week
          </button>
        )}
      </div>
    </article>
  );
}
