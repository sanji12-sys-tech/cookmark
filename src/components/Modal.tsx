import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  label: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
}

/** A pop-up. The browser's own <dialog> keeps the keyboard inside it and closes it on Escape. */
export function Modal({ label, onClose, children, width = 780 }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d?.open) d?.showModal();
    document.documentElement.classList.add('has-dialog');
    return () => {
      document.documentElement.classList.remove('has-dialog');
      d?.close();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="dialog"
      style={{ maxWidth: width }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="dialog__body">{children}</div>
    </dialog>
  );
}
