/**
 * The address if it's a normal web link, else ''. Links can come from other
 * people's pages, and one starting "javascript:" would run code when tapped.
 */
export const safeLink = (url: unknown): string => (typeof url === 'string' && /^https?:\/\//i.test(url.trim()) ? url.trim() : '');
