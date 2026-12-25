import { closeToast, useToast } from '../lib/toast';

export function ToastBar() {
  const t = useToast();
  return (
    <div className="toast-place" role="status" aria-live="polite">
      {t && (
        <div className="toast" key={t.id}>
          <p>{t.text}</p>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action!.run();
                closeToast();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
