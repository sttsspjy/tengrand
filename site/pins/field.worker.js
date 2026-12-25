import { distanceField } from "./field.js";
self.onmessage = ({ data: { src, w, h } }) => { const out = distanceField(src, w, h); self.postMessage(out, [out.buffer]); };
