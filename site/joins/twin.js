// A print of a scene for the part of it that moves on its own while the page folds: its elements are cloned once, paint() copies the picture and the styles of this moment.
export function twin(layer) {
  const el = document.createElement("div"), root = layer.cloneNode(true); root.removeAttribute("data-world"); root.className = layer.className.replace(/\boff\b/, ""); root.setAttribute("aria-hidden", "true"); root.inert = true;
  el.className = "twin"; root.querySelectorAll("[id]").forEach((e) => e.removeAttribute("id")); el.append(root);
  const own = [...layer.querySelectorAll("*")], theirs = [...root.querySelectorAll("*")], src = layer.querySelector("canvas"), dst = root.querySelector("canvas"), x = dst.getContext("2d");
  return { el, paint() {
    root.className = layer.className.replace(/\boff\b/, ""); const st = root.style; for (const k of layer.style) if (k.startsWith("--")) st.setProperty(k, layer.style.getPropertyValue(k));
    own.forEach((e, i) => { const v = e.getAttribute("style"), t = theirs[i]; if (v !== t.getAttribute("style")) v === null ? t.removeAttribute("style") : t.setAttribute("style", v); });
    if (dst.width !== src.width || dst.height !== src.height) { dst.width = src.width; dst.height = src.height; } x.globalCompositeOperation = "copy"; x.drawImage(src, 0, 0);
  } };
}
