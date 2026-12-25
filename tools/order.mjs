// Orders the chooser's transitions, strongest first, and drops anything without a clip.
import fs from "node:fs";
const f = "public/media/catalog.json", c = JSON.parse(fs.readFileSync(f));
const order = "shutter,louvre,turntable,match-light,silk-sweep,horizon,sun-shadow,page-fold".split(",");
c.transitions = order.map((id) => c.transitions.find((t) => t.id === id)).filter(Boolean);
fs.writeFileSync(f, JSON.stringify(c)); console.log(c.worlds.map((w) => w.id).join(" "), "|", c.transitions.map((t) => t.id).join(" "));
