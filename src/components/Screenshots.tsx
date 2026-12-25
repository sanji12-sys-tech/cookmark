import { useState } from 'react';
import { MAX_SCREENSHOTS } from '../types';
import { filesToScreenshots } from '../lib/photos';
import { IconClose } from './Icons';
import { Modal } from './Modal';

interface Props {
  shots: string[];
  onChange: (shots: string[]) => void;
  disabled?: boolean;
}

/** Screenshots to read a recipe from: add, look at closely, remove. They aren't saved with the recipe. */
export function Screenshots({ shots, onChange, disabled }: Props) {
  const [open, setOpen] = useState<number | null>(null);
  const [msg, setMsg] = useState('');

  const add = async (files: File[]) => {
    if (!files.length) return;
    const room = MAX_SCREENSHOTS - shots.length;
    try {
      onChange([...shots, ...(await filesToScreenshots(files.slice(0, room)))]);
      setMsg(files.length > room ? `Kept the first ${MAX_SCREENSHOTS} screenshots.` : '');
    } catch {
      setMsg('That file couldn’t be opened as a picture. Try another one.');
    }
  };

  return (
    <div className="field">
      <span>
        Screenshots ({shots.length} of {MAX_SCREENSHOTS})
      </span>
      <div className="photo-slots">
        {shots.map((s, i) => (
          <div key={i} className="photo-slot">
            <button type="button" className="photo-slot__open" aria-label={`Look at screenshot ${i + 1}`} onClick={() => setOpen(i)}>
              <img src={s} alt="" />
            </button>
            {!disabled && (
              <button type="button" className="icon-btn" aria-label={`Remove screenshot ${i + 1}`} onClick={() => onChange(shots.filter((_, n) => n !== i))}>
                <IconClose size={14} />
              </button>
            )}
          </div>
        ))}
        {shots.length < MAX_SCREENSHOTS && !disabled && (
          <label className="photo-slot photo-slot--add">
            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              aria-label="Add screenshots"
              onChange={(e) => {
                add(Array.from(e.target.files ?? []));
                e.target.value = '';
              }}
            />
            + Add
          </label>
        )}
      </div>
      <span className="small muted" role="status">
        {msg || 'For Reels and Facebook: open the full caption, then take a screenshot. They’re only used to read the recipe, not saved with it.'}
      </span>
      {open !== null && shots[open] && (
        <Modal label={`Screenshot ${open + 1}`} onClose={() => setOpen(null)}>
          <div className="shot-view">
            <button type="button" className="btn" onClick={() => setOpen(null)}>
              Close
            </button>
            <img src={shots[open]} alt={`Screenshot ${open + 1}, full size`} />
          </div>
        </Modal>
      )}
    </div>
  );
}
