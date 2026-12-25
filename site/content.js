// The words as the scenes use them, taken from content/profile.ts.
import { profile as p, craft, capabilities, projects as list } from "@/content/profile";

export const profile = { name: p.name, role: p.role, statement: p.statement, about: p.about, email: p.contact.email, github: p.contact.github };
const alive = craft.find((c) => c.id === "alive");
export const quote = `${alive.before} ${alive.accent}`;
export const skills = capabilities;
export const projects = list;
