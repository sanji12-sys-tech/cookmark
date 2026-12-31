import { useState } from 'react';
import { IconEgg } from './Icons';

interface Props {
  src?: string;
  tint: string;
  alt: string;
  className?: string;
  label?: string;
  iconSize?: number;
  /** The main picture on the screen: load it straight away. */
  first?: boolean;
}

/** A recipe photo, or a warm placeholder when there isn't one (or it fails to load). */
export function Photo({ src, tint, alt, className = '', label = 'No photo yet', iconSize = 40, first = false }: Props) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return <img className={`photo ${className}`} src={src} alt={alt} loading={first ? 'eager' : 'lazy'} decoding="async" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  }
  return (
    <div className={`photo photo--empty ${className}`} style={{ background: tint }} {...(alt ? { role: 'img', 'aria-label': label ? `${alt}: ${label}` : alt } : { 'aria-hidden': true })}>
      <IconEgg size={iconSize} strokeWidth={1.2} />
      {label && <span>{label}</span>}
    </div>
  );
}
