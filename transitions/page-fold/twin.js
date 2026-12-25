// A copy of a scene for the part of it that moves on its own (the fold in page-fold, the slab in doorway): the DOM is cloned, then kept level with the live one; its canvases are repainted from the live ones.
export function twin(layer) {
  const el = document.createElement("div"), root = layer.cloneNode(true), at = ["style", "class"]; root.removeAttribute("data-world"); root.setAttribute("aria-hidden", "true"); root.inert = true; el.style.cssText = "position:absolute;inset:0;overflow:hidden;display:none"; el.append(root);
  root.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id"));
  // The world keeps its colours on its own layer, so that style is copied too; only what a transition or the player sets is put back to neutral.
  const own = () => { root.style.cssText = layer.style.cssText; for (const [k, v] of [["position", "absolute"], ["inset", "0"], ["visibility", "visible"], ["transform", "none"], ["clip-path", "none"], ["opacity", "1"], ["z-index", "auto"]]) root.style.setProperty(k, v); };
  own(); const from = [...layer.querySelectorAll("*")], to = [...root.querySelectorAll("*")], cv = from.map((c, i) => [c, to[i]]).filter(([c]) => c.tagName === "CANVAS").map(([c, d]) => [c, d, d.getContext("2d")]);
  let last = 0;
  return { el,
    paint() {
      const now = performance.now(); if (now - last < 13) return; last = now; // a full-size canvas copy on every frame of a 240 Hz screen is waste: about 70 a second look the same
      own(); from.forEach((e, i) => { for (const n of at) { const v = e.getAttribute(n); if (v !== to[i].getAttribute(n)) v === null ? to[i].removeAttribute(n) : to[i].setAttribute(n, v); } });
      for (const [c, d, x] of cv) { if (!c.width || !x) continue; if (d.width !== c.width || d.height !== c.height) { d.width = c.width; d.height = c.height; } x.globalCompositeOperation = "copy"; x.drawImage(c, 0, 0); }
    },
    free() { cv.forEach(([, d]) => (d.width = d.height = 1)); el.remove(); } };
}
