import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ALL_TAGS, MAX_PHOTOS, TAG_LABELS, type Nutrition, type Recipe, type Tag } from '../types';
import { addIngredientLine, ingredientsToText, newId, sourceOf, stepsToText, textToIngredients, textToSteps } from '../lib/recipe';
import { filesToPhotos } from '../lib/photos';
import { forget, keep, unfinished, type FormFields } from '../lib/unfinished';
import { IconClose, IconPlus } from './Icons';

/**
 * What a recipe form starts from: a saved recipe, an import, or blank. Fields
 * the form doesn't show (favourite, times cooked, sources) are kept as they are.
 */
export type FormSeed = Partial<Omit<Recipe, 'minutes' | 'servings'>> & {
  title: string;
  creator: string;
  link: string;
  minutes: number | null;
  servings: number | null;
  tags: Tag[];
  photos: string[];
  ingredients: Recipe['ingredients'];
  nutrition: Nutrition | null;
  allergens: string[];
};

export const BLANK_SEED: FormSeed = {
  title: '', creator: '', link: '', minutes: null, servings: null, tags: [], photos: [], ingredients: [], nutrition: null, allergens: []
};

const NUTRI_FIELDS: { key: keyof Nutrition; label: string; unit: string }[] = [
  { key: 'kcal', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'sat', label: 'Saturated fat', unit: 'g' },
  { key: 'fibre', label: 'Fibre', unit: 'g' },
  { key: 'sugar', label: 'Sugar', unit: 'g' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' }
];

interface Props {
  seed: FormSeed;
  /** The name unsaved changes are kept under, e.g. "edit:adobo". */
  keepAs: string;
  /** Foods the source mentions that aren't in the list. You decide whether to add them. */
  suggest?: string[];
  /** Foods seen in the cover photo, offered the same way. */
  seen?: string[];
  submitLabel: string;
  onSave: (r: Recipe) => void;
  onCancel: () => void;
}

const fieldsOf = (seed: FormSeed): FormFields => ({
  title: seed.title,
  creator: seed.creator,
  link: seed.link,
  minutes: seed.minutes ? String(seed.minutes) : '',
  servings: seed.servings ? String(seed.servings) : '',
  tags: seed.tags,
  photos: seed.photos.slice(0, MAX_PHOTOS),
  ingredients: ingredientsToText(seed.ingredients),
  steps: stepsToText(seed.steps),
  nutrition: Object.fromEntries(NUTRI_FIELDS.map((f) => [f.key, seed.nutrition ? String(seed.nutrition[f.key]) : ''])),
  allergens: seed.allergens.join(', ')
});

export function RecipeForm({ seed, keepAs, suggest = [], seen = [], submitLabel, onSave, onCancel }: Props) {
  const [f, setF] = useState<FormFields>(() => unfinished(keepAs)?.form ?? fieldsOf(seed));
  const [restored, setRestored] = useState(() => !!unfinished(keepAs)?.form && !unfinished(keepAs)?.add);
  const [photoMsg, setPhotoMsg] = useState('');
  const [error, setError] = useState('');
  const titleBox = useRef<HTMLInputElement>(null);
  const changed = useRef(false);
  const { title, creator, link, minutes, servings, tags, photos, ingredients, steps, nutrition: nutri, allergens } = f;

  const set = (change: Partial<FormFields>) => {
    changed.current = true;
    setF((now) => ({ ...now, ...change }));
  };
  useEffect(() => {
    if (changed.current) keep(keepAs, { form: f });
  }, [keepAs, f]);
  const startOver = () => {
    changed.current = false;
    forget(keepAs);
    setF(fieldsOf(seed));
    setRestored(false);
  };
  const notYet = (s: string) => !ingredients.toLowerCase().includes(s.toLowerCase());
  const offers = [
    { label: 'Mentioned, but not in your list. Tap any that belong.', foods: suggest.filter(notYet) },
    { label: 'Maybe in the cover photo. This is a guess from the picture, so tap only what you see in the video.', foods: seen.filter((s) => notYet(s) && !suggest.includes(s)) }
  ].filter((o) => o.foods.length > 0);

  const addPhotos = async (files: FileList | null) => {
    if (!files || !files.length) return;
    if (photos.length >= MAX_PHOTOS) {
      setPhotoMsg(`You already have ${MAX_PHOTOS} photos. Remove one first.`);
      return;
    }
    try {
      const next = await filesToPhotos(files, photos);
      setPhotoMsg(files.length + photos.length > MAX_PHOTOS ? `Kept the first ${MAX_PHOTOS} photos.` : '');
      set({ photos: next });
    } catch {
      setPhotoMsg('One of those files isn’t a picture Cookmark can read. Try a JPEG or PNG.');
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Give the recipe a name.');
      titleBox.current?.focus();
      return;
    }
    const filled = NUTRI_FIELDS.filter((n) => (nutri[n.key] ?? '').trim() !== '');
    const nutrition: Nutrition | null =
      filled.length === 0
        ? null
        : (Object.fromEntries(NUTRI_FIELDS.map((n) => [n.key, Number(nutri[n.key]) || 0])) as unknown as Nutrition);
    const cleanLink = link.trim();
    forget(keepAs);
    onSave({
      ...seed,
      id: seed.id ?? newId(),
      title: title.trim(),
      creator: creator.trim() || 'Unknown creator',
      source: cleanLink ? sourceOf(cleanLink) : seed.source ?? 'Web',
      link: cleanLink,
      // 0 means the recipe doesn't say; it's shown that way rather than guessed.
      minutes: Math.max(0, parseInt(minutes, 10) || 0),
      servings: Math.min(99, Math.max(0, parseInt(servings, 10) || 0)),
      tags,
      photos,
      ingredients: textToIngredients(ingredients),
      steps: textToSteps(steps),
      nutrition,
      allergens: allergens.split(',').map((a) => a.trim()).filter(Boolean),
      createdAt: seed.createdAt ?? Date.now()
    });
  };

  return (
    <form className="form" onSubmit={submit} autoComplete="off">
      {restored && (
        <div className="notice notice--plain" role="status">
          <div>
            <p>Your unsaved changes are still here.</p>
          </div>
          <button type="button" className="btn" onClick={startOver}>
            Discard them
          </button>
        </div>
      )}
      <label className="field">
        Link to the video or recipe page
        <input type="url" spellCheck={false} value={link} onChange={(e) => set({ link: e.target.value })} placeholder="https://…" />
      </label>
      <div className="form__row">
        <label className="field field--grow2">
          Recipe name
          <input ref={titleBox} type="text" value={title} onChange={(e) => (set({ title: e.target.value }), setError(''))} aria-invalid={!!error} aria-describedby={error ? 'title-error' : undefined} placeholder="e.g. Butter chicken" />
          {error && (
            <span id="title-error" className="error" role="alert">
              {error}
            </span>
          )}
        </label>
        <label className="field">
          Made by (channel or page)
          <input type="text" value={creator} onChange={(e) => set({ creator: e.target.value })} placeholder="Channel name" />
        </label>
      </div>
      <div className="form__row">
        <label className="field">
          Time (minutes)
          <input type="number" inputMode="numeric" min={1} value={minutes} onChange={(e) => set({ minutes: e.target.value })} placeholder="If known" />
        </label>
        <label className="field">
          Serves
          <input type="number" inputMode="numeric" min={1} value={servings} onChange={(e) => set({ servings: e.target.value })} placeholder="If known" />
        </label>
      </div>

      <fieldset className="field">
        <legend>Tags</legend>
        <div className="chips">
          {ALL_TAGS.map((t) => (
            <label key={t} className={`chip chip--check ${tags.includes(t) ? 'chip--on' : ''}`}>
              <input type="checkbox" className="sr-only" checked={tags.includes(t)} onChange={() => set({ tags: tags.includes(t) ? tags.filter((x) => x !== t) : [...tags, t] })} />
              {TAG_LABELS[t]}
            </label>
          ))}
        </div>
        <span className="small muted">“High protein” is worked out from the nutrition (30 g or more).</span>
      </fieldset>

      <div className="field">
        <span>
          Photos ({photos.length} of {MAX_PHOTOS})
        </span>
        <div className="photo-slots">
          {photos.map((p, i) => (
            <div key={i} className="photo-slot">
              <img src={p} alt={`Photo ${i + 1}`} referrerPolicy="no-referrer" />
              <button type="button" className="icon-btn" aria-label={`Remove photo ${i + 1}`} onClick={() => set({ photos: photos.filter((_, n) => n !== i) })}>
                <IconClose size={14} />
              </button>
            </div>
          ))}
          {photos.length < MAX_PHOTOS && (
            <label className="photo-slot photo-slot--add">
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => addPhotos(e.target.files)} />
              + Add
            </label>
          )}
        </div>
        {photoMsg && (
          <span className="small muted" role="status">
            {photoMsg}
          </span>
        )}
      </div>

      <label className="field">
        Ingredients, one per line
        <textarea rows={10} value={ingredients} onChange={(e) => set({ ingredients: e.target.value })} placeholder={'500 g chicken thighs\n3 cloves garlic\n\nSauce:\n2 tbsp soy sauce'} />
        <span className="small muted">End a line with a colon, like “Sauce:”, to start a new part of the dish.</span>
      </label>
      {offers.map(({ label, foods }) => (
        <div key={label} className="field suggest" role="group" aria-label={label}>
          <span>{label}</span>
          <div className="chips">
            {foods.map((s) => (
              <button key={s} type="button" className="chip" onClick={() => set({ ingredients: addIngredientLine(ingredients, s) })} aria-label={`Add ${s} to the ingredients`}>
                <IconPlus size={14} />
                {s}
              </button>
            ))}
          </div>
        </div>
      ))}

      <label className="field">
        Method, one step per line
        <textarea rows={8} value={steps} onChange={(e) => set({ steps: e.target.value })} placeholder={'Brown the chicken for 5 minutes.\nAdd the sauce and simmer for 20 minutes.'} />
        <span className="small muted">Times like “20 minutes” become timers in cook mode. Put [2:15] in front of a step to link it to that moment in the video.</span>
      </label>

      <fieldset className="field">
        <legend>Nutrition per serving (optional)</legend>
        <div className="nutri-grid">
          {NUTRI_FIELDS.map((n) => (
            <label key={n.key} className="field">
              {n.label} ({n.unit})
              <input type="number" inputMode="decimal" min={0} step="any" value={nutri[n.key] ?? ''} onChange={(e) => set({ nutrition: { ...nutri, [n.key]: e.target.value } })} />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        Allergens (comma separated)
        <input type="text" value={allergens} onChange={(e) => set({ allergens: e.target.value })} placeholder="Soy, Wheat (gluten), Egg" />
      </label>

      <div className="row end wrap gap">
        <button type="button" className="btn btn--lg" onClick={() => (forget(keepAs), onCancel())}>
          Cancel
        </button>
        <button type="submit" className="btn btn--dark btn--lg">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
