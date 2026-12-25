/**
 * The logo: a recipe card with a turned corner that is also a fried egg.
 * On a light page it's an outline (a solid black egg looks burnt); in dark mode
 * it's solid. styles.css shows the right one. The same drawing is in
 * public/icons, and as a one-colour icon in Icons.tsx (IconEgg).
 */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <g className="logo__light" fill="none" stroke="currentColor" strokeWidth={4} strokeLinejoin="round" strokeLinecap="round">
        <path d="M42 8C34 9 27 6.5 20 9C11.5 12.5 8 20 9 27.5C10 35 5.5 39 8 45C11 52 17 50.5 23 54C28.5 57.5 34.5 57.5 41 53.5C47 50 53 50.5 55.5 43.5C57.5 37 54 32 55 22Z" />
        <path d="M42 8V17A5 5 0 0 0 47 22H55" />
        <circle className="logo__yolk" cx="31" cy="35" r="11.5" stroke="none" />
      </g>
      <g className="logo__dark" fill="currentColor">
        <path d="M19 7C26 4.5 32 7.5 39.5 6V15.5A8.5 8.5 0 0 0 48 24H57.5C56 31 60 36.5 57.5 44C55 52 48 51.5 42 55.5C35 60 27.5 59.5 22 56C16 52.5 9.5 54 6 46C3 39 8 34.5 7 27C6 19 9.5 10.5 19 7Z" />
        <path d="M43.5 7.5V15.5A4.5 4.5 0 0 0 48 20H56C57.3 20 57.9 18.5 57 17.6L45.9 6.5C45 5.6 43.5 6.2 43.5 7.5Z" />
        <circle className="logo__yolk" cx="31" cy="36" r="13" />
        <path d="M23.5 35A7.6 7.6 0 0 1 30 28.5" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" />
      </g>
    </svg>
  );
}
