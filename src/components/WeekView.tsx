import { useState } from 'react';
import type { PlanEntry, Recipe } from '../types';
import { baseServings, DAYS, spreadOut, today, type Meal } from '../lib/plan';
import { metaLine, tintFor } from '../lib/recipe';
import { href } from '../lib/router';
import { MealPicker } from './MealPicker';
import { Photo } from './Photo';
import { Stepper } from './Stepper';
import { IconCart, IconClose, IconPlus } from './Icons';

interface Props {
  recipes: Recipe[];
  plan: PlanEntry[];
  meals: Meal[];
  itemCount: number;
  summary: string;
  onPlan: (plan: PlanEntry[]) => void;
  onRemove: (r: Recipe) => void;
  onNewWeek: () => void;
}

/** The week, day by day. */
export function WeekView({ recipes, plan, meals, itemCount, summary, onPlan, onRemove, onNewWeek }: Props) {
  /** Which day you're picking a meal for; undefined when the picker is closed. */
  const [picking, setPicking] = useState<number | null | undefined>(undefined);
  const change = (id: string, patch: Partial<PlanEntry>) => onPlan(plan.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const loose = meals.filter((m) => m.day === null);
  const now = today();

  const meal = ({ recipe: r, day, makes }: Meal) => (
    <article key={r.id} className="meal">
      <a href={href.recipe(r.id)} className="meal__open">
        <Photo src={r.photos[0]} tint={tintFor(r.id)} alt="" label="" iconSize={26} className="meal__photo" />
        <span>
          <span className="meal__title">{r.title}</span>
          <span className="small muted">{metaLine(r)}</span>
        </span>
      </a>
      <div className="meal__tools">
        <label className="select">
          <span className="sr-only">Day for {r.title}</span>
          <select value={day ?? ''} onChange={(e) => change(r.id, { day: e.target.value === '' ? null : Number(e.target.value) })}>
            <option value="">Any day</option>
            {DAYS.map((d, n) => (
              <option key={d} value={n}>
                {d}
              </option>
            ))}
          </select>
        </label>
        <Stepper value={makes} unit={r.servings ? 'servings' : 'batches'} onChange={(n) => change(r.id, { servings: n === baseServings(r) ? null : n })} />
      </div>
      <button type="button" className="icon-btn" onClick={() => onRemove(r)} aria-label={`Remove ${r.title} from this week`}>
        <IconClose />
      </button>
    </article>
  );

  return (
    <main className="page" tabIndex={-1}>
      <section className="page__head">
        <div>
          <h1 className="display">This week</h1>
          <p className="lead">{summary}</p>
        </div>
        {meals.length > 0 && (
          <div className="row wrap gap">
            <a className="btn btn--dark" href={href.shop}>
              <IconCart />
              Shopping list ({itemCount})
            </a>
            {loose.length > 0 && (
              <button type="button" className="btn" onClick={() => onPlan(spreadOut(plan))}>
                Spread over the week
              </button>
            )}
            <button type="button" className="btn" onClick={onNewWeek}>
              Start a new week
            </button>
          </div>
        )}
      </section>

      <div className="days">
        {loose.length > 0 && (
          <section className="day" aria-label="Any day">
            <h2 className="day__name">Any day</h2>
            <div className="day__meals">{loose.map(meal)}</div>
          </section>
        )}
        {DAYS.map((name, n) => {
          const list = meals.filter((m) => m.day === n);
          return (
            <section key={name} className={`day ${n === now ? 'day--today' : ''}`} aria-label={name}>
              <h2 className="day__name">
                {name}
                {n === now && <span className="day__today">Today</span>}
              </h2>
              <div className="day__meals">
                {list.map(meal)}
                <button type="button" className="add-more" onClick={() => setPicking(n)} aria-label={`Add a meal for ${name}`}>
                  <IconPlus />
                  {list.length ? 'Add another' : 'Add a meal'}
                </button>
              </div>
            </section>
          );
        })}
      </div>

      {picking !== undefined && (
        <MealPicker
          when={picking === null ? 'this week' : DAYS[picking]}
          recipes={recipes.filter((r) => !plan.some((p) => p.id === r.id))}
          onClose={() => setPicking(undefined)}
          onPick={(r) => {
            onPlan([...plan, { id: r.id, day: picking, servings: null }]);
            setPicking(undefined);
          }}
        />
      )}
    </main>
  );
}
