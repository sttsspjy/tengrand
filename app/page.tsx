import { capabilities, chapters, craft, profile, projects } from "@/content/profile";
import { TOTAL } from "@/site/story.js";
import { Show } from "./show";

export default function Page() {
  const alive = craft.find((c) => c.id === "alive")!;
  return (
    <>
      <main className="plain">
        <header>
          <h1>{profile.name}</h1>
          <p className="role">{profile.role}</p>
          <p className="state">{profile.statement}</p>
        </header>
        <section>
          <h2>{`${alive.before} ${alive.accent}`}</h2>
        </section>
        <section>
          <h2>{chapters.about}</h2>
          {profile.about.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>
        <section>
          <h2>{chapters.skills}</h2>
          {capabilities.map((c) => (
            <div key={c.id}>
              <h3>{c.title}</h3>
              <p>{c.line}</p>
              <p>{c.items.join(", ")}</p>
            </div>
          ))}
        </section>
        <section>
          <h2>{chapters.work}</h2>
          {projects.map((p) => (
            <article key={p.id}>
              <h3>{p.name}</h3>
              <p>{p.desc}</p>
              <p>{`${p.kind}, ${p.year}. ${p.stack.join(", ")}`}</p>
              {p.link ? (
                <p>
                  <a href={p.link}>{p.link.replace("https://", "")}</a>
                </p>
              ) : p.status ? (
                <p>{p.status}</p>
              ) : null}
            </article>
          ))}
        </section>
        <section>
          <h2>{chapters.contact}</h2>
          <p>
            <a href={`mailto:${profile.contact.email}`}>{profile.contact.email}</a>
          </p>
          <p>
            <a href={profile.contact.github}>GitHub</a>
          </p>
        </section>
      </main>
      <div className="wait" role="status">
        <span>Loading</span>
      </div>
      <Show />
      <div className="spacer" aria-hidden="true" style={{ height: `${(TOTAL + 1) * 100}lvh` }} />
      <noscript>
        <style>{`.spacer,.stage,.skip,.wait{display:none}.plain{position:static;height:auto;overflow:visible;padding:8vh var(--m)}.plain h1,.plain section{display:block}.plain section{margin-top:12vh}.plain p{max-width:34em;margin-top:.6em}.plain :is(.role,.state){position:static;width:auto}`}</style>
      </noscript>
    </>
  );
}
