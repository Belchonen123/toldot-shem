// Giving the thread back. A slow phone runs this code several times slower than
// a laptop; work is cut into short turns so a tap or a scroll never waits long.

/**
 * Hand the thread back to the browser and carry on in a task of its own.
 * A message has no minimum delay (a timer waits 4 ms each time) and no special
 * priority, so drawing and input take their turn between two pieces of work.
 */
export function breathe(): Promise<void> {
  return new Promise(resolve => {
    if (typeof MessageChannel === 'undefined') { setTimeout(resolve, 0); return; }
    const channel = new MessageChannel();
    channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
    channel.port2.postMessage(null);
  });
}

/**
 * Wait until the browser has drawn what was just added, so the next piece of
 * work lands in a frame of its own. A page that is not being shown draws
 * nothing, so a short timer stands in for the frame.
 */
export function afterPaint(): Promise<void> {
  return new Promise(resolve => {
    let done = false;
    const go = (): void => { if (!done) { done = true; resolve(); } };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => setTimeout(go, 0));
    setTimeout(go, 80);
  });
}
