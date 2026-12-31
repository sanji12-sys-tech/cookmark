import { Component, type ReactNode } from 'react';
import { forget } from '../lib/unfinished';

/** Shown instead of an empty white page if part of Cookmark breaks. */
export class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }

  restart = () => {
    // If an unfinished recipe is what broke the screen, it would break it again.
    const [page, id] = window.location.hash.replace(/^#\//, '').split('/');
    if (page === 'add') ['add', 'typed'].forEach(forget);
    if (id && (page === 'edit' || page === 'recheck')) forget(`${page}:${decodeURIComponent(id)}`);
    window.location.hash = '#/';
    window.location.reload();
  };

  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main className="gate">
        <div className="gate__card" role="alert">
          <h1 className="title title--sm">This screen stopped working</h1>
          <p className="body-dim">Your saved recipes are safe. Open them again, and if it keeps happening, note what you tapped just before.</p>
          <button type="button" className="btn btn--dark btn--lg" onClick={this.restart}>
            Open my recipes
          </button>
        </div>
      </main>
    );
  }
}
