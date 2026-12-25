export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const span = (t, a, b) => clamp((t - a) / (b - a));
export const smooth = (t) => ((t = clamp(t)), t * t * (3 - 2 * t));
export const smoother = (t) => ((t = clamp(t)), t * t * t * (t * (t * 6 - 15) + 10));

// Gives the page back to the browser between two pieces of set-up work; resolves after the next frame has been painted.
export const breathe = () => new Promise((done) => {
  if (document.hidden) return setTimeout(done, 0);
  requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); done(); }; c.port2.postMessage(0); });
});

const pictures = new Map();
// A decoded picture, fetched once.
export const picture = (url) => { if (!pictures.has(url)) pictures.set(url, fetch(url).then((r) => r.blob()).then((b) => createImageBitmap(b, { colorSpaceConversion: "none", premultiplyAlpha: "none" }))); return pictures.get(url); };
