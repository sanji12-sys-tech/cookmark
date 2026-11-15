import { useState } from 'react';
import type { Recipe } from '../types';
import { fmtTime, nutritionTiles, tagLine, tintFor } from '../lib/recipe';
import { Modal } from './Modal';
import { Photo } from './Photo';
import { IconCheck, IconClose, IconEdit, IconPlay, IconPlus, IconTrash, IconWarn } from './Icons';

interface Props {
  recipe: Recipe;
  inWeek: boolean;
  onClose: () => void;
  onToggleWeek: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function RecipeDetail({ recipe: r, inWeek, onClose, onToggleWeek, onEdit, onDelete }: Props) {
  const [idx, setIdx] = useState(0);
  const photoCount = r.photos.length;
  const current = Math.min(idx, Math.max(0, photoCount - 1));

  return (
    <Modal label={r.title} onClose={onClose} width={820} className="dialog--flush">
      <div className="detail__hero">
        <Photo
          src={r.photos[current]}
          tint={tintFor(r.id)}
          alt={`${r.title}, photo ${current + 1}`}
          label={photoCount ? '' : 'No photo yet'}
          iconSize={56}
        />
        <button type="button" className="icon-btn icon-btn--float" onClick={onClose} aria-label="Close">
          <IconClose size={18} />
        </button>
      </div>
      {photoCount > 1 && (
        <div className="thumbs" role="group" aria-label="Photos">
          {r.photos.map((p, i) => (
            <button key={i} type="button" className={`thumb ${i === current ? 'thumb--on' : ''}`} aria-label={`Show photo ${i + 1}`} aria-pressed={i === current} onClick={() => setIdx(i)}>
              <img src={p} alt="" referrerPolicy="no-referrer" />
            </button>
          ))}
        </div>
      )}

      <div className="detail__body">
        <div>
          <p className="small muted">
            By <strong className="strong">{r.creator}</strong> on {r.source} · {tagLine(r)}
          </p>
          <h2 className="title">{r.title}</h2>
          <p className="body-dim">
            {fmtTime(r.minutes)} · serves {r.servings} · {r.ingredients.length} ingredients
          </p>
        </div>

        <div className="row wrap gap">
          <a className="btn btn--dark btn--lg" href={r.link} target="_blank" rel="noopener noreferrer">
            <IconPlay />
            Watch the tutorial on {r.source}
          </a>
          <button type="button" className="btn btn--lg" onClick={onToggleWeek}>
            {inWeek ? (
              <>
                <IconCheck className="clay" />
                In this week · remove
              </>
            ) : (
              <>
                <IconPlus />
                Add to this week
              </>
            )}
          </button>
        </div>

        <section className="panel">
          <div className="row between wrap gap-sm">
            <h3 className="heading">Nutrition</h3>
            <span className="small muted">Estimated per serving · serves {r.servings}</span>
          </div>
          {r.nutrition ? (
            <div className="tiles">
              {nutritionTiles(r.nutrition).map((t) => (
                <div key={t.label} className={`tile ${t.high ? 'tile--high' : ''}`}>
                  <p className="tile__label">
                    {t.label}
                    {t.high && <span className="sr-only"> (high)</span>}
                  </p>
                  <p className="tile__value">
                    {t.value}
                    <span> {t.unit}</span>
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted small">No nutrition yet. Import from a link to have AI estimate it.</p>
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
              <span className="small muted">None of the common allergens found</span>
            )}
          </div>
        </section>

        <section className="panel">
          <h3 className="heading">Ingredients</h3>
          <ul className="ing-list">
            {r.ingredients.map((i, n) => (
              <li key={n}>
                <span className="muted">{i.q}</span>
                <span>{i.name}</span>
              </li>
            ))}
          </ul>
        </section>

        <div className="row between wrap gap-sm">
          <button type="button" className="btn" onClick={onEdit}>
            <IconEdit />
            Edit recipe
          </button>
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => {
              if (window.confirm(`Delete "${r.title}"? This can't be undone.`)) onDelete();
            }}
          >
            <IconTrash />
            Delete
          </button>
        </div>
      </div>
    </Modal>
  );
}
