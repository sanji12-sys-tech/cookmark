import { useEffect, useMemo, useState } from 'react';
import type { PlanEntry, Recipe } from './types';
import { actions, useCookmark } from './lib/store';
import { fmtTime } from './lib/recipe';
import { buildShoppingList } from './lib/shopping';
import { baseServings, mealsOf } from './lib/plan';
import { back, go, href, useRoute, type Route } from './lib/router';
import { useTicks } from './lib/ticks';
import { useTheme } from './lib/theme';
import { toast } from './lib/toast';
import { forget, keep } from './lib/unfinished';
import type { Finding } from './lib/library';
import { Library } from './components/Library';
import { WeekView } from './components/WeekView';
import { ShopView } from './components/ShopView';
import { RecipePage } from './components/RecipePage';
import { ImportPage } from './components/ImportPage';
import { RecipeForm } from './components/RecipeForm';
import { CookMode } from './components/CookMode';
import { NotesModal } from './components/NotesModal';
import { PrintRecipe, PrintWeek } from './components/PrintSheet';
import { BackLink } from './components/BackLink';
import { ToastBar } from './components/ToastBar';
import { Gate } from './components/Gate';
import { Logo } from './components/Logo';
import { IconCalendar, IconCart, IconEgg, IconMoon, IconPlus, IconSun } from './components/Icons';

// A link handed over in the address (cookmark/?add=https://...), e.g. by an iPhone shortcut.
const handedOver = new URLSearchParams(window.location.search).get('add') ?? '';
if (handedOver) {
  forget('add');
  keep('add', { add: { mode: 'import', link: handedOver, text: '', draft: null } });
  window.history.replaceState(null, '', `${window.location.pathname}${href.add}`);
}

export default function App() {
  const { status, recipes, plan, extras, error, noConnection, busy, unsent, oldRecipes } = useCookmark();
  const { theme, toggle: toggleTheme } = useTheme();
  const ticks = useTicks();
  const route = useRoute();
  const [finding, setFinding] = useState<Finding>({ query: '', filters: [], sort: 'newest' });
  const [notesOpen, setNotesOpen] = useState(false);

  const meals = useMemo(() => mealsOf(plan, recipes), [plan, recipes]);
  const shopping = useMemo(() => buildShoppingList(meals, extras), [meals, extras]);
  const totalMin = meals.reduce((a, m) => a + m.recipe.minutes, 0);
  const summary = meals.length === 0 ? 'No meals planned yet' : `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'} planned, about ${fmtTime(totalMin)} of cooking`;

  const recipe = 'id' in route ? recipes.find((r) => r.id === route.id) : undefined;
  const planned = recipe && plan.find((p) => p.id === recipe.id);
  const address = 'id' in route ? `${route.page}/${route.id}` : route.page;

  // Each screen gets its own title, and keyboard and screen reader users start at its top.
  useEffect(() => {
    const names: Record<Route['page'], string> = { library: 'Recipes', week: 'This week', shop: 'Shopping list', add: 'Add a recipe', recipe: recipe?.title ?? 'Recipe', edit: 'Edit recipe', recheck: 'Check the source', cook: `Cooking ${recipe?.title ?? ''}` };
    document.title = `${names[route.page]} · Cookmark`;
  }, [route.page, recipe?.title]);
  useEffect(() => {
    if (route.page !== 'cook') document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true });
  }, [address, route.page]);

  if (status !== 'ready') return <Gate status={status} onLogin={actions.login} onRetry={actions.retry} />;

  const toggleWeek = (r: Recipe) => {
    const entry = plan.find((p) => p.id === r.id);
    if (!entry) {
      actions.savePlan([...plan, { id: r.id, day: null, servings: null }]);
      toast(`Added ${r.title} to this week`);
      return;
    }
    actions.savePlan(plan.filter((p) => p.id !== r.id));
    toast(`Removed ${r.title} from this week`, { label: 'Undo', run: () => actions.savePlan(plan) });
  };

  const newWeek = () => {
    const before: [PlanEntry[], typeof extras, typeof ticks.ticked] = [plan, extras, ticks.ticked];
    actions.savePlan([]);
    actions.saveExtras(extras.filter((x) => !ticks.ticked[`x:${x.id}`]));
    ticks.clearTicks();
    toast('Started a new week. Ticks are cleared too.', {
      label: 'Undo',
      run: () => {
        actions.savePlan(before[0]);
        actions.saveExtras(before[1]);
        ticks.restoreTicks(before[2]);
      }
    });
  };

  const save = (r: Recipe) => {
    actions.saveRecipe({ ...r, sample: false });
    toast('Recipe saved');
    go(href.recipe(r.id), { replace: true });
  };

  const missing = (
    <main className="page" tabIndex={-1}>
      <div className="empty">
        <p className="heading">That recipe isn’t here</p>
        <p className="muted">It may have been deleted on another device.</p>
        <a className="btn btn--dark" href={href.library}>
          See all recipes
        </a>
      </div>
    </main>
  );

  const screen = () => {
    switch (route.page) {
      case 'week':
        return <WeekView recipes={recipes} plan={plan} meals={meals} itemCount={shopping.length} summary={summary} onPlan={actions.savePlan} onRemove={toggleWeek} onNewWeek={newWeek} />;
      case 'shop':
        return <ShopView items={shopping} extras={extras} mealCount={meals.length} ticks={ticks} onExtras={actions.saveExtras} onNotes={() => setNotesOpen(true)} />;
      case 'add':
        return <ImportPage onSave={save} onCancel={() => back(href.library)} />;
      case 'library':
        return <Library recipes={recipes} plan={plan} meals={meals} finding={finding} onFind={setFinding} onToggleWeek={toggleWeek} />;
    }
    if (!recipe) return missing;
    if (route.page === 'recheck') return <ImportPage key={recipe.id} recheck={recipe} onSave={save} onCancel={() => back(href.recipe(recipe.id))} />;
    if (route.page === 'edit')
      return (
        <main className="page page--narrow" tabIndex={-1}>
          <BackLink to={href.recipe(recipe.id)} label={recipe.title} />
          <h1 className="display">Edit recipe</h1>
          <RecipeForm key={recipe.id} keepAs={`edit:${recipe.id}`} seed={recipe} submitLabel="Save changes" onSave={save} onCancel={() => back(href.recipe(recipe.id))} />
        </main>
      );
    return <RecipePage key={recipe.id} recipe={recipe} planned={planned} onToggleWeek={() => toggleWeek(recipe)} />;
  };

  if (route.page === 'cook' && recipe?.steps?.length) {
    return (
      <>
        <CookMode key={recipe.id} recipe={recipe} makes={planned?.servings ?? baseServings(recipe)} />
        <ToastBar />
      </>
    );
  }

  const tab = (page: 'library' | 'week' | 'shop') => {
    const on = route.page === page || (page === 'library' && 'id' in route);
    return { href: href[page], className: on ? 'is-on' : '', 'aria-current': on ? ('page' as const) : undefined };
  };
  const toBuy = shopping.filter((s) => !ticks.ticked[s.key]).length;
  const waiting = unsent.recipes.length > 0 || unsent.plan || unsent.extras;

  return (
    <>
      <div className="app no-print">
        <button type="button" className="skip" onClick={() => document.querySelector<HTMLElement>('main')?.focus()}>
          Skip to the page
        </button>
        <header className="topbar">
          <div className="topbar__inner">
            <a className="brand" href={href.library}>
              <Logo />
              <span>Cookmark</span>
            </a>
            {busy && (
              <span className="updating small muted" role="status">
                Updating…
              </span>
            )}
            <nav className="segmented topnav" aria-label="Main">
              <a {...tab('library')}>Recipes</a>
              <a {...tab('week')}>
                This week {meals.length > 0 && <span className="count">{meals.length}</span>}
              </a>
              <a {...tab('shop')}>
                Shopping {toBuy > 0 && <span className="count">{toBuy}</span>}
              </a>
            </nav>
            <div className="topbar__actions">
              <button type="button" className="icon-btn" onClick={toggleTheme} aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
                {theme === 'dark' ? <IconSun size={20} /> : <IconMoon size={20} />}
              </button>
              {route.page !== 'add' && (
                <a className="btn btn--dark" href={href.add}>
                  <IconPlus />
                  <span>
                    Add<span className="wide-only"> recipe</span>
                  </span>
                </a>
              )}
            </div>
          </div>
        </header>

        {error && (
          <div className="banner" role="alert">
            <p>{error}</p>
            <button type="button" className="btn" onClick={actions.clearError}>
              OK
            </button>
          </div>
        )}
        {noConnection && (
          <div className="banner" role="status">
            <p>
              <span className="strong">No connection.</span> You’re seeing the copy on this device.
              {waiting ? ' Your changes are kept here and will be sent when you’re back online.' : ''}
            </p>
            <button type="button" className="btn" onClick={actions.retry} disabled={busy}>
              Try now
            </button>
          </div>
        )}
        {oldRecipes.length > 0 && <MoveOld count={oldRecipes.length} />}

        {screen()}

        <nav className="tabbar" aria-label="Main">
          <a {...tab('library')}>
            <IconEgg size={24} />
            Recipes
          </a>
          <a {...tab('week')}>
            <IconCalendar size={24} />
            This week
          </a>
          <a {...tab('shop')}>
            <span className="tabbar__icon">
              <IconCart size={24} />
              {toBuy > 0 && <span className="count">{toBuy}</span>}
            </span>
            Shopping
          </a>
        </nav>

        {notesOpen && <NotesModal items={shopping} meals={meals} summary={summary} onClose={() => setNotesOpen(false)} />}
        <ToastBar />
      </div>
      {route.page === 'recipe' && recipe ? <PrintRecipe recipe={recipe} /> : <PrintWeek meals={meals} items={shopping} summary={summary} />}
    </>
  );
}

/** Offers to bring over recipes this browser saved before Cookmark went online. */
function MoveOld({ count }: { count: number }) {
  const [moving, setMoving] = useState(false);
  const [failed, setFailed] = useState(false);
  const them = count === 1 ? 'it' : 'them';
  const move = async () => {
    setMoving(true);
    setFailed(false);
    await actions.moveOldRecipes().catch(() => setFailed(true));
    setMoving(false);
  };
  return (
    <div className="banner" role="status">
      <p>
        This browser still has {count} {count === 1 ? 'recipe' : 'recipes'} saved from before Cookmark went online. Move {them} so your phone sees {them} too?
        {failed && <span className="error"> Some recipes didn’t move. Check your connection and try again.</span>}
      </p>
      <button type="button" className="btn btn--dark" onClick={move} disabled={moving}>
        {moving ? 'Moving…' : 'Move my recipes online'}
      </button>
      <button type="button" className="btn" onClick={actions.skipOldRecipes} disabled={moving}>
        No thanks
      </button>
    </div>
  );
}
