import type { Recipe } from '../types';
import { metaLine, tagLine, tintFor } from '../lib/recipe';
import { href } from '../lib/router';
import { Photo } from './Photo';
import { IconCheck, IconHeart, IconPlus } from './Icons';

interface Props {
  recipe: Recipe;
  inWeek: boolean;
  onToggleWeek: () => void;
}

export function RecipeCard({ recipe: r, inWeek, onToggleWeek }: Props) {
  return (
    <article className="card">
      <a className="card__open" href={href.recipe(r.id)}>
        <div className="card__media">
          <Photo src={r.photos[0]} tint={tintFor(r.id)} alt="" label="" />
          {r.favourite && (
            <span className="pill pill--light card__fave">
              <IconHeart size={14} filled className="clay" />
              <span className="sr-only">Favourite</span>
            </span>
          )}
        </div>
        <div className="card__body">
          <h2 className="card__title">{r.title}</h2>
          <p className="small muted">{metaLine(r)}</p>
          <p className="small muted">{tagLine(r)}</p>
        </div>
      </a>
      <div className="card__foot">
        <button type="button" className={`btn btn--block ${inWeek ? 'btn--chosen' : ''}`} onClick={onToggleWeek} aria-pressed={inWeek} aria-label={`${inWeek ? 'In this week' : 'Add to this week'}: ${r.title}`}>
          {inWeek ? <IconCheck className="clay" /> : <IconPlus />}
          {inWeek ? 'In this week' : 'Add to this week'}
        </button>
      </div>
    </article>
  );
}
