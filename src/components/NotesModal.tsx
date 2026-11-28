import { useState } from 'react';
import type { Recipe } from '../types';
import { metaLine } from '../lib/recipe';
import { groupByAisle, notesMarkdown, NOTE_TITLE, type ShoppingItem } from '../lib/shopping';
import { Modal } from './Modal';
import { IconClose, IconShare } from './Icons';

interface Props {
  items: ShoppingItem[];
  meals: Recipe[];
  summary: string;
  onClose: () => void;
}

const FILE_NAME = 'Grocery list.md';

/** Saves a file to the device's Downloads, for when sharing files isn't available. */
function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NotesModal({ items, meals, summary, onClose }: Props) {
  const [status, setStatus] = useState('');
  const markdown = notesMarkdown(items, meals, summary);

  /** Opens the share sheet with the Markdown note; pick Notes. Falls back to a download. */
  const send = async () => {
    // Plain "text/plain" on purpose: iPhone Safari won't share files labelled
    // text/markdown or with a charset, and then only a download happened.
    const file = new File([markdown], FILE_NAME, { type: 'text/plain' });
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        setStatus('');
        return;
      } catch (e) {
        // AbortError means the share sheet was closed; nothing to do.
        if (e instanceof DOMException && e.name === 'AbortError') return;
        // Some browsers say they can share files but then refuse: download instead.
      }
    }
    download(file);
    setStatus(`Saved “${FILE_NAME}” to your Downloads. AirDrop or email it to your iPhone, then open it in Notes.`);
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown);
      setStatus('Copied. Paste it into a new note.');
    } catch {
      setStatus("Couldn't copy here. Use Send to Apple Notes instead.");
    }
  };

  return (
    <Modal label="Send to Apple Notes" onClose={onClose} width={840}>
      <div className="notes">
        <div className="notes__text">
          <div className="row between gap">
            <h2 className="title title--sm">Send to Apple Notes</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <IconClose size={18} />
            </button>
          </div>
          <p className="body-dim">
            Your note gets a title, this week’s meals, and the shopping list by aisle with tick boxes, like the PDF. It saves as a Markdown file (.md), which Notes opens with its formatting.
          </p>
          <ol className="steps">
            <li>
              On your iPhone, tap <strong className="strong">Send to Apple Notes</strong>.
            </li>
            <li>
              In the share sheet, choose <strong className="strong">Notes</strong>, then tap <strong className="strong">Save</strong>. Choose Mail instead to email it.
            </li>
          </ol>
          <div className="row wrap gap">
            <button type="button" className="btn btn--dark btn--lg" onClick={send}>
              <IconShare />
              Send to Apple Notes
            </button>
            <button type="button" className="btn btn--lg" onClick={copy}>
              Copy list
            </button>
          </div>
          <p className="small muted" role="status">
            {status}
          </p>
        </div>
        <div className="phone" aria-label="Preview of the note">
          <div className="phone__screen">
            <p className="phone__title">{NOTE_TITLE}</p>
            <p className="small muted">{summary}</p>
            <p className="phone__heading">Meals</p>
            {meals.map((r) => (
              <p key={r.id} className="phone__meal">
                {r.title} <span className="muted">· {metaLine(r)}</span>
              </p>
            ))}
            <p className="phone__heading">Shopping list</p>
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
