// Colour of every part per palette: [front, back]. Pages are the grounds the words sit on.
const blue = "#2c40cf", pink = "#ff5257", pinkPale = "#ffb9b6", white = "#f1f1ef", navy = "#0d1346";
const green = "#0d4f3a", lilac = "#b79fea", lilacPale = "#d9cdf6", yellow = "#f4e68a", dark = "#07251b";
const w = "#e6e6e5", ww = "#fbfbfb", soot = "#22242b";

export const looks = {
  ultramarine: {
    table: blue,
    pages: [white, pink, white, pink, white, pink, white, pink, pink], inks: [white, white, white, white, white, white, white, white], contactInk: navy, ringOn: blue, lining: blue, rings: ["#ff9c9a", "#ffb0ad", "#ffc4c1", "#fbd6d3", "#f5e5e3", white],
    parts: { "hero.name": pink, "hero.wall1": white, "hero.wall2": "#ffd2cf", "hero.wall3": "#ffaeab", horn: [white, blue], slice: blue, spring: blue, "rec.body": pink, "rec.plate": pink, "rec.deck": blue, "rec.tape": navy, "rec.reel": white, "rec.hub": blue, "rec.voiceA": pink, "rec.voiceB": blue, "house.foot": pink, "house.wall": white, "house.roof": white, "flow.speech": pink, "flow.strip": pink, "flow.wall": white, spine: navy, "land": white, "land.bed": white, "land.mark": blue, "env.in": [pink, white], "env.letter": white, "env.flap": white, "env.top": [pink, white]},
    light: { sun: [1.0, 0.95, 0.77], sunK: 1.34, sky: [0.57, 0.63, 1.1], skyK: 0.34, fill: [1, 0.86, 0.84], fillK: 0.1, tint: "#eef0ff", around: [0.42, 0.46, 1.35], belowK: 0.42 },
  },
  forest: {
    table: green,
    pages: [yellow, lilac, yellow, lilac, yellow, lilac, yellow, lilac, lilac], inks: [yellow, yellow, yellow, yellow, yellow, yellow, yellow, yellow], contactInk: dark, ringOn: green, lining: green, rings: ["#d9c8a8", "#e2d09c", "#e9d892", "#eedf8c", "#f2e48a", "#f8ee9c"],
    parts: { "hero.name": "#a88be6", "hero.wall1": yellow, "hero.wall2": "#e3dd8c", "hero.wall3": "#d3dba0", horn: [yellow, green], slice: "#17704f", spring: green, "rec.body": lilac, "rec.plate": lilac, "rec.deck": green, "rec.tape": dark, "rec.reel": yellow, "rec.hub": green, "rec.voiceA": lilac, "rec.voiceB": green, "house.foot": lilac, "house.wall": yellow, "house.roof": yellow, "flow.speech": lilac, "flow.strip": lilac, "flow.wall": yellow, spine: dark, "land": yellow, "land.bed": yellow, "land.mark": green, "env.in": [lilac, yellow], "env.letter": "#fbf4c4", "env.flap": yellow, "env.top": [lilac, yellow]},
    light: { sun: [1.0, 0.94, 0.82], sunK: 1.32, sky: [0.75, 0.86, 1.0], skyK: 0.34, fill: [1, 0.95, 0.8], fillK: 0.1, tint: "#f0fff6", around: [0.42, 0.95, 0.72], belowK: 0.4 },
  },
  white: {
    table: "#e0dfde", under: "#f3cdc6",
    pages: [w, w, w, "#f3cdc6", w, "#f3cdc6", w, w, "#f0a79b"], inks: [soot, soot, soot, soot, soot, soot, soot, soot], contactInk: soot, ringOn: "#e5705d", lining: "#dd5a46", rings: ["#f0c2b9", "#f3cfc8", "#f5dad4", "#f7e6e2", "#f9f0ee", ww],
    parts: { "hero.name": "#e8705c", "hero.wall1": ww, "hero.wall2": "#f9dcd6", "hero.wall3": "#f3c0b6", horn: ww, slice: ww, spring: "#e5705d", "rec.body": "#f3cdc6", "rec.plate": "#f3cdc6", "rec.deck": ww, "rec.tape": "#e58474", "rec.reel": ww, "rec.hub": "#e58474", "rec.voiceA": ww, "rec.voiceB": "#ea9486", "house.foot": "#f3cdc6", "house.wall": ww, "house.roof": ww, "flow.speech": "#e8826f", "flow.strip": "#e8826f", "flow.wall": ww, spine: "#b9695c", "land": ww, "land.bed": ww, "land.mark": "#ea9486", "env.in": ["#e8826f", ww], "env.letter": ww, "env.flap": ww, "env.top": ["#e8826f", ww]},
    light: { sun: [1.0, 0.995, 0.985], sunK: 1.14, sky: [1.0, 0.27, 0.2], skyK: 0.66, fill: [1.0, 0.34, 0.24], fillK: 0.3, tint: "#ffffff", around: [0.78, 0.21, 0.155], belowTint: [1, 0.3, 0.22], belowK: 0.36, dim: 0.86, clean: 1, core: "#efb0a4", suns: { 4: [-62, 24] } },
  },
};
export const palettes = [
  { id: "ultramarine", name: "Ultramarine", ground: blue, ink: white, accent: pink },
  { id: "forest", name: "Forest", ground: green, ink: yellow, accent: lilac },
  { id: "white", name: "White", ground: "#dddcda", ink: soot, accent: "#ec6f5c" },
];
