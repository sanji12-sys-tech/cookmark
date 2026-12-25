import { useEffect, useRef, useState, type TouchEvent } from 'react';
import type { Recipe } from '../types';
import { actions } from '../lib/store';
import { findTimers, ingredientsIn } from '../lib/cook';
import { useCooking } from '../lib/cooking';
import { baseServings, makesText } from '../lib/plan';
import { scaleAmount } from '../lib/quantity';
import { byGroup, fmtClock, youtubeId } from '../lib/recipe';
import { back, href } from '../lib/router';
import { toast } from '../lib/toast';
import { Modal } from './Modal';
import { IconClock, IconClose, IconList, IconPlay } from './Icons';

/** One step at a time in large type, with timers, for a phone propped up in the kitchen. */
export function CookMode({ recipe: r, makes }: { recipe: Recipe; makes: number }) {
  const { cooking, now, goTo, startTimer, stopTimer, finish } = useCooking(r.id, makes);
  const [listOpen, setListOpen] = useState(false);
  const steps = r.steps ?? [];
  const n = Math.min(cooking.step, steps.length - 1);
  const step = steps[n];
  const last = n === steps.length - 1;
  const factor = cooking.makes / baseServings(r);
  const video = youtubeId(r.link);
  const text = useRef<HTMLHeadingElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);

  const move = (by: number) => {
    const to = n + by;
    if (to >= 0 && to < steps.length) goTo(to);
  };
  // Read the new step out to screen readers, and start it from the top.
  useEffect(() => {
    text.current?.focus({ preventScroll: true });
    text.current?.closest('.cook__body')?.scrollTo(0, 0);
  }, [n]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (listOpen) return;
      if (e.key === 'ArrowRight') move(1);
      if (e.key === 'ArrowLeft') move(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const onTouchEnd = (e: TouchEvent) => {
    const from = touch.current;
    touch.current = null;
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from.x;
    const dy = e.changedTouches[0].clientY - from.y;
    // From the very edge, a swipe is iPhone's own "back".
    if (from.x > 30 && Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) move(dx < 0 ? 1 : -1);
  };
  const done = () => {
    finish();
    actions.patchRecipe(r.id, { timesCooked: (r.timesCooked ?? 0) + 1, lastCooked: Date.now() });
    toast('Marked as cooked. Enjoy!');
    back(href.recipe(r.id));
  };

  return (
    <main className="cook">
      <header className="cook__head">
        <button type="button" className="icon-btn" onClick={() => back(href.recipe(r.id))} aria-label="Leave cook mode">
          <IconClose size={20} />
        </button>
        <div className="cook__where">
          <p className="cook__title">{r.title}</p>
          <p className="small muted">
            Step {n + 1} of {steps.length}
          </p>
        </div>
        <button type="button" className="btn" onClick={() => setListOpen(true)}>
          <IconList />
          Ingredients
        </button>
      </header>
      <progress className="cook__progress" max={steps.length} value={n + 1} aria-label="Steps done" />

      <div
        className="cook__body"
        onTouchStart={(e) => (touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null)}
        onTouchEnd={onTouchEnd}
      >
        <div className="cook__step">
          <h1 ref={text} tabIndex={-1} className="cook__text">
            {step.text}
          </h1>
          <StepIngredients step={step.text} r={r} factor={factor} />
          <div className="row wrap gap">
            {findTimers(step.text).map((t) => (
              <button key={t.seconds} type="button" className="btn btn--lg" onClick={() => startTimer(t.label, t.seconds)}>
                <IconClock size={18} />
                Start {t.label} timer
              </button>
            ))}
            {step.at !== undefined && video && (
              <a className="btn btn--lg" href={`https://www.youtube.com/watch?v=${video}&t=${step.at}s`} target="_blank" rel="noopener noreferrer">
                <IconPlay size={14} />
                Watch this step
              </a>
            )}
          </div>
        </div>
      </div>

      <footer className="cook__foot">
        {cooking.timers.length > 0 && (
          <ul className="timers">
            {cooking.timers.map((t) => (
              <li key={t.id} className={t.rang ? 'timer timer--done' : 'timer'} role={t.rang ? 'alert' : undefined}>
                <button type="button" className="timer__go" onClick={() => goTo(t.step)}>
                  <strong>{t.rang ? 'Time’s up' : fmtClock(Math.ceil((t.endsAt - now) / 1000))}</strong>
                  <span>
                    {t.label}, step {t.step + 1}
                  </span>
                </button>
                <button type="button" className="timer__stop" onClick={() => stopTimer(t.id)} aria-label={`Stop the ${t.label} timer`}>
                  <IconClose />
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="cook__nav">
          <button type="button" className="btn" onClick={() => move(-1)} disabled={n === 0}>
            Back
          </button>
          {last ? (
            <button type="button" className="btn btn--dark" onClick={done}>
              Finish
            </button>
          ) : (
            <button type="button" className="btn btn--dark" onClick={() => move(1)}>
              Next step
            </button>
          )}
        </div>
      </footer>

      {listOpen && (
        <Modal label="Ingredients" onClose={() => setListOpen(false)} width={560}>
          <div className="row between gap">
            <div>
              <h2 className="title title--sm">Ingredients</h2>
              <p className="small muted">{makesText(r, cooking.makes)}</p>
            </div>
            <button type="button" className="icon-btn" onClick={() => setListOpen(false)} aria-label="Close">
              <IconClose size={18} />
            </button>
          </div>
          {byGroup(r.ingredients).map((g, k) => (
            <div key={k}>
              {g.group && <h3 className="group">{g.group}</h3>}
              <ul className="ing-list">
                {g.items.map((i, m) => (
                  <li key={m}>
                    <span className="ing-list__q">{scaleAmount(i.q, factor)}</span>
                    <span>{i.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Modal>
      )}
    </main>
  );
}

function StepIngredients({ step, r, factor }: { step: string; r: Recipe; factor: number }) {
  const used = ingredientsIn(step, r.ingredients);
  if (!used.length) return null;
  return (
    <ul className="cook__uses" aria-label="Ingredients this step mentions">
      {used.map((i, n) => (
        <li key={n}>
          <strong>{scaleAmount(i.q, factor)}</strong> {i.name}
          {i.group && used.some((x) => x !== i && x.name === i.name) && <span className="muted"> for {i.group.toLowerCase()}</span>}
        </li>
      ))}
    </ul>
  );
}
