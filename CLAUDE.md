# Jaeyoung Portfolio: Claude Guidelines

## north-star

A personal portfolio that is itself the proof of skill. A visitor should feel "this person has taste and can build anything" within 5 seconds, then find concrete capabilities and work.

**Design first. Bold, unique, eye-catching, and fast.** Not a product: no maintenance or scalability concerns, no long-term architecture. One maintainer (the user). Visual quality and smoothness beat everything else.

Rules:
1. **Never ship the generic AI-website look.** (Banned list below.)
2. **Smooth on any machine.** Jank is a design failure, not a perf footnote. (Budget below.)
3. **Content is real.** All copy and facts come from `content/profile.ts`. Never invent projects, clients, metrics or testimonials. (FlowState and Meridian are known placeholders, kept until real apps replace them.)

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, three, lenis. Plain CSS. The scenes in `site/` are plain JavaScript modules without React.
- Borrow freely from open-source code. Copy the source into the repo and adapt it; don't add a package for one component.
- `typescript.ignoreBuildErrors` is OFF. Build must typecheck.

## File map

```
app/page.tsx          # the whole page as plain text: first paint, and the full site when WebGL or JavaScript is missing
app/show.tsx          # client: loads site/engine.js over the plain page, keyboard links to the sections
content/profile.ts    # ALL portfolio copy. Edit text only here.
site/story.js         # order of scenes and joins, how long each one is and how fast it may play
site/engine.js        # scroll position in, one scene or one join out; sets everything up ahead of time
site/power.js         # measures the graphics chip; the result picks strong, middle or weak settings
site/crowd            # opening, about, projects (people on a square); flight.js is the camera path through the Meridian blocks, over the tallest one and down into its shadow
site/pins             # quote (pin screen)
site/paper            # skills (pop-up book; the camera goes round it, the table changes its blue per skill); figures.js holds the small paper models on the rings
site/cord             # contact (cord and tin can)
site/joins            # turntable, silk, fold, shutter, dusk: the moves between scenes
site/media            # pictures and data the scenes load
scripts/              # perf.mjs, cost.mjs, look.mjs (see Verify)
screenshots/          # user's reference sites (taste reference, not to copy)
```

Branches: `samples` holds the design chooser these scenes were picked from (its own Vite project, own history). `overnight/2026-12-10` holds the older worlds (Monolith, Nocturne, Codex).

A scene module exports `{ theme, mount(el, { width, height, reduced, quality, breathe }) }` and mount returns `{ frame(u, time, dt, pointer), resize(w, h), rewind?, press?, ahead?(u), settled?(), dispose() }`. A join exports `{ lean?, prepare(overlay, ...), start(...) }` and start returns `{ seek(t, now), sees?(t), end() }`.

## Banned (overused AI-site patterns)

- Rounded cards in a grid with an icon + title + text; "bento" grids; colored accent strips/borders on boxes
- Purple/blue/pink gradients, aurora/mesh-gradient blobs, gradient-filled headline text, glow-on-everything
- Glassmorphism panels (`backdrop-blur` cards), frosted navbars
- Generic sans defaults: Inter, Poppins, Montserrat, Space Grotesk, Roboto, Open Sans
- Pill badges for skill lists, lucide icon + label rows, "trusted by" rows, emoji, fake stats ("50+ projects")
- Centered hero with "Hi, I'm X 👋" + two buttons; scroll-down mouse icon; floating particles for decoration
- Custom cursor dot+ring follower (the old site's cliché)

## Performance

Target: an office PC with built-in graphics at 1920x1080 stays near 60 fps, and no frame during a scroll takes longer than about 50 ms.
- Nothing is built while scrolling. A spinner covers the page until all scenes and joins are set up and drawn once unseen (9 s at most); heavy preparation runs in workers or in slices with `breathe()`.
- The picture never jumps with the wheel: `follow()` in `site/engine.js` moves it after the page with a soft start and stop and the top speeds from `site/story.js`.
- During a join only the join draws. Scenes stand still unless `quality.strong`. The last join is the exception: the first scene flies on during its first half and the next one during its second (`on` and `from` in `site/story.js`), never both at once.
- Scenes that can rest do (paper, cord): they draw only when something moved, and keep their picture (`preserveDrawingBuffer`).
- Weak machines get fewer samples and a slightly smaller picture, never a different design.
- No React state per scroll frame. Loops pause when the tab is hidden. DPR 2 at most.
- `prefers-reduced-motion` gets a calm, fully readable version.

## Verify

1. `npm run build`, then `npx next start -p 8790`. Measure the built site, not the dev server.
2. `node scripts/perf.mjs http://127.0.0.1:8790/ --w=1920 --h=1080 --luid=0,66223`: a full scroll with real wheel events. `--luid` picks the graphics chip; on this PC `0,66223` is the built-in one and `0,54837` the RTX (they can change after a restart; the result names the chip). One run at a time per chip.
3. `node scripts/cost.mjs <url> [--only=pins,paper]`: milliseconds per frame of each scene.
4. `node scripts/look.mjs <url> <outDir> [--w=390 --h=844 --dpr=2] [--at=0.2,1.5] [--reduced]`, then read the pictures.
5. Zero console errors, no sideways scrolling at 390 px.

## Git

Single maintainer. Commit straight to `main`, short imperative messages. Vercel deploys `main`. No PR rules or rebase policy.

## Comments

Comment the mechanism only (what it does / returns). No storytelling, no changelogs in code.

---

# Multi-agent convention

Main session = **Advisor**: decides concepts, writes briefs, verifies results (screenshots + probe numbers, not the worker's word), merges. **Worker** (subagent): implements exactly its brief, inside its own folder only, then sends a compact, honest completion report (what was built, what was borrowed, probe numbers, known issues, out-of-scope problems noticed). Workers never run `npm install`. Packages go through the Advisor so parallel workers don't corrupt `node_modules`.

---

# Response style (every response, always)

Three facts drive these rules:
1. Humans have small working memory. Anything not on screen is forgotten.
2. Knowing the answer ≠ doing it. If it needs doing, do it.
3. No vagueness or compromises. Always opt for the best possible method.

1. **Number multi-step tasks.** One bounded action per step.
2. **End with one concrete next action.**
3. **Suppress tangents.** Put them after the main point as "Separately: …". Questions the task needs are not tangents.
4. **State results concretely.** "Login now works.", not "I've made some changes…".
5. **Just fix it.** State cause and fix. Call out contradictions or fundamental issues.
6. **Lowest verbosity.** No "Great question", "Let me…", "Hope this helps", no recap of what was just done.
7. **Before sending:** the first and last lines alone must say what happened and what to do next.
