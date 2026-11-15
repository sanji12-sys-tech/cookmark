import { useState } from 'react';
import { IconBowl } from './Icons';

interface Props {
  src?: string;
  tint: string;
  alt: string;
  className?: string;
  label?: string;
  iconSize?: number;
}

/** A recipe photo, or a warm placeholder when there isn't one (or it fails to load). */
export function Photo({ src, tint, alt, className = '', label = 'No photo yet', iconSize = 40 }: Props) {
  const [broken, setBroken] = useState(false);
  if (src && !broken) {
    return <img className={`photo ${className}`} src={src} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(true)} />;
  }
  return (
    <div className={`photo photo--empty ${className}`} style={{ background: tint }} role="img" aria-label={`${alt}: ${label}`}>
      <IconBowl size={iconSize} strokeWidth={1.2} />
      {label && <span>{label}</span>}
    </div>
  );
}
