import { useState } from 'react';
import type { Recipe } from '../types';
import { useTicks } from '../lib/ticks';
import { metaLine, tintFor } from '../lib/recipe';
import { amountText, groupByAisle, type ShoppingItem } from '../lib/shopping';
import { AISLE_COLOURS } from '../lib/aisles';
import type { CSSProperties } from 'react';
import { Photo } from './Photo';
import { IconCart, IconChecklist, IconClose, IconPdf, IconPlay, IconPlus, IconSearch } from './Icons';

interface Props {
  recipes: Recipe[];
  shopping: ShoppingItem[];
  summary: string;
  onOpen: (id: string) => void;
  onRemove: (id: string) => void;
  onBrowse: () => void;
  onNotes: () => void;
}

export function WeekView({ recipes, shopping, summary, onOpen, onRemove, onBrowse, onNotes }: Props) {
  const { ticked, setTick, clearTicks } = useTicks();
  // Only ticks for items on this week's list count (old ones are ignored).
  const tickedCount = shopping.filter((s) => ticked[s.key]).length;

  // Search by ingredient name, to check an amount quickly in the shop.
  // (Not dish names: "garlic" would then list everything in Garlic Butter Salmon.)
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  // Live summary: shows up once half the list is ticked, so you can spot
  // anything you missed before leaving the shop.
  const [leftOnly, setLeftOnly] = useState(false);
  const left = shopping.filter((s) => !ticked[s.key]);
  const showBar = shopping.length > 0 && tickedCount * 2 >= shopping.length;
  const onlyLeft = leftOnly && showBar;

  const visible = shopping.filter((s) => (!q || s.name.toLowerCase().includes(q)) && (!onlyLeft || !ticked[s.key]));

  const confirmClear = () => {
    if (window.confirm('Untick everything and start a fresh shop?')) clearTicks();
  };

  return (
    <main className={showBar ? 'page page--with-bar' : 'page'}>
      <section className="page__head">
        <div>
          <p className="small muted">Meal plan</p>
          <h1 className="display">This week</h1>
          <p className="lead">{summary}</p>
        </div>
        {recipes.length > 0 && (
          <div className="row wrap gap no-print">
            <button type="button" className="btn" onClick={() => window.print()}>
              <IconPdf />
              Export PDF
            </button>
            <button type="button" className="btn btn--dark" onClick={onNotes}>
              <IconChecklist />
              Send to Apple Notes
            </button>
          </div>
        )}
      </section>

      {recipes.length === 0 ? (
        <div className="empty">
          <p className="heading">Nothing planned yet</p>
          <p className="muted">Pick a few recipes and your shopping list builds itself.</p>
          <button type="button" className="btn btn--dark" onClick={onBrowse}>
            Browse recipes
          </button>
        </div>
      ) : (
        <div className="week">
          <section aria-label="Planned meals" className="week__meals">
            {recipes.map((r, i) => (
              <article key={r.id} className="meal print-plain">
                <Photo src={r.photos[0]} tint={tintFor(r.id)} alt={r.title} label="" iconSize={30} className="meal__photo no-print" />
                <div className="meal__text">
                  <p className="small muted">
                    Meal {i + 1} · by {r.creator} on {r.source}
                  </p>
                  <h3 className="meal__title">{r.title}</h3>
                  <p className="small muted">{metaLine(r)}</p>
                </div>
                <div className="row wrap gap-sm no-print">
                  <a className="btn btn--dark" href={r.link} target="_blank" rel="noopener noreferrer">
                    <IconPlay size={14} />
                    Watch
                  </a>
                  <button type="button" className="btn" onClick={() => onOpen(r.id)}>
                    Details
                  </button>
                  <button type="button" className="icon-btn" onClick={() => onRemove(r.id)} aria-label={`Remove ${r.title} from this week`}>
                    <IconClose />
                  </button>
                </div>
              </article>
            ))}
            <button type="button" className="add-more no-print" onClick={onBrowse}>
              <IconPlus />
              Add another meal
            </button>
          </section>

          <aside aria-label="Shopping list" className="shop print-plain">
            <div className="row between gap-sm">
              <div className="row gap-sm">
                <IconCart size={20} className="clay" />
                <h2 className="heading">Shopping list</h2>
              </div>
              {tickedCount > 0 && (
                <button type="button" className="btn no-print" onClick={confirmClear}>
                  Clear ticks
                </button>
              )}
            </div>
            <p className="small muted shop__sub">{shopping.length} items, grouped by supermarket aisle</p>
            <label className="search shop__search no-print">
              <IconSearch size={18} />
              <span className="sr-only">Search the shopping list</span>
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search an ingredient, e.g. garlic" />
            </label>
            {visible.length === 0 && (
              <p className="muted shop__none">{q ? `No ingredients match “${query.trim()}”.` : 'Everything is ticked.'}</p>
            )}
            <div className="shop__groups">
              {groupByAisle(visible).map((g) => (
                <section key={g.aisle} className="shop__group" aria-label={g.aisle}>
                  {/* --aisle is only used by the print styles: pastel bands in the PDF. */}
                  <h3 className="shop__aisle" style={{ '--aisle': AISLE_COLOURS[g.aisle] } as CSSProperties}>
                    {g.aisle}
                  </h3>
                  <ul className="shop__list">
                    {g.items.map((s) => (
                      <li key={s.key}>
                        <label className={ticked[s.key] ? 'is-ticked' : ''}>
                          <input type="checkbox" checked={!!ticked[s.key]} onChange={(e) => setTick(s.key, e.target.checked)} />
                          <span className="shop__text">
                            <span className="shop__name">{s.name}</span>
                            {s.uses.map((u, n) => (
                              <span key={n} className="shop__use">
                                <span className="swatch" style={{ background: u.colour }} />
                                {amountText(u)} for {u.recipe}
                              </span>
                            ))}
                          </span>
                        </label>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </aside>
        </div>
      )}

      {showBar && (
        <div className="shop-bar no-print" role="status" aria-live="polite">
          <div className="shop-bar__inner">
            {left.length === 0 ? (
              <p className="shop-bar__count">All {shopping.length} ticked. Nothing missed.</p>
            ) : (
              <>
                <div className="shop-bar__text">
                  <p className="shop-bar__count">
                    {tickedCount} of {shopping.length} ticked · <strong>{left.length} left</strong>
                  </p>
                  <p className="shop-bar__left">
                    {left.slice(0, 6).map((s) => s.name).join(', ')}
                    {left.length > 6 ? ` and ${left.length - 6} more` : ''}
                  </p>
                </div>
                <button type="button" className="btn" aria-pressed={leftOnly} onClick={() => setLeftOnly((v) => !v)}>
                  {leftOnly ? 'Show everything' : 'Show only what’s left'}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
