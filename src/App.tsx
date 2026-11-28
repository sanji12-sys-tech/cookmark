import { useMemo, useState } from 'react';
import { useCookmark } from './lib/store';
import { fmtTime } from './lib/recipe';
import { buildShoppingList } from './lib/shopping';
import { Library } from './components/Library';
import { WeekView } from './components/WeekView';
import { RecipeDetail } from './components/RecipeDetail';
import { AddRecipe } from './components/AddRecipe';
import { NotesModal } from './components/NotesModal';
import { Modal } from './components/Modal';
import { Gate } from './components/Gate';
import { RecipeForm } from './components/RecipeForm';
import { IconBowl, IconClose, IconMoon, IconPlus, IconSun } from './components/Icons';
import { useTheme } from './lib/theme';

type View = 'library' | 'week';

export default function App() {
  const {
    status, recipes, week, error, clearError, oldRecipes, moveOldRecipes, skipOldRecipes, login, retry,
    addRecipe, updateRecipe, deleteRecipe, toggleWeek
  } = useCookmark();
  const { theme, toggle: toggleTheme } = useTheme();
  const [moving, setMoving] = useState(false);
  const [moveError, setMoveError] = useState('');
  const [view, setView] = useState<View>('library');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);

  const byId = useMemo(() => new Map(recipes.map((r) => [r.id, r])), [recipes]);
  const weekRecipes = useMemo(() => week.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => !!r), [week, byId]);
  const shopping = useMemo(() => buildShoppingList(weekRecipes), [weekRecipes]);

  const n = weekRecipes.length;
  const totalMin = weekRecipes.reduce((a, r) => a + r.minutes, 0);
  const weekSummary = n === 0 ? 'No meals planned yet' : `${n} ${n === 1 ? 'meal' : 'meals'} planned · about ${fmtTime(totalMin)} of cooking`;

  const open = openId ? byId.get(openId) : undefined;
  const editing = editId ? byId.get(editId) : undefined;

  if (status !== 'ready') return <Gate status={status} onLogin={login} onRetry={retry} />;

  const moveOld = async () => {
    setMoving(true);
    setMoveError('');
    try {
      await moveOldRecipes();
    } catch {
      setMoveError('Some recipes didn’t move. Check your connection and try again.');
    }
    setMoving(false);
  };

  return (
    <div className="app">
      <header className="topbar no-print">
        <div className="topbar__inner">
          <div className="brand">
            <IconBowl size={26} className="clay" strokeWidth={1.6} />
            <span>Cookmark</span>
          </div>
          <nav className="segmented" aria-label="Main">
            <button type="button" className={view === 'library' ? 'is-on' : ''} aria-current={view === 'library' ? 'page' : undefined} onClick={() => setView('library')}>
              Recipes
            </button>
            <button type="button" className={view === 'week' ? 'is-on' : ''} aria-current={view === 'week' ? 'page' : undefined} onClick={() => setView('week')}>
              This week <span className="count">{n}</span>
            </button>
          </nav>
          <div className="topbar__actions">
            <button
              type="button"
              className="icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? <IconSun size={20} /> : <IconMoon size={20} />}
            </button>
            <button type="button" className="btn btn--dark btn--lg" onClick={() => setAdding(true)}>
              <IconPlus />
              Add recipe
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="banner no-print" role="alert">
          <p>{error}</p>
          <button type="button" className="btn" onClick={clearError}>
            OK
          </button>
        </div>
      )}

      {oldRecipes.length > 0 && (
        <div className="banner no-print" role="status">
          <p>
            This browser still has {oldRecipes.length} {oldRecipes.length === 1 ? 'recipe' : 'recipes'} saved from before Cookmark went online. Move{' '}
            {oldRecipes.length === 1 ? 'it' : 'them'} so your phone sees {oldRecipes.length === 1 ? 'it' : 'them'} too?
            {moveError && <span className="error"> {moveError}</span>}
          </p>
          <button type="button" className="btn btn--dark" onClick={moveOld} disabled={moving}>
            {moving ? 'Moving…' : 'Move my recipes online'}
          </button>
          <button type="button" className="btn" onClick={skipOldRecipes} disabled={moving}>
            No thanks
          </button>
        </div>
      )}

      {view === 'library' ? (
        <Library recipes={recipes} week={week} weekSummary={weekSummary} onOpen={setOpenId} onToggleWeek={toggleWeek} onGoWeek={() => setView('week')} />
      ) : (
        <WeekView
          recipes={weekRecipes}
          shopping={shopping}
          summary={weekSummary}
          onOpen={setOpenId}
          onRemove={toggleWeek}
          onBrowse={() => setView('library')}
          onNotes={() => setNotesOpen(true)}
        />
      )}

      {open && (
        <RecipeDetail
          recipe={open}
          inWeek={week.includes(open.id)}
          onClose={() => setOpenId(null)}
          onToggleWeek={() => toggleWeek(open.id)}
          onEdit={() => {
            setOpenId(null);
            setEditId(open.id);
          }}
          onDelete={() => {
            deleteRecipe(open.id);
            setOpenId(null);
          }}
        />
      )}

      {editing && (
        <Modal label={`Edit ${editing.title}`} onClose={() => setEditId(null)} width={760}>
          <div className="add">
            <div className="row between gap">
              <h2 className="title title--sm">Edit recipe</h2>
              <button type="button" className="icon-btn" onClick={() => setEditId(null)} aria-label="Close">
                <IconClose size={18} />
              </button>
            </div>
            <RecipeForm
              seed={editing}
              submitLabel="Save changes"
              onCancel={() => setEditId(null)}
              onSave={(r) => {
                updateRecipe({ ...r, sample: false });
                setEditId(null);
                setOpenId(r.id);
              }}
            />
          </div>
        </Modal>
      )}

      {adding && (
        <AddRecipe
          onClose={() => setAdding(false)}
          onSave={(r) => {
            addRecipe(r);
            setAdding(false);
            setView('library');
          }}
        />
      )}

      {notesOpen && <NotesModal items={shopping} meals={weekRecipes} summary={weekSummary} onClose={() => setNotesOpen(false)} />}
    </div>
  );
}
