import { useEffect, useRef } from 'react';

/**
 * Makes the phone's back gesture (and the browser's back button) close what's on top first:
 * an open sheet or popup, or on Home the "swipe back again to exit" check.
 *
 * How: while anything is listening, one extra history entry (same address) sits on top.
 * Back removes that entry; we catch it and tell the top layer instead of leaving the page.
 */
const layers = [];
let armed = false; // is our extra entry in the history right now?
let skipNextPop = 0;

function arm() {
  if (armed) return;
  window.history.pushState({ ...window.history.state, lvBack: true }, '');
  armed = true;
}

window.addEventListener('popstate', () => {
  if (skipNextPop) { skipNextPop -= 1; return; }
  if (!armed) return;
  armed = false;
  const top = layers[layers.length - 1];
  if (layers.length > 1) arm(); // more layers underneath still want the next back
  top?.onBack();
});

/**
 * Listen for back while something is open. Returns a function to stop listening.
 * When the last layer goes away on its own (e.g. you tapped Close), the extra entry is removed.
 */
export function addBackLayer(onBack) {
  const layer = { onBack };
  layers.push(layer);
  arm();
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
    // wait a moment: closing one sheet often opens another, which can reuse the same entry
    setTimeout(() => {
      if (!layers.length && armed) {
        armed = false;
        skipNextPop += 1;
        window.history.back();
      }
    }, 80);
  };
}

/** Put the extra entry back (used after "swipe back again to exit" times out). */
export function rearmBack() {
  if (layers.length) arm();
}

/**
 * Moving to another screen while our extra entry is on top: the caller should *replace* it
 * instead of pushing, so the history doesn't keep a pointless duplicate.
 */
export function takeOverBackEntry() {
  if (!armed) return false;
  armed = false;
  return true;
}

/** React helper: while `open` is true, Back calls `onClose` instead of leaving the page. */
export function useBackLayer(open, onClose) {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    return addBackLayer(() => ref.current?.());
  }, [open]);
}
