/** The search box takes the cursor (and so the keyboard) only when the person chose to search, never just because the sheet opened. */
export const wantsSearchFocus = (why: 'open' | 'search' | 'back' | 'more', q = ''): boolean =>
  why === 'search' || ((why === 'back' || why === 'more') && !!q.trim());
