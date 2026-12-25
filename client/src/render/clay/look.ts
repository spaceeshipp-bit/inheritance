// The claymation look: a sample for the owner to approve (docs/BUILD_PLAN.md,
// "Graphics"). Off unless the address says ?look=clay; nothing else about the
// game changes with it, and with it off none of this folder's work is done.
let on = false;
try { on = typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') === 'clay'; } catch { /* no address (tests) */ }

/** Is the claymation look on (for the whole visit to the page)? */
export const clay = (): boolean => on;
