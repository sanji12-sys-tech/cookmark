import { back } from '../lib/router';
import { IconBack } from './Icons';

/** Goes back to where you came from, or to `to` if you opened this page directly. */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <a
      className="back-link"
      href={to}
      onClick={(e) => {
        e.preventDefault();
        back(to);
      }}
    >
      <IconBack size={18} />
      {label}
    </a>
  );
}
