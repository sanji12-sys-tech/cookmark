import { useState, type FormEvent } from 'react';
import type { Status } from '../lib/store';
import { IconBowl } from './Icons';

interface Props {
  status: Exclude<Status, 'ready'>;
  onLogin: (password: string) => Promise<string>;
  onRetry: () => void;
}

/** What you see before the recipes load: loading, the password screen, or "can't reach the server". */
export function Gate({ status, onLogin, onRetry }: Props) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(await onLogin(password));
    setBusy(false);
  };

  return (
    <main className="gate">
      <div className="gate__card">
        <div className="brand">
          <IconBowl size={26} className="clay" strokeWidth={1.6} />
          <span>Cookmark</span>
        </div>

        {status === 'loading' && (
          <p className="muted" role="status">
            Loading your recipes… If the site has been asleep, this can take up to a minute.
          </p>
        )}

        {status === 'offline' && (
          <>
            <p className="body-dim" role="alert">
              Can’t reach Cookmark right now. Check your internet connection, then try again.
            </p>
            <button type="button" className="btn btn--dark btn--lg" onClick={onRetry}>
              Try again
            </button>
          </>
        )}

        {status === 'login' && (
          <form className="form" onSubmit={submit}>
            <label className="field">
              Password
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
                required
              />
            </label>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn btn--dark btn--lg" disabled={busy}>
              {busy ? 'Logging in…' : 'Log in'}
            </button>
            <p className="small muted">This device stays logged in for a year.</p>
          </form>
        )}
      </div>
    </main>
  );
}
