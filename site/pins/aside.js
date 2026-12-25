import { distanceField } from "./field.js";

let worker = null;
// distanceField in a worker, so the page keeps moving meanwhile.
export function fieldAside(src, w, h) {
  return new Promise((done) => {
    const here = () => done(distanceField(src, w, h));
    try { worker ??= new Worker(new URL("./field.worker.js", import.meta.url), { type: "module" }); worker.onmessage = ({ data }) => done(data); worker.onerror = () => { worker = null; here(); }; worker.postMessage({ src, w, h }); } catch { here(); }
  });
}
