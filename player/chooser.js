// The decision tree: start from a world, swap chapters and transitions, play the result.
const cat = await (await fetch("media/catalog.json")).json();
const MIXES = [
  { name: "One sunny day", line: "Stone, hard sun and long shadows, ending at night.", chapters: ["crowd:hero", "quotes-a:vantage", "house:about", "house:skills", "crowd:projects", "steppe:contact"], joins: ["sun-shadow", "sun-shadow", "native", "horizon", "horizon"] },
  { name: "After dark", line: "Everything comes out of the dark in one pool of light.", chapters: ["movement:hero", "quotes-b:matches", "screen:about", "screen:skills", "screen:projects", "photo:contact"], joins: ["match-light", "match-light", "native", "native", "match-light"] },
  { name: "Made by hand", line: "Cord, silk and paper.", chapters: ["cord:hero", "silk:quote", "silk:about", "paper:skills", "paper:projects", "cord:contact"], joins: ["silk-sweep", "native", "page-fold", "native", "page-fold"] },
];
const $ = (s, r = document) => r.querySelector(s);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); for (const k of kids.flat()) if (k != null) n.append(k); return n; };
const ROLES = [["hero", "Opening"], ["quote", "Quote"], ["about", "About"], ["skills", "Skills"], ["projects", "Projects"], ["contact", "Contact"]];
const W = Object.fromEntries(cat.worlds.map((w) => [w.id, w])), T = Object.fromEntries(cat.transitions.map((t) => [t.id, t]));
const full = cat.worlds.filter((w) => !w.pack);
const KEY = "tg-samples-1";
const fromWorld = (id) => ({ chapters: ROLES.map(([r]) => `${id}:${W[id].scenes.find((s) => s.role === r).id}`), joins: ROLES.slice(1).map(() => "native") });
let st = { ...fromWorld(full[0].id), palettes: {}, tab: "worlds", note: "" };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.chapters?.every((c) => W[c.split(":")[0]]?.scenes.some((x) => x.id === c.split(":")[1]))) st = { ...st, ...s }; } catch {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch {} };
const pal = (wid) => st.palettes[wid] ?? W[wid].palettes[0]?.id;
const sceneOf = (c) => { const [wid, sid] = c.split(":"); return { w: W[wid], s: W[wid].scenes.find((x) => x.id === sid), i: W[wid].scenes.findIndex((x) => x.id === sid) }; };
const still = (wid, sid) => `media/${wid}/${sid}.${pal(wid)}.jpg`;
const nativeOk = (k) => { const a = sceneOf(st.chapters[k]), b = sceneOf(st.chapters[k + 1]); return a.w === b.w && b.i === a.i + 1 && !a.w.pack; };
const joinOf = (k) => (st.joins[k] === "native" && !nativeOk(k) ? "shutter" : st.joins[k]);
const url = (o) => `play.html?${new URLSearchParams(o)}`;
const mixUrl = (chapters, joins) => url({ mix: chapters.join(","), t: joins.join(","), palettes: [...new Set(chapters.map((c) => c.split(":")[0]))].map((w) => `${w}:${pal(w)}`).join(",") });

function shot(src, video, alt) {
  const box = el("span", { className: "shot" }, el("img", { src, alt, loading: "lazy" }));
  if (video) {
    const on = () => { if (matchMedia("(prefers-reduced-motion: reduce)").matches) return; let v = $("video", box); if (!v) { v = el("video", { src: video, muted: true, loop: true, playsInline: true }); box.append(v); } v.play().then(() => box.classList.add("on")).catch(() => {}); };
    const off = () => { box.classList.remove("on"); $("video", box)?.pause(); };
    box.addEventListener("pointerenter", on); box.addEventListener("pointerleave", off);
  }
  return box;
}
function view(src, marks, count) {
  const d = $("#viewer"), f = $("iframe", d), bar = $("#vbar");
  f.name = src.split("?")[1] ?? ""; f.src = src; // the name carries the choices too, for hosts that drop the query
  bar.replaceChildren(el("button", { textContent: "Close", onclick: () => d.close() }), ...marks.map((m, k) => el("button", { className: "ghost", textContent: m, onclick: () => { f.contentWindow.postMessage({ goto: k, f: count?.[k] }, location.origin === "null" ? "*" : location.origin); f.focus(); } })));
  d.showModal(); f.onload = () => f.focus();
  d.onclose = () => (f.src = "about:blank");
}
const playWorld = (w) => view(url({ world: w.id, palette: pal(w.id) }), w.scenes.map((s) => (w.pack ? s.name : ROLES.find(([r]) => r === s.role)?.[1] ?? s.name)), w.scenes.map((s) => s.still));
const playChapters = (chapters, joins) => view(mixUrl(chapters, joins), ROLES.map(([, n]) => n), chapters.map((c) => sceneOf(c).s.still));
const playMix = () => playChapters(st.chapters, st.joins.map((_, k) => joinOf(k)));
const swatches = (w) => el("div", { className: "sw" }, w.palettes.map((p) => { const b = el("button", { title: p.name, onclick: () => { st.palettes[w.id] = p.id; commit(); } }, el("i")); b.ariaLabel = `${p.name} colours`; b.ariaPressed = pal(w.id) === p.id; b.firstChild.style.background = `linear-gradient(135deg, ${p.ground} 50%, ${p.accent} 50%)`; return b; }));

const views = {
  worlds: () => [
    el("p", { className: "lead", textContent: "Each one is a complete site in a single look. Play the ones that catch your eye, then use one as your starting point. You can swap any chapter afterwards." }),
    el("div", { className: "worlds" }, full.map((w) => el("article", { className: "world" },
      el("button", { onclick: () => playWorld(w), ariaLabel: `Play ${w.name}`, style: "display:block;width:100%" }, shot(still(w.id, w.scenes[0].id), `media/${w.id}/film.mp4`, `${w.name}, opening`)),
      el("h2", { textContent: w.name }), el("p", { textContent: w.line }),
      el("div", { className: "row" }, el("button", { className: "btn main", textContent: "Play", onclick: () => playWorld(w) }),
        el("button", { className: "btn", textContent: st.chapters.every((c) => c.startsWith(w.id + ":")) ? "Your starting point" : "Start from this", onclick: () => { Object.assign(st, fromWorld(w.id)); commit(); } }), swatches(w))))),
    el("section", { className: "mixes" }, el("h2", { textContent: "Mixes to try" }), el("p", { className: "lead", style: "margin:0", textContent: "Chapters from different worlds, put together because their light and colour follow on." }),
      MIXES.map((m) => el("article", { className: "mix" }, el("h3", { textContent: m.name }), el("p", { textContent: m.line }),
        el("button", { className: "six", ariaLabel: `Play ${m.name}`, onclick: () => playChapters(m.chapters, m.joins) }, m.chapters.map((c) => shot(still(...c.split(":")), null, ""))),
        el("div", { className: "row" }, el("button", { className: "btn main", textContent: "Play", onclick: () => playChapters(m.chapters, m.joins) }), el("button", { className: "btn", textContent: "Start from this", onclick: () => { st.chapters = [...m.chapters]; st.joins = [...m.joins]; commit(); } }))))),
  ],
  chapters: () => [
    el("p", { className: "lead", textContent: "Pick one slide for each chapter. Any slide works with any other." }),
    ...ROLES.map(([role, label], k) => el("section", { className: "chapter" }, el("h2", { textContent: label }),
      el("div", { className: "strip" }, cat.worlds.flatMap((w) => w.scenes.filter((s) => s.role === role).map((s) => { const id = `${w.id}:${s.id}`; const b = el("button", { className: "opt", onclick: () => { st.chapters[k] = id; commit(); } }, shot(still(w.id, s.id), `media/${w.id}/${s.id}.mp4`, ""), el("b", { textContent: w.pack ? s.name : w.name })); b.ariaPressed = st.chapters[k] === id; return el("div", { className: "optwrap" }, b, el("button", { className: "see", textContent: "View full screen", onclick: () => view(url({ world: w.id, scene: s.id, palette: pal(w.id) }), []) })); }))))),
  ],
  transitions: () => [
    el("p", { className: "lead", textContent: "How one chapter becomes the next. Chapters that come from the same world can keep their built-in move." }),
    ...st.joins.map((_, k) => { const cur = joinOf(k); const opts = [...(nativeOk(k) ? [{ id: "native", name: "Built-in move" }] : []), ...cat.transitions]; const a = sceneOf(st.chapters[k]), b = sceneOf(st.chapters[k + 1]);
      return el("section", { className: "join" }, el("div", {}, el("div", { className: "pair" }, shot(still(a.w.id, a.s.id), null, ""), shot(still(b.w.id, b.s.id), null, "")), el("h3", { textContent: `${ROLES[k][1]} to ${ROLES[k + 1][1]}`, style: "font-size:18px;font-weight:600" }), el("button", { className: "see", textContent: "Try it", onclick: () => view(url({ mix: `${st.chapters[k]},${st.chapters[k + 1]}`, t: cur, palettes: `${a.w.id}:${pal(a.w.id)},${b.w.id}:${pal(b.w.id)}` }), []) })),
        el("div", { className: "strip" }, opts.map((t) => { const o = el("button", { className: "opt", onclick: () => { st.joins[k] = t.id; commit(); } }, t.id === "native" ? shot(still(a.w.id, a.s.id), `media/${a.w.id}/${a.s.id}.out.mp4`, "") : shot(`media/t/${t.id}.jpg`, `media/t/${t.id}.mp4`, ""), el("b", { textContent: t.name })); o.ariaPressed = cur === t.id; return o; }))); }),
  ],
  site: () => { const text = summary(); const ta = el("textarea", { className: "notes", id: "picks", readOnly: true, value: text }); const note = el("textarea", { className: "notes", id: "note", value: st.note, placeholder: "Anything you want changed", style: "min-height:110px;margin-top:8px" }); note.oninput = () => { st.note = note.value; save(); ta.value = summary(); };
    const copy = el("button", { className: "btn", textContent: "Copy my picks", onclick: async () => { ta.select(); try { await navigator.clipboard.writeText(ta.value); } catch { document.execCommand("copy"); } copy.textContent = "Copied"; } });
    return [el("p", { className: "lead", textContent: "Play the site you put together. When it feels right, copy your picks and paste them back into the chat." }), el("div", { className: "row", style: "margin:0 0 24px" }, el("button", { className: "btn main", textContent: "Play my site", onclick: playMix }), copy), el("label", { htmlFor: "note", textContent: "Notes" }), note, el("label", { htmlFor: "picks", textContent: "Your picks", style: "display:block;margin:20px 0 8px" }), ta]; },
};
const summary = () => [...ROLES.map(([, n], k) => { const { w, s } = sceneOf(st.chapters[k]); return `${n}: ${w.name}${w.pack ? `, ${s.name}` : ""} (${st.chapters[k]}, ${W[w.id].palettes.find((p) => p.id === pal(w.id))?.name} colours)`; }), ...st.joins.map((_, k) => `${ROLES[k][1]} to ${ROLES[k + 1][1]}: ${joinOf(k) === "native" ? "built-in move" : T[joinOf(k)].name}`), ...(st.note ? [`Notes: ${st.note}`] : [])].join("\n");
const TABS = [["worlds", "Choose a world"], ["chapters", "Swap chapters"], ["transitions", "Choose transitions"], ["site", "Your site"]];
function render(top) {
  const y = scrollY, strips = [...document.querySelectorAll(".strip")].map((s) => s.scrollLeft);
  $("#tabs").replaceChildren(...TABS.map(([id, n]) => { const b = el("button", { textContent: n, onclick: () => { st.tab = id; save(); render(true); } }); b.setAttribute("aria-current", st.tab === id); return b; }));
  $("#main").replaceChildren(...views[st.tab]());
  $("#tray").replaceChildren(el("div", { className: "film" }, ROLES.map(([, n], k) => { const { w, s } = sceneOf(st.chapters[k]); return el("button", { title: `Change ${n}`, onclick: () => { st.tab = "chapters"; render(true); document.querySelectorAll(".chapter")[k].scrollIntoView({ block: "center" }); } }, shot(still(w.id, s.id), null, ""), el("span", { textContent: n })); })), el("button", { className: "btn main", textContent: "Play my site", onclick: playMix }));
  if (top) scrollTo(0, 0); else { scrollTo(0, y); document.querySelectorAll(".strip").forEach((s, i) => (s.scrollLeft = strips[i] ?? 0)); }
}
function commit() { save(); render(); }
if (!views[st.tab]) st.tab = "worlds";
render(true);
