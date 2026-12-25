import { IconMinus, IconPlus } from './Icons';

interface Props {
  value: number;
  /** "servings", or "batches" when the recipe doesn't say how many it serves. */
  unit: string;
  onChange: (n: number) => void;
}

/** Minus, a number, plus. */
export function Stepper({ value, unit, onChange }: Props) {
  return (
    <div className="stepper" role="group" aria-label={unit}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label={`Fewer ${unit}`}>
        <IconMinus />
      </button>
      <output aria-live="polite">
        {value} <span>{value === 1 ? unit.replace(/(ch)es$|s$/, '$1') : unit}</span>
      </output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= 99} aria-label={`More ${unit}`}>
        <IconPlus />
      </button>
    </div>
  );
}
