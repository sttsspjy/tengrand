// Three colourways. Colours in look are linear light unless written as hex.
export const PALETTES = [
  { id: "emerald", name: "Emerald", ground: "#07261d", ink: "#f0f5ea", accent: "#8fd0ae",
    look: { silk: [.0018, .050, .034], lining: [.085, .118, .080], sheen: [.034, .275, .185], sheen2: [.42, .50, .38], pale: [.95, .92, .76], bounce: .7, ground: [.0042, .021, .0155], groundLight: [.8, 1.0, .32], glow: 1, lift: .18,
      key: [4.2, 3.95, 3.45], back: [2.6, 2.8, 2.0], fill: [.26, .40, .42], low: [.06, .11, .115], box: [2.7, 2.6, 2.4], rim: [1.0, 1.2, 1.15], exposure: 1.0, sat: 1.02, vig: .28, dusk: .55, lo: [.94, 1, 1.02], hi: [1.03, 1, .96] },
    objects: { metal: [[.80, .74, .62], .27, 1], metalDark: [[.16, .15, .13], .34, 1], grille: [[.74, .69, .58], .30, 1], stone: [[.52, .47, .37], .62, 0], glow: [5.2, 2.35, .72], brass: [[.86, .60, .28], .24, 1], brassDark: [[.34, .22, .10], .34, 1], ivory: [[.56, .50, .39], .30, 0], roof: [[.46, .41, .32], .60, 0], column: [[.40, .38, .32], .36, 1], columnTop: [[.88, .60, .26], .27, 1], plinth: [[.0065, .036, .027], .62, 0] } },
  { id: "apricot", name: "Apricot", ground: "#dcc0ad", ink: "#3b1c12", accent: "#b4552d",
    look: { stack: .70, silk: "#c48a68", lining: "#ecd4c2", sheen: [.80, .62, .49], ground: "#e6c8b4", groundLight: [.52, .92, .42], pale: [1, .90, .80], bounce: .55, glow: .9, lift: .12,
      key: [2.05, 1.88, 1.74], back: [1.0, .8, .62], fill: [.50, .49, .50], low: [.27, .215, .19], box: [1.35, 1.27, 1.2], rim: [.5, .5, .5], exposure: 1.0, sat: .92, vig: .14, dusk: .86, lo: [1, .98, .99], hi: [1, 1, .99] },
    objects: { metal: [[.86, .80, .74], .26, 1], metalDark: [[.20, .15, .13], .34, 1], grille: [[.80, .74, .68], .30, 1], stone: [[.56, .47, .39], .62, 0], glow: [5.2, 2.35, .72], brass: [[.90, .62, .36], .24, 1], brassDark: [[.38, .22, .14], .34, 1], ivory: [[.62, .53, .45], .34, 0], roof: [[.60, .50, .42], .60, 0], column: [[.66, .54, .46], .36, 1], columnTop: [[.80, .36, .17], .28, 1], plinth: [[.47, .235, .145], .7, 0] } },
  { id: "ink", name: "Ink and pearl", ground: "#0b1122", ink: "#ece9e4", accent: "#b9c4dc",
    look: { silk: "#101a33", lining: "#a39c95", sheen: [.30, .38, .57], ground: "#141b2c", groundLight: [1, .9, .32], sheen2: [.40, .39, .38], pale: [.95, .93, .9], bounce: 1, glow: .6, lift: .16,
      key: [3.6, 3.4, 3.2], back: [1.1, 1.1, 1.3], fill: [.30, .33, .42], low: [.08, .088, .125], box: [2.8, 2.7, 2.6], rim: [1.3, 1.35, 1.5], exposure: 1.05, sat: 1, vig: .28, dusk: .55, lo: [.98, .99, 1.04], hi: [1.02, 1, .97] },
    objects: { metal: [[.80, .80, .82], .25, 1], metalDark: [[.12, .12, .14], .32, 1], grille: [[.72, .72, .75], .30, 1], stone: [[.60, .58, .56], .6, 0], glow: [5.2, 2.35, .72], brass: [[.82, .80, .78], .22, 1], brassDark: [[.20, .20, .22], .32, 1], ivory: [[.62, .60, .57], .3, 0], roof: [[.52, .50, .485], .58, 0], column: [[.46, .47, .52], .34, 1], columnTop: [[.88, .80, .68], .25, 1], plinth: [[.014, .019, .034], .6, 0] } },
];
