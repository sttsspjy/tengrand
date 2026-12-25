// Three galleries for the same painting: how it is mounted, what room it stands in, and how it is lit.
export const palettes = [
  { id: "night", name: "Evening room", ground: "#16151c", ink: "#f1ece2", accent: "#e0a04a" },
  { id: "day", name: "Morning room", ground: "#dedbd2", ink: "#1d2233", accent: "#24408c" },
  { id: "gold", name: "Black and gold", ground: "#100c09", ink: "#f0dfc0", accent: "#d6a450" },
];
export const looks = {
  night: {
    c: { cSilk: "#0c1a58", cPlum: "#651d49", cLine: "#e08426", cPipe: "#e6e3e8", cEdge: "#1b1938", cBack: "#14225c", cBrass: "#d8a95c", cFoot: "#7d1822", cWall: "#2a4688", cLedge: "#77766a", cFloor: "#3a271e", cRoom: "#3a3b41" },
    lift: [0.0017, 0.0017, 0.0036], blue: 1.05, grain: 1, gold: 0, dam: 1, sat: 1.15, gain: 1.36, sheen: 0.4, gloss: 1.0, exp: 1.0, contrast: 0.22, vig: 0.42, shadow: [0.99, 0.98, 1.02], high: [1.02, 1.0, 0.97], sky: "#a9acc0", ground: "#5f4634", fill: 0.75, bounce: 0.5, side: 0.5, brassEnv: 1,
    key: { color: "#ffe6c4", power: 285, pos: [-3.2, 2.7, 4.0], size: 0.26, angle: 0.74 }, beam: { w: 1.45, h: 1.25, tilt: 0.45, floor: 0.13, k: 1 }, lamp: { color: "#ffecd0", power: 9.5, stage: 23.5, end: 5 },
    css: { "--ink": "#f1ece2", "--soft": "rgba(241,236,226,.74)", "--silk-ink": "#f1ece2", "--silk-soft": "rgba(241,236,226,.74)", "--stage-ink": "#f4efe4", "--stage-soft": "rgba(244,239,228,.8)", "--focus": "#e0a04a" },
  },
  day: {
    c: { cSilk: "#adaea2", cPlum: "#33437e", cLine: "#cf7a2a", cPipe: "#f7f4ec", cEdge: "#8b917f", cBack: "#c4c4b6", cBrass: "#d9b26a", cFoot: "#8d2a2a", cWall: "#2f55a8", cLedge: "#94928a", cFloor: "#d6c8b0", cRoom: "#dcdcd6" },
    lift: [0.0019, 0.002, 0.0038], blue: 1.45, grain: 0.35, wash: 0.4, gold: 0, dam: 0.42, sat: 1.25, gain: 1.34, sheen: 0.6, gloss: 0.3, exp: 1.0, contrast: 0.16, vig: 0.08, shadow: [0.98, 0.99, 1.03], high: [1.0, 1.0, 0.99], sky: "#e2e8f0", ground: "#cfc2ae", fill: 1.15, bounce: 0.5, side: 0.7, brassEnv: 1.4,
    key: { color: "#fff1da", power: 112, pos: [-3.6, 3.2, 3.3], size: 0.2, angle: 1.0 }, beam: { w: 2.4, h: 1.7, tilt: 0.5, floor: 0.45, k: 1 }, lamp: { color: "#fff0d6", power: 9.5, stage: 21, end: 4.5 },
    css: { "--ink": "#1d2233", "--soft": "rgba(29,34,51,.88)", "--silk-ink": "#1d2233", "--silk-soft": "rgba(29,34,51,.8)", "--stage-ink": "#fbf8f0", "--stage-soft": "rgba(251,248,240,.86)", "--focus": "#24408c" },
  },
  gold: {
    c: { cSilk: "#0b0908", cPlum: "#241a12", cLine: "#d9a044", cPipe: "#c79a4e", cEdge: "#120e0c", cBack: "#2b2624", cBrass: "#eab75c", cFoot: "#2a1a12", cWall: "#232126", cLedge: "#4a3f33", cFloor: "#241b17", cRoom: "#2f3036" },
    lift: [0.0022, 0.0018, 0.0018], blue: 1.05, grain: 0.9, gold: 1, dam: 1, sat: 1.15, gain: 1.34, sheen: 1, gloss: 0.85, exp: 1.0, contrast: 0.26, vig: 0.5, shadow: [0.99, 0.985, 1.0], high: [1.02, 1.0, 0.965], sky: "#8d97a4", ground: "#4a2f1a", fill: 0.75, bounce: 0.4, side: 0.5, brassEnv: 1.6,
    key: { color: "#ffe8c8", power: 190, pos: [-3.0, 2.6, 4.2], size: 0.26, angle: 0.74 }, beam: { w: 1.45, h: 1.25, tilt: 0.45, floor: 0.10, k: 1 }, lamp: { color: "#ffe2b6", power: 9.5, stage: 27, end: 6 },
    css: { "--ink": "#f0dfc0", "--soft": "rgba(240,223,192,.74)", "--silk-ink": "#f0dfc0", "--silk-soft": "rgba(240,223,192,.76)", "--stage-ink": "#f3e4c8", "--stage-soft": "rgba(243,228,200,.8)", "--focus": "#d6a450" },
  },
};
