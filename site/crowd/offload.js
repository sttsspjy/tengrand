// Runs prepare.js in a worker; on this thread if workers are not available.
let worker = null, broken = false, n = 0; const waiting = new Map();
const here = async (job, arg) => (await import("./prepare.js"))[job](arg);
export function prepare(job, arg) {
  if (broken || typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return here(job, arg);
  if (!worker) {
    try { worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" }); } catch { broken = true; return here(job, arg); }
    worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? here(w.job, w.arg).then(w.done, w.fail) : w.done(data.out); };
    worker.onerror = () => { broken = true; for (const w of waiting.values()) here(w.job, w.arg).then(w.done, w.fail); waiting.clear(); worker.terminate(); worker = null; };
  }
  return new Promise((done, fail) => { waiting.set(++n, { job, arg, done, fail }); worker.postMessage({ id: n, job, arg }); });
}
