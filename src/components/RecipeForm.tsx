import { useState, type FormEvent } from 'react';
import { ALL_TAGS, MAX_PHOTOS, TAG_LABELS, type Nutrition, type Recipe, type Tag } from '../types';
import { ingredientsToText, newId, sourceOf, stepsToText, textToIngredients, textToSteps } from '../lib/recipe';
import { filesToPhotos } from '../lib/photos';
import { IconClose } from './Icons';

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
  submitLabel: string;
  onSave: (r: Recipe) => void;
  onCancel: () => void;
}

export function RecipeForm({ seed, submitLabel, onSave, onCancel }: Props) {
  const [title, setTitle] = useState(seed.title);
  const [creator, setCreator] = useState(seed.creator);
  const [link, setLink] = useState(seed.link);
  const [minutes, setMinutes] = useState(seed.minutes ? String(seed.minutes) : '');
  const [servings, setServings] = useState(seed.servings ? String(seed.servings) : '');
  const [tags, setTags] = useState<Tag[]>(seed.tags);
  const [photos, setPhotos] = useState<string[]>(seed.photos.slice(0, MAX_PHOTOS));
  const [ingredients, setIngredients] = useState(ingredientsToText(seed.ingredients));
  const [steps, setSteps] = useState(stepsToText(seed.steps));
  const [nutri, setNutri] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const f of NUTRI_FIELDS) out[f.key] = seed.nutrition ? String(seed.nutrition[f.key]) : '';
    return out;
  });
  const [allergens, setAllergens] = useState(seed.allergens.join(', '));
  const [photoMsg, setPhotoMsg] = useState('');
  const [error, setError] = useState('');

  const addPhotos = async (files: FileList | null) => {
    if (!files || !files.length) return;
    if (photos.length >= MAX_PHOTOS) {
      setPhotoMsg(`You already have ${MAX_PHOTOS} photos. Remove one first.`);
      return;
    }
    try {
      const next = await filesToPhotos(files, photos);
      setPhotoMsg(files.length + photos.length > MAX_PHOTOS ? `Kept the first ${MAX_PHOTOS} photos.` : '');
      setPhotos(next);
    } catch {
      setPhotoMsg("Couldn't read one of those images.");
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Give the recipe a name.');
      return;
    }
    const filled = NUTRI_FIELDS.filter((f) => nutri[f.key].trim() !== '');
    const nutrition: Nutrition | null =
      filled.length === 0
        ? null
        : (Object.fromEntries(NUTRI_FIELDS.map((f) => [f.key, Number(nutri[f.key]) || 0])) as unknown as Nutrition);
    const cleanLink = link.trim();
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
    <form className="form" onSubmit={submit}>
      <label className="field">
        Link to the video or recipe page
        <input type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
      </label>
      <div className="form__row">
        <label className="field field--grow2">
          Recipe name
          <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Butter chicken" />
        </label>
        <label className="field">
          Made by (channel or page)
          <input type="text" value={creator} onChange={(e) => setCreator(e.target.value)} placeholder="Channel name" />
        </label>
      </div>
      <div className="form__row">
        <label className="field">
          Time (minutes)
          <input type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="Blank if you don’t know" />
        </label>
        <label className="field">
          Serves
          <input type="number" min={1} value={servings} onChange={(e) => setServings(e.target.value)} placeholder="Blank if you don’t know" />
        </label>
      </div>

      <fieldset className="field">
        <legend>Tags</legend>
        <div className="chips">
          {ALL_TAGS.map((t) => (
            <label key={t} className={`chip chip--check ${tags.includes(t) ? 'chip--on' : ''}`}>
              <input type="checkbox" className="sr-only" checked={tags.includes(t)} onChange={() => setTags((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t]))} />
              {TAG_LABELS[t]}
            </label>
          ))}
        </div>
        <span className="small muted">"High protein" is worked out from the nutrition (30 g or more).</span>
      </fieldset>

      <div className="field">
        <span>
          Photos ({photos.length} of {MAX_PHOTOS})
        </span>
        <div className="photo-slots">
          {photos.map((p, i) => (
            <div key={i} className="photo-slot">
              <img src={p} alt={`Photo ${i + 1}`} referrerPolicy="no-referrer" />
              <button type="button" className="icon-btn" aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos((ps) => ps.filter((_, n) => n !== i))}>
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
        {photoMsg && <span className="small muted">{photoMsg}</span>}
      </div>

      <label className="field">
        Ingredients, one per line
        <textarea rows={10} value={ingredients} onChange={(e) => setIngredients(e.target.value)} placeholder={'500 g chicken thighs\n3 cloves garlic\n\nSauce:\n2 tbsp soy sauce'} />
        <span className="small muted">End a line with a colon, like “Sauce:”, to start a new part of the dish.</span>
      </label>

      <label className="field">
        Method, one step per line
        <textarea rows={8} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'Brown the chicken for 5 minutes.\nAdd the sauce and simmer for 20 minutes.'} />
        <span className="small muted">Times like “20 minutes” become timers in cook mode. Put [2:15] in front of a step to link it to that moment in the video.</span>
      </label>

      <fieldset className="field">
        <legend>Nutrition per serving (optional)</legend>
        <div className="nutri-grid">
          {NUTRI_FIELDS.map((f) => (
            <label key={f.key} className="field field">
              {f.label} ({f.unit})
              <input type="number" min={0} step="any" value={nutri[f.key]} onChange={(e) => setNutri((n) => ({ ...n, [f.key]: e.target.value }))} />
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        Allergens (comma separated)
        <input type="text" value={allergens} onChange={(e) => setAllergens(e.target.value)} placeholder="Soy, Wheat (gluten), Egg" />
      </label>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row end wrap gap">
        <button type="button" className="btn btn--lg" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn--dark btn--lg">
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
