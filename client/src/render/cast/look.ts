// The new cast: characters modelled in Hyper3D from Higgsfield drawings
// (docs/CAST.md). Shown with ?look=cast until the owner approves it; without
// it, nothing in this folder is loaded.
let on = false;
try { on = typeof location !== 'undefined' && new URLSearchParams(location.search).get('look') === 'cast'; } catch { /* no address (tests) */ }

/** Is the new cast on (for the whole visit to the page)? */
export const cast = (): boolean => on;
