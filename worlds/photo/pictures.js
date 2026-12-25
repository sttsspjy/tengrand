// The nine pictures: where each photograph sits in the frame, and how the camera leaves it.
// Placement: image point (ax, ay) sits at screen fraction (sx, sy); k = css px per image px in a 1600 x 900 (or 390 x 844) frame.
export const files = {
  "sky-hero": new URL("./img/sky-hero.webp", import.meta.url).href,
  "sky-quote": new URL("./img/sky-quote.webp", import.meta.url).href,
  "sky-about": new URL("./img/sky-about.webp", import.meta.url).href,
  "sky-skills": new URL("./img/sky-skills.webp", import.meta.url).href,
  "sky-radome": new URL("./img/sky-radome.webp", import.meta.url).href,
  "sky-sea": new URL("./img/sky-sea.webp", import.meta.url).href,
  "sky-tower": new URL("./img/sky-tower.webp", import.meta.url).href,
  "sky-silo": new URL("./img/sky-silo.webp", import.meta.url).href,
  "sky-beach": new URL("./img/sky-beach.webp", import.meta.url).href,
  "hero-land": new URL("./img/hero-land.webp", import.meta.url).href,
  "hero-head": new URL("./img/hero-head.webp", import.meta.url).href,
  "hero-base": new URL("./img/hero-base.webp", import.meta.url).href,
  "quote-land": new URL("./img/quote-land.webp", import.meta.url).href,
  "quote-mount": new URL("./img/quote-mount.webp", import.meta.url).href,
  "quote-head": new URL("./img/quote-head.webp", import.meta.url).href,
  "about-hill": new URL("./img/about-hill.webp", import.meta.url).href,
  "about-windows": new URL("./img/about-windows.png", import.meta.url).href,
  "skills-land": new URL("./img/skills-land.webp", import.meta.url).href,
  "skills-heads": new URL("./img/skills-heads.webp", import.meta.url).href,
  "skills-mounts": new URL("./img/skills-mounts.webp", import.meta.url).href,
  radome: new URL("./img/radome.webp", import.meta.url).href,
  "radome-windows": new URL("./img/radome-windows.png", import.meta.url).href,
  sea: new URL("./img/sea.webp", import.meta.url).href,
  platform: new URL("./img/platform.webp", import.meta.url).href,
  tower: new URL("./img/tower.webp", import.meta.url).href,
  silo: new URL("./img/silo.webp", import.meta.url).href,
  beach: new URL("./img/beach.webp", import.meta.url).href,
  birds: new URL("./img/birds.png", import.meta.url).href,
};

export const HERO = 0, QUOTE = 1, ABOUT = 2, SKILLS = 3, RADOME = 4, SEA = 5, TOWER = 6, SILO = 7, BEACH = 8;

// [wide, tall] placements
export const place = [
  [{ ax: 1424, ay: 1990, sx: 0.5, sy: 0.958, k: 0.58 }, { ax: 1424, ay: 1990, sx: 0.5, sy: 0.945, k: 0.42 }],
  [{ ax: 630, ay: 1748, sx: 0.2, sy: 0.962, k: 0.54 }, { ax: 850, ay: 1748, sx: 0.5, sy: 0.955, k: 0.29 }],
  [{ ax: 2130, ay: 1850, sx: 0.745, sy: 0.79, k: 0.7 }, { ax: 2130, ay: 1850, sx: 0.62, sy: 0.865, k: 0.5 }],
  [{ ax: 1640, ay: 2085, sx: 0.5, sy: 1, k: 0.515 }, { ax: 1640, ay: 2085, sx: 0.5, sy: 0.99, k: 0.36 }],
  [{ ax: 1632, ay: 863, sx: 0.655, sy: 0.43, k: 0.66 }, { ax: 1632, ay: 863, sx: 0.52, sy: 0.665, k: 0.385 }],
  [{ ax: 2115, ay: 1250, sx: 0.27, sy: 0.76, k: 0.75 }, { ax: 2115, ay: 1250, sx: 0.5, sy: 0.79, k: 0.62 }],
  [{ ax: 1637, ay: 1065, sx: 0.7, sy: 0.52, k: 0.55 }, { ax: 1637, ay: 1065, sx: 0.62, sy: 0.64, k: 0.36 }],
  [{ ax: 1915, ay: 640, sx: 0.27, sy: 0.2, k: 0.5 }, { ax: 1915, ay: 640, sx: 0.5, sy: 0.62, k: 0.26 }],
  [{ ax: 1903, ay: 1277, sx: 0.66, sy: 0.76, k: 0.56 }, { ax: 1903, ay: 1277, sx: 0.6, sy: 0.81, k: 0.55 }],
];

// Sky plates: horizon height in the plate, centre column to show in a tall frame, cloud drift, plate aspect
export const skies = [
  { tex: "sky-hero", hy: 0.955, cu: 0.46, flow: 0, aspect: 1.5656 },
  { tex: "sky-quote", hy: 0.965, cu: 0.62, flow: 0.03, aspect: 1.802 },
  { tex: "sky-about", hy: 0.96, cu: 0.5, flow: 0, aspect: 1.5 },
  { tex: "sky-skills", hy: 0.83, cu: 0.5, flow: 0.035, aspect: 1.5 },
  { tex: "sky-radome", hy: 0.95, cu: 0.5, flow: 0, aspect: 1.5 },
  { tex: "sky-sea", hy: 0.583, cu: 0.5, flow: 0, aspect: 1.5 },
  { tex: "sky-tower", hy: 0.95, cu: 0.5, flow: 0.025, aspect: 1.5 },
  { tex: "sky-silo", hy: 0.95, cu: 0.4, flow: 0, aspect: 1.5 },
  { tex: "sky-beach", hy: 0.757, cu: 0.5, flow: 0.012, aspect: 1.778, lock: [3000, 1687] },
];

// box of every cut-out in its photograph
export const box = {
  "hero-land": [0, 1780, 3200, 374], "hero-head": [1200, 1580, 440, 270], "hero-base": [1290, 1770, 240, 250],
  "quote-land": [0, 1500, 3200, 386], "quote-mount": [296, 960, 616, 926], "quote-head": [270, 350, 1220, 935],
  "about-hill": [1180, 1560, 2020, 833], "about-windows": [1950, 1770, 300, 150],
  "skills-land": [0, 1600, 3200, 653], "skills-mounts": [0, 1715, 3200, 190],
  radome: [0, 390, 3200, 2163], "radome-windows": [1080, 1180, 1160, 190],
  sea: [0, 1236, 4400, 1097], platform: [2005, 1070, 220, 196],
  tower: [770, 1000, 1730, 1433], silo: [1190, 620, 1450, 1813], beach: [0, 870, 3000, 977],
};
export const pivot = { hero: [1424, 1822], quote: [575, 1125] };
// x, y, pivot x, pivot y of the seven dish heads; atlas cells of 360 x 260 in a 4 x 2 sheet
export const heads = [[299, 1608, 484, 1779], [515, 1565, 701, 1734], [869, 1638, 1040, 1800], [1269, 1578, 1456, 1761], [1814, 1595, 2002, 1770], [2159, 1608, 2354, 1792], [2687, 1627, 2874, 1798]];
export const lamp = [1903, 919];

// silhouettes, so words can stand in the sky behind the things that pass
const k = 3200 / 1400, q = (l) => l.map(([x, y]) => [x * k, y * k]);
export const shapes = {
  dishHead: [
    [[296, 407], [375, 419], [500, 473], [640, 545], [690, 590], [985, 482], [1040, 420], [1130, 398], [1165, 500], [1135, 560], [1150, 869], [1250, 935], [1350, 1027], [1420, 1097], [1474, 1165], [1472, 1190], [1235, 1262], [1140, 1260], [940, 1240], [835, 1222], [690, 1150], [600, 1090], [540, 1032], [475, 950], [385, 780], [318, 675], [296, 480]],
    [[752, 598], [978, 532], [986, 546], [838, 652]],
    [[862, 672], [1012, 562], [1040, 612], [976, 742]],
    [[1006, 762], [1068, 612], [1094, 616], [1106, 828]],
  ],
  dishMount: [[[540, 1000], [860, 1150], [850, 1240], [796, 1270], [797, 1462], [782, 1540], [862, 1690], [888, 1800], [312, 1800], [318, 1700], [530, 1545], [455, 1400], [395, 1385], [398, 1300], [450, 1140], [455, 1070], [490, 1068]]],
  silo: [q([[532, 1050], [530, 800], [532, 600], [534, 500], [536, 455], [545, 418], [562, 388], [600, 351], [650, 320], [720, 296], [800, 283], [850, 281], [920, 287], [1000, 310], [1050, 338], [1096, 384], [1122, 430], [1131, 470], [1136, 600], [1140, 800], [1143, 1050]])],
  tower: [q([[366, 1100], [368, 800], [363, 640], [357, 556], [343, 548], [343, 533], [347, 522], [370, 509], [430, 489], [520, 475], [620, 467], [700, 465], [800, 467], [900, 474], [1000, 489], [1060, 509], [1084, 524], [1089, 535], [1088, 548], [1074, 560], [1068, 640], [1063, 800], [1065, 1100]])],
};

// Grades. One evening: every picture gets its own exposure so the light falls steadily from first to last.
// sky / sub: exposure, saturation, tone amount, contrast, tint r g b, lift;  top: how much the zenith darkens
export const hours = {
  blue: {
    tones: [[0.012, 0.028, 0.052], [0.33, 0.475, 0.6], [0.97, 0.925, 0.875]], light: [1, 0.82, 0.56], beam: [1, 0.9, 0.74], glint: [0.2, 0.15, 0.11],
    pics: [
      { sky: [0.845, 0.92, 0.12, 0.12, 1, 1, 1, 0], sub: [1.02, 0.95, 0.12, 0.05, 1, 1, 1, 0], top: 0.42, after: [0.12, 0.05, 0.02, 0.09] },
      { sky: [1.251, 0.86, 0.3, 0.1, 0.94, 0.99, 1.04, 0], sub: [1.146, 0.92, 0.04, 0.12, 1.02, 1, 0.99, 0], top: 0.38, after: [0.09, 0.045, 0.045, 0.16] },
      { sky: [0.604, 0.98, 0.2, 0.3, 0.94, 1, 1.03, 0], sub: [0.604, 0.85, 0.24, 0.12, 0.94, 1, 1.1, 0], top: 0.42, after: [0.17, 0.09, 0.04, 0.17] },
      { sky: [1.219, 0.72, 0.42, 0.25, 0.92, 1, 1.02, 0], sub: [1.093, 1.05, 0.1, 0.12, 1, 0.98, 1.02, 0], top: 0.28, after: [0.13, 0.085, 0.055, 0.15] },
      { sky: [0.635, 1.1, 0.2, 0.25, 0.83, 1.0, 1.07, 0], sub: [0.853, 0.92, 0.14, 0.14, 0.93, 1.0, 1.05, 0], top: 0.44, after: [0.15, 0.085, 0.05, 0.22] },
      { sky: [0.409, 1.4, 0.25, 0.3, 0.81, 0.99, 1.11, 0], sub: [0.358, 1.3, 0.28, 0.22, 0.83, 0.99, 1.1, 0], top: 0.4, after: [0.27, 0.165, 0.1, 0.13] },
      { sky: [0.322, 1.3, 0.25, 0.4, 0.84, 1.0, 1.1, 0], sub: [0.716, 1.05, 0.08, 0.22, 1.0, 1, 1.02, 0], top: 0.12, after: [0.15, 0.065, 0.055, 0.3] },
      { sky: [0.538, 1.0, 0.25, 0.25, 0.8, 0.92, 1.16, 0], sub: [0.647, 0.92, 0.08, 0.4, 0.98, 1, 1.08, 0], top: 0.5, after: [0.05, 0.075, 0.09, 0.3] },
      { sky: [0.647, 0.92, 0.12, 0.12, 1, 1, 1, 0], sub: [0.872, 0.95, 0.1, 0.05, 1, 1, 1.02, 0], top: 0.2, after: [0, 0, 0, 0.2] },
    ],
  },
  warm: {
    tones: [[0.045, 0.026, 0.03], [0.6, 0.43, 0.36], [1, 0.93, 0.8]], light: [1, 0.81, 0.54], beam: [1, 0.88, 0.7], glint: [0.3, 0.19, 0.1],
    pics: [
      { sky: [0.819, 0.55, 0.56, 0.15, 1.05, 1, 0.98, 0], sub: [0.95, 0.65, 0.5, 0.1, 1.05, 1, 0.92, 0], top: 0.42, after: [0.34, 0.15, 0.02, 0.17] },
      { sky: [1.092, 0.45, 0.58, 0.1, 1.05, 1, 1, 0], sub: [1.064, 0.62, 0.42, 0.14, 1.08, 1, 0.92, 0], top: 0.24, after: [0.3, 0.13, 0.03, 0.24] },
      { sky: [0.554, 0.5, 0.58, 0.3, 1.04, 1, 1, 0], sub: [0.684, 0.8, 0.34, 0.12, 1.06, 1, 0.9, 0], top: 0.42, after: [0.36, 0.16, 0.03, 0.24] },
      { sky: [1.145, 0.6, 0.6, 0.25, 1.03, 1, 1, 0], sub: [0.919, 0.8, 0.28, 0.1, 1.04, 1, 0.9, 0], top: 0.3, after: [0.3, 0.13, 0.03, 0.22] },
      { sky: [0.594, 0.6, 0.42, 0.25, 1.04, 0.96, 1.02, 0], sub: [0.804, 0.6, 0.4, 0.14, 1.06, 1, 0.92, 0], top: 0.44, after: [0.24, 0.12, 0.055, 0.3] },
      { sky: [0.368, 0.7, 0.4, 0.3, 1.06, 0.94, 1.04, 0], sub: [0.331, 0.45, 0.42, 0.22, 1.05, 0.95, 1.04, 0], top: 0.4, after: [0.38, 0.2, 0.08, 0.17] },
      { sky: [0.329, 0.85, 0.36, 0.4, 1.06, 0.92, 1.1, 0], sub: [0.72, 1.0, 0.16, 0.2, 1.05, 1, 0.92, 0], top: 0.12, after: [0.22, 0.09, 0.05, 0.36] },
      { sky: [0.490, 0.7, 0.34, 0.25, 1.02, 0.93, 1.12, 0], sub: [0.640, 0.8, 0.2, 0.4, 1.12, 1, 0.92, 0], top: 0.5, after: [0.1, 0.05, 0.045, 0.36] },
      { sky: [0.589, 0.55, 0.36, 0.12, 1.03, 0.96, 1.08, 0], sub: [0.857, 0.9, 0.28, 0.05, 1.04, 1, 0.94, 0], top: 0.2, after: [0.07, 0.03, 0, 0.2] },
    ],
  },
  silver: {
    tones: [[0.022, 0.024, 0.027], [0.475, 0.49, 0.505], [0.965, 0.965, 0.955]], light: [1, 0.93, 0.8], beam: [1, 0.97, 0.9], glint: [0.2, 0.2, 0.19],
    pics: [
      { sky: [0.89, 0.04, 0.9, 0.4, 1, 1, 1, 0], sub: [1.1, 0.1, 0.8, 0.25, 1, 1, 1, 0], top: 0.42, after: [0.07, 0.07, 0.065, 0.12] },
      { sky: [1.196, 0.05, 0.9, 0.2, 1.3, 1, 0.75, 0], sub: [1.304, 0.1, 0.85, 0.4, 1.12, 1, 0.88, 0], top: 0.26, after: [0.07, 0.07, 0.07, 0.18] },
      { sky: [0.620, 0.04, 0.9, 0.4, 1, 1, 1, 0], sub: [0.738, 0.1, 0.8, 0.3, 1, 1, 1, 0], top: 0.46, after: [0.13, 0.13, 0.125, 0.18] },
      { sky: [1.299, 0.04, 0.9, 0.55, 1, 1, 1, 0], sub: [1.056, 0.08, 0.85, 0.25, 1.1, 1, 0.9, 0], top: 0.32, after: [0.1, 0.1, 0.095, 0.15] },
      { sky: [0.635, 0.04, 0.9, 0.3, 0.9, 1, 1, 0], sub: [0.908, 0.06, 0.85, 0.3, 1, 1, 1, 0], top: 0.46, after: [0.15, 0.15, 0.145, 0.22] },
      { sky: [0.408, 0.04, 0.9, 0.35, 1, 1, 1, 0], sub: [0.358, 0.04, 0.9, 0.3, 1, 1, 1, 0], top: 0.5, after: [0.26, 0.26, 0.25, 0.14] },
      { sky: [0.343, 0.04, 0.9, 0.5, 1, 1, 1, 0], sub: [0.642, 0.08, 0.85, 0.35, 1.12, 1, 0.88, 0], top: 0.12, after: [0.12, 0.12, 0.115, 0.3] },
      { sky: [0.485, 0.04, 0.9, 0.25, 0.85, 1, 1, 0], sub: [0.792, 0.08, 0.85, 0.5, 1.12, 1, 0.88, 0], top: 0.52, after: [0.07, 0.07, 0.07, 0.3] },
      { sky: [0.805, 0.03, 0.9, 0.4, 0.9, 1, 1, 0], sub: [0.955, 0.08, 0.85, 0.15, 1, 1, 1, 0], top: 0.25, after: [0, 0, 0, 0.2] },
    ],
  },
};
