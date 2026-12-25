import { useState, type FormEvent } from 'react';
import type { ExtraItem } from '../types';
import type { useTicks } from '../lib/ticks';
import { groupByAisle, type ShoppingItem } from '../lib/shopping';
import { href } from '../lib/router';
import { newId } from '../lib/recipe';
import { toast } from '../lib/toast';
import { IconChecklist, IconClose, IconPdf, IconPlus, IconSearch } from './Icons';

interface Props {
  items: ShoppingItem[];
  extras: ExtraItem[];
  mealCount: number;
  ticks: ReturnType<typeof useTicks>;
  onExtras: (items: ExtraItem[]) => void;
  onNotes: () => void;
}

/** The shopping list, made for one hand in the supermarket. */
export function ShopView({ items, extras, mealCount, ticks, onExtras, onNotes }: Props) {
  const { ticked, setTick, clearTicks, restoreTicks } = ticks;
  // Only ticks for items on this week's list count (old ones are ignored).
  const left = items.filter((s) => !ticked[s.key]);
  const tickedCount = items.length - left.length;

  // Search by ingredient name, to check an amount quickly in the shop.
  // (Not dish names: "garlic" would then list everything in Garlic Butter Salmon.)
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const [adding, setAdding] = useState('');

  // Live summary: shows up once half the list is ticked, so you can spot
  // anything you missed before leaving the shop.
  const [leftOnly, setLeftOnly] = useState(false);
  const showBar = items.length > 0 && tickedCount * 2 >= items.length;
  const onlyLeft = leftOnly && showBar;
  const visible = items.filter((s) => (!q || s.name.toLowerCase().includes(q)) && (!onlyLeft || !ticked[s.key]));

  const add = (e: FormEvent) => {
    e.preventDefault();
    const name = adding.trim();
    if (!name) return;
    onExtras([...extras, { id: newId(), name: name[0].toUpperCase() + name.slice(1) }]);
    setAdding('');
  };
  const removeExtra = (id: string) => {
    const before = extras;
    onExtras(extras.filter((x) => x.id !== id));
    toast('Removed from the list', { label: 'Undo', run: () => onExtras(before) });
  };
  const clear = () => {
    const before = ticked;
    clearTicks();
    toast('All ticks cleared', { label: 'Undo', run: () => restoreTicks(before) });
  };

  return (
    <main className={showBar ? 'page page--with-bar' : 'page'} tabIndex={-1}>
      <section className="page__head">
        <div>
          <h1 className="display">Shopping list</h1>
          <p className="lead">
            {items.length === 0
              ? 'Nothing to buy yet'
              : `${items.length} ${items.length === 1 ? 'item' : 'items'}${mealCount ? ` for ${mealCount} ${mealCount === 1 ? 'meal' : 'meals'}` : ''}, by supermarket aisle`}
          </p>
        </div>
        {items.length > 0 && (
          <div className="row wrap gap">
            <button type="button" className="btn btn--dark" onClick={onNotes}>
              <IconChecklist />
              Send to Apple Notes
            </button>
            <button type="button" className="btn" onClick={() => window.print()}>
              <IconPdf />
              Export PDF
            </button>
            {tickedCount > 0 && (
              <button type="button" className="btn" onClick={clear}>
                Clear ticks
              </button>
            )}
          </div>
        )}
      </section>

      <div className="shop-tools">
        {items.length > 0 && (
          <label className="search">
            <IconSearch size={18} />
            <span className="sr-only">Search the shopping list</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find an ingredient" />
          </label>
        )}
        <form className="search shop-add" onSubmit={add}>
          <IconPlus size={18} />
          <label htmlFor="extra" className="sr-only">
            Add your own item
          </label>
          <input id="extra" type="text" maxLength={120} enterKeyHint="done" value={adding} onChange={(e) => setAdding(e.target.value)} placeholder="Add your own, like dish soap" />
          {adding.trim() && (
            <button type="submit" className="btn">
              Add
            </button>
          )}
        </form>
      </div>

      {items.length === 0 && (
        <div className="empty">
          <p className="heading">Your list builds itself</p>
          <p className="muted">Add meals to this week and their ingredients appear here, sorted by aisle.</p>
          <a className="btn btn--dark" href={href.week}>
            Plan the week
          </a>
        </div>
      )}
      {items.length > 0 && visible.length === 0 && <p className="muted">{q ? `No ingredients match “${query.trim()}”.` : 'Everything is ticked.'}</p>}

      <div className="shop">
        {groupByAisle(visible).map((g) => (
          <section key={g.aisle} className="shop__group" aria-label={g.aisle}>
            <h2 className="shop__aisle">{g.aisle}</h2>
            <ul className="shop__list">
              {g.items.map((s) => (
                <li key={s.key} className={ticked[s.key] ? 'is-ticked' : ''}>
                  <label>
                    <input type="checkbox" checked={!!ticked[s.key]} onChange={(e) => setTick(s.key, e.target.checked)} />
                    <span className="shop__text">
                      <span className="shop__name">
                        {s.name}
                        {s.total && <span className="shop__total">{s.total}</span>}
                      </span>
                      {s.perDish.map((d, n) => (
                        <span key={n} className="shop__use">
                          <span className="swatch" style={{ background: d.colour }} />
                          {d.amounts} for {d.recipe}
                        </span>
                      ))}
                    </span>
                  </label>
                  {s.extraId && (
                    <button type="button" className="shop__remove" onClick={() => removeExtra(s.extraId!)} aria-label={`Remove ${s.name}`}>
                      <IconClose />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {showBar && (
        <div className="shop-bar" role="status" aria-live="polite">
          <div className="shop-bar__inner">
            {left.length === 0 ? (
              <p className="shop-bar__count">All {items.length} ticked. Nothing missed.</p>
            ) : (
              <>
                <div className="shop-bar__text">
                  <p className="shop-bar__count">
                    {tickedCount} of {items.length} ticked, <strong>{left.length} left</strong>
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
