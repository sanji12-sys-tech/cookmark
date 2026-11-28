# Cookmark: notes for Claude Code

Personal recipe app: save recipes from YouTube (Facebook/Instagram import was removed: they block readers; old saved recipes may still carry those sources), plan the week, export a shopping list.
The owner is learning to code; explain changes in plain language and keep commits small with clear messages.

## Commands
- `npm run dev`: Vite web app (5173) + import server (8787) together; Vite proxies `/api` to the server
- `npm run build`: typecheck (`tsc -b`) + production build. Run it before committing.

## Stack
- React 18 + TypeScript + Vite, plain CSS in `src/styles.css` (no CSS framework)
- Data lives in the browser via `idb-keyval` (`src/lib/store.ts`, key `cookmark:v1`). If you change the `Recipe` shape in `src/types.ts`, migrate old saved data in the store's load step.
- `server/` is Express run with `tsx`. `/api/import` gathers page info (`sources.ts`) then asks Claude (`extract.ts`, `@anthropic-ai/sdk`). The key comes from `.env` (`ANTHROPIC_API_KEY`) and must never be sent to the browser or committed.

## Design rules (Anthropic-style)
- Colours: ivory `#FAF9F5` page, white cards, slate `#141413` text and primary buttons, clay `#D97757` as the one accent (icons, focus rings; never as text on white). Warm greys only.
- Serif (`--serif`) for headings, sans (`--sans`) for everything else. No emoji, no gradients.
- Touch targets ≥ 44px, real `<button>`/`<a>`/`<label>`, text contrast ≥ 4.5:1.
- Max 4 photos per recipe (`MAX_PHOTOS`).

## Behaviour to keep
- Shopping list items show every amount and which recipe it's for (`lib/shopping.ts`), grouped by supermarket aisle (`lib/aisles.ts`).
- "Send to email for Apple Notes" shares `Groceries.txt` as an email attachment (Web Share with files, so the phone needs `dev:phone` over https). It's plain text at normal size: a short "Groceries" title line, aisle names, then one ingredient per line, so the user can turn it into a checklist in Notes. The owner uses an iPhone only, no Mac. A `.md` variant (`- [ ]` lines) is offered to test whether Notes makes tick boxes from it.
- "High protein" = nutrition.protein ≥ 30 g per serving, worked out from the numbers, not stored as a tag.
- AI-imported recipes always go through the editable form before saving; show the server's `warnings`.
