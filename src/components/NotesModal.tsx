import { useState } from 'react';
import { checklistText, groupByAisle, type ShoppingItem } from '../lib/shopping';
import { Modal } from './Modal';
import { IconClose, IconShare } from './Icons';

interface Props {
  items: ShoppingItem[];
  mealCount: number;
  onClose: () => void;
}

export function NotesModal({ items, mealCount, onClose }: Props) {
  const [status, setStatus] = useState('');
  const text = checklistText(items);
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied. Paste it into a new note.');
    } catch {
      setStatus("Couldn't copy here. Select the list on the right and copy it.");
    }
  };

  const share = async () => {
    if (!canShare) return copy();
    try {
      await navigator.share({ title: 'Groceries this week', text });
    } catch {
      // The user closed the share sheet; nothing to do.
    }
  };

  return (
    <Modal label="Send shopping list to Apple Notes" onClose={onClose} width={840}>
      <div className="notes">
        <div className="notes__text">
          <div className="row between gap">
            <h2 className="title title--sm">Take your list to the shops</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <IconClose size={18} />
            </button>
          </div>
          <p className="body-dim">Every ingredient becomes its own line, with what it's for, so you can tick it off in Apple Notes as you shop.</p>
          <ol className="steps">
            <li>
              Tap <strong className="strong">Share to Notes</strong> on your iPhone and choose Notes.
            </li>
            <li>Open the note, select the list and tap the checklist button. Every line becomes a tick box.</li>
          </ol>
          <div className="row wrap gap">
            <button type="button" className="btn btn--dark btn--lg" onClick={share}>
              <IconShare />
              {canShare ? 'Share to Notes' : 'Copy for Notes'}
            </button>
            {canShare && (
              <button type="button" className="btn btn--lg" onClick={copy}>
                Copy checklist
              </button>
            )}
          </div>
          <p className="small muted" role="status">
            {status}
          </p>
        </div>
        <div className="phone" aria-label="Preview of the checklist">
          <div className="phone__screen">
            <p className="small muted">{mealCount} meals</p>
            <p className="phone__title">Groceries this week</p>
            {groupByAisle(items).map((g) => (
              <div key={g.aisle}>
                <p className="phone__aisle">{g.aisle}</p>
                {g.items.map((i) => (
                  <div key={i.key} className="phone__item">
                    <span className="phone__circle" />
                    <span>
                      {i.name} <span className="muted">— {i.forLine}</span>
                    </span>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
