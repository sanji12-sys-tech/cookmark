import type { CSSProperties } from 'react';
import type { Recipe } from '../types';
import { AISLE_COLOURS } from '../lib/aisles';
import { DAYS, makesText, type Meal } from '../lib/plan';
import { byGroup, fmtTime, metaLine } from '../lib/recipe';
import { groupByAisle, type ShoppingItem } from '../lib/shopping';

// What the printer (and "Export PDF") sees. The rest of the app is hidden on
// paper; this is hidden on screen.

/** The week on a page: meals, then the shopping list by aisle. */
export function PrintWeek({ meals, items, summary }: { meals: Meal[]; items: ShoppingItem[]; summary: string }) {
  return (
    <div className="sheet" aria-hidden="true">
      <h1>This week</h1>
      <p>{summary}</p>
      <div className="sheet__meals">
        {meals.map((m) => (
          <div key={m.recipe.id}>
            <h2>{m.recipe.title}</h2>
            <p>
              {m.day !== null && `${DAYS[m.day]} · `}
              {metaLine(m.recipe)} · {makesText(m.recipe, m.makes)}
            </p>
          </div>
        ))}
      </div>
      <h1 className="sheet__shop">Shopping list</h1>
      <div className="sheet__aisles">
        {groupByAisle(items).map((g) => (
          <section key={g.aisle}>
            <h3 style={{ '--aisle': AISLE_COLOURS[g.aisle] } as CSSProperties}>{g.aisle}</h3>
            <ul>
              {g.items.map((i) => (
                <li key={i.key}>
                  <span className="sheet__box" />
                  <span>
                    <strong>{i.name}</strong>
                    {i.total && `, ${i.total} in all:`} <span className="sheet__for">{i.forLine}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** One recipe on a page. */
export function PrintRecipe({ recipe: r }: { recipe: Recipe }) {
  return (
    <div className="sheet" aria-hidden="true">
      <h1>{r.title}</h1>
      <p>
        By {r.creator} · {fmtTime(r.minutes)} · {makesText(r)}
      </p>
      <div className="sheet__recipe">
        <div>
          <h2>Ingredients</h2>
          {byGroup(r.ingredients).map((g, n) => (
            <div key={n}>
              {g.group && <h3>{g.group}</h3>}
              <ul>
                {g.items.map((i, k) => (
                  <li key={k}>
                    {i.q} {i.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div>
          {!!r.steps?.length && (
            <>
              <h2>Method</h2>
              <ol>
                {r.steps.map((s, n) => (
                  <li key={n}>{s.text}</li>
                ))}
              </ol>
            </>
          )}
          {r.notes && (
            <>
              <h2>Notes</h2>
              <p>{r.notes}</p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
