import { fibres } from "./fibres.js";

// The pulp texture, drawn in a worker, so the page keeps moving meanwhile.
export const fibresAside = () => new Promise((done) => {
  try { const w = new Worker(new URL("./fibres.worker.js", import.meta.url), { type: "module" }); w.onmessage = ({ data }) => { w.terminate(); done(data); }; w.onerror = () => { w.terminate(); done(fibres()); }; w.postMessage(0); } catch { done(fibres()); }
});
