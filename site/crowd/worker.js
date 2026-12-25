import { places, figures } from "./prepare.js";

const pack = (v, list, seen = new Set()) => { if (!v || typeof v !== "object" || seen.has(v)) return list; seen.add(v); if (ArrayBuffer.isView(v)) { if (v.length > 64) list.push(v.buffer); } else for (const k in v) pack(v[k], list, seen); return list; };
self.onmessage = ({ data: { id, job, arg } }) => { try { const out = job === "places" ? places(arg) : figures(arg); self.postMessage({ id, out }, pack(out, [])); } catch (e) { self.postMessage({ id, error: String(e?.stack ?? e) }); } };
