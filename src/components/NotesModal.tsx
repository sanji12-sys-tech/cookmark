import { useState } from 'react';
import { checklistText, groupByAisle, type ShoppingItem } from '../lib/shopping';
import { Modal } from './Modal';
import { IconClose, IconShare } from './Icons';

interface Props {
  items: ShoppingItem[];
  mealCount: number;
  onClose: () => void;
}

/** The shopping list as a file to attach to an email: Groceries.txt (or .md). */
function listFile(items: ShoppingItem[], format: 'txt' | 'md'): File {
  const type = format === 'md' ? 'text/markdown' : 'text/plain';
  return new File([checklistText(items, format)], `Groceries.${format}`, { type: `${type};charset=utf-8` });
}

/** Saves a file to the device's Downloads, for when sharing files isn't available. */
function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function NotesModal({ items, mealCount, onClose }: Props) {
  const [status, setStatus] = useState('');
  const text = checklistText(items);

  /** Opens the share sheet with the list attached; pick Mail. Falls back to download + a new email. */
  const sendByEmail = async (format: 'txt' | 'md') => {
    const file = listFile(items, format);
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: 'Groceries' });
        setStatus('');
        return;
      } catch (e) {
        // AbortError means the share sheet was closed; nothing to do.
        if (e instanceof DOMException && e.name === 'AbortError') return;
        // Some browsers (e.g. on Windows) say they can share files but then
        // refuse; fall through to the download + email route instead.
      }
    }
    emailWithDownload(file);
  };

  /** Saves the file to Downloads and starts a new email, so it only needs attaching. */
  const emailWithDownload = (file: File) => {
    download(file);
    // Kept short on purpose: long mailto links can fail on Windows. The list is in the file.
    const body = `My shopping list is attached (${file.name}).\n\nOn iPhone: tap the attachment, then Share, then Notes.`;
    window.location.href = `mailto:?subject=${encodeURIComponent('Groceries')}&body=${encodeURIComponent(body)}`;
    setStatus(
      `Saved ${file.name} to your Downloads and opened a new email. Attach the file from Downloads, then send it to yourself. If no email opened, use Copy list instead.`
    );
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus('Copied. Paste it into a new note.');
    } catch {
      setStatus("Couldn't copy here. Select the list on the right and copy it.");
    }
  };

  return (
    <Modal label="Send to email for Apple Notes" onClose={onClose} width={840}>
      <div className="notes">
        <div className="notes__text">
          <div className="row between gap">
            <h2 className="title title--sm">Send to email for Apple Notes</h2>
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
              <IconClose size={18} />
            </button>
          </div>
          <p className="body-dim">Your list goes as a file attached to an email, grouped by aisle, with what each ingredient is for. It comes out at normal text size in Notes.</p>
          <ol className="steps">
            <li>
              Tap <strong className="strong">Email the list</strong>, choose <strong className="strong">Mail</strong> and send it to yourself.
            </li>
            <li>
              On your iPhone, open the email, tap <strong className="strong">Groceries.txt</strong>, then Share, then <strong className="strong">Notes</strong>.
            </li>
            <li>In the note, select the list and tap the checklist button once. Every line becomes a tick box.</li>
          </ol>
          <div className="row wrap gap">
            <button type="button" className="btn btn--dark btn--lg" onClick={() => sendByEmail('txt')}>
              <IconShare />
              Email the list
            </button>
            <button type="button" className="btn btn--lg" onClick={copy}>
              Copy list
            </button>
          </div>
          <button type="button" className="link-btn small muted" onClick={() => sendByEmail('md')}>
            Try the Markdown version (.md) instead
          </button>
          <p className="small muted" role="status">
            {status}
          </p>
        </div>
        <div className="phone" aria-label="Preview of the list">
          <div className="phone__screen">
            <p className="small muted">{mealCount} meals</p>
            <p className="phone__title">Groceries</p>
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
