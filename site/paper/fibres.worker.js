import { fibres } from "./fibres.js";
self.onmessage = () => { const out = fibres(); self.postMessage(out, [out.buffer]); };
