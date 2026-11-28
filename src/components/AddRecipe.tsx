import { useState } from 'react';
import type { ImportDraft, Recipe } from '../types';
import { Modal } from './Modal';
import { RecipeForm, BLANK_SEED, type FormSeed } from './RecipeForm';
import { IconClose, IconSpark } from './Icons';
import { sourceOf } from '../lib/recipe';
import { cropToFood } from '../lib/photos';

interface Props {
  onSave: (r: Recipe) => void;
  onClose: () => void;
}

type Step = 'link' | 'loading' | 'form';

export function AddRecipe({ onSave, onClose }: Props) {
  const [mode, setMode] = useState<'link' | 'manual'>('link');
  const [step, setStep] = useState<Step>('link');
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const [seed, setSeed] = useState<FormSeed>(BLANK_SEED);
  const [warnings, setWarnings] = useState<string[]>([]);
  // Bumped whenever the form should start over from a new seed.
  const [formKey, setFormKey] = useState(0);

  const runImport = async () => {
    const link = url.trim();
    if (!/^https?:\/\//i.test(link)) {
      setError('Paste the full link, starting with https://');
      return;
    }
    if (sourceOf(link) !== 'YouTube') {
      setError('Only YouTube links work for now. Paste a YouTube or YouTube Shorts link.');
      return;
    }
    setError('');
    setStep('loading');
    try {
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: link })
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || `Import failed (${res.status})`);
      const d = data as ImportDraft;
      // Crop the cover photo to the finished dish and brighten the colours.
      if (d.photos[0]) {
        d.photos = [await cropToFood(d.photos[0], d.photoCrop).catch(() => d.photos[0])];
      }
      setSeed({ ...d });
      setWarnings(d.warnings || []);
      setFormKey((k) => k + 1);
      setStep('form');
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Import failed';
      setError(
        msg.includes('Failed to fetch') || msg.includes('NetworkError')
          ? "Can't reach the import server. Is `npm run dev` running?"
          : msg
      );
      setStep('link');
    }
  };

  const switchMode = (m: 'link' | 'manual') => {
    setMode(m);
    setFormKey((k) => k + 1);
    if (m === 'manual') {
      setStep('form');
    } else {
      setStep('link');
      setSeed(BLANK_SEED);
      setWarnings([]);
    }
  };

  return (
    <Modal label="Add a recipe" onClose={onClose} width={760}>
      <div className="add">
        <div className="row between gap">
          <div>
            <h2 className="title title--sm">Add a recipe</h2>
            <p className="small muted">Paste a link and let AI do the typing, or add it yourself.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <IconClose size={18} />
          </button>
        </div>

        <div className="segmented" role="group" aria-label="How to add">
          <button type="button" aria-pressed={mode === 'link'} className={mode === 'link' ? 'is-on' : ''} onClick={() => switchMode('link')}>
            <IconSpark size={14} className="clay" />
            Paste a link
          </button>
          <button type="button" aria-pressed={mode === 'manual'} className={mode === 'manual' ? 'is-on' : ''} onClick={() => switchMode('manual')}>
            Enter manually
          </button>
        </div>

        {mode === 'link' && step !== 'form' && (
          <>
            <label className="field">
              YouTube link
              <span className="row wrap gap">
                <input
                  className="grow"
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), runImport())}
                  placeholder="https://www.youtube.com/watch?v=…"
                  disabled={step === 'loading'}
                />
                <button type="button" className="btn btn--dark btn--lg" onClick={runImport} disabled={step === 'loading'}>
                  <IconSpark className="clay" />
                  Get recipe
                </button>
              </span>
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            {step === 'loading' ? (
              <div className="importing" role="status">
                <span className="spinner" />
                <span>
                  <strong className="strong">Watching the video for you…</strong>
                  <br />
                  <span className="small muted">Reading the title, caption and description, grabbing photos, estimating nutrition</span>
                </span>
              </div>
            ) : (
              <div className="hint-box">
                <p className="small strong">AI fills in everything it can find:</p>
                <p className="small muted">
                  Recipe name · who made it · cooking time · servings · up to 4 photos · ingredients · calories, protein, carbs, fat, saturated fat, fibre, sugar and sodium · allergens · tags
                </p>
              </div>
            )}
          </>
        )}

        {step === 'form' && (
          <>
            {mode === 'link' && (
              <div className="hint-box hint-box--ok">
                <p className="small strong">Here's what AI found. Check it, fix anything, then save.</p>
                {warnings.map((w, i) => (
                  <p key={i} className="small muted">
                    {w}
                  </p>
                ))}
              </div>
            )}
            <RecipeForm key={formKey} seed={seed} submitLabel="Save recipe" onSave={onSave} onCancel={onClose} />
          </>
        )}
      </div>
    </Modal>
  );
}
