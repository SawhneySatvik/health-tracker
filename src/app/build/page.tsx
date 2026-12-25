import type { Metadata } from "next";
import Link from "next/link";
import { NOT_YET, PATH, ROUTER, TREE, WORKS } from "@/components/build-copy";
import { ProductTable } from "@/components/product-table";

export const metadata: Metadata = { title: "How Taal is built", description: "The path of one sentence through Taal, the Sarvam router, the folders, and what doesn’t work yet." };

export default function Build() {
  return (
    <main className="article">
      <Link href="/"><span lang="hi">ताल</span></Link>
      <h1>How one sentence becomes a coach’s answer</h1>
      <p className="lead">Day one, 25 December 2026. Taal is a health app built by one person for the Sarvam Year-End Hackathon. This page is the architecture as it stands tonight. <a href="https://github.com/SawhneySatvik/health-tracker">Code on GitHub</a></p>

      <section>
        <h2>The path of a sentence</h2>
        <ol className="path">
          {PATH.map((p) => <li key={p.step}><strong>{p.step}</strong><em>{p.who}</em><span>{p.what}</span></li>)}
        </ol>
      </section>

      <section>
        <h2>One door to Sarvam</h2>
        <p>Every call goes through a single package, <code>packages/sarvam-router</code>. The key stays on the server, and the rest of the app never sees a model name.</p>
        <dl className="parts">
          {ROUTER.map((r) => <div key={r.name}><dt>{r.name}</dt><dd>{r.what}</dd></div>)}
        </dl>
      </section>

      <section>
        <h2>The products behind it</h2>
        <ProductTable />
      </section>

      <section>
        <h2>The folders</h2>
        <ul className="tree">
          {TREE.map((t) => <li key={t.path}><b>{t.path}</b><span>{t.what}</span></li>)}
        </ul>
      </section>

      <section>
        <h2>Where it stands tonight</h2>
        <div className="today">
          <div><h3>Works</h3><ul>{WORKS.map((w) => <li key={w}>{w}</li>)}</ul></div>
          <div><h3>Doesn’t yet</h3><ul>{NOT_YET.map((w) => <li key={w}>{w}</li>)}</ul></div>
        </div>
      </section>
    </main>
  );
}
