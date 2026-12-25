import Link from "next/link";
import { Hero } from "@/components/hero";

const COACHES = [
  { name: "Trainer", hi: "कसरत", now: "Answers in a few short sentences, and the muscles that exercise uses light up.", next: "Remembers your sets, works out how recovered each muscle is, and plans the next session." },
  { name: "Dietitian", hi: "खाना", now: "Answers questions about a meal you describe.", next: "Reads a photo of your plate and counts protein and energy, with every guess marked as a guess." },
  { name: "Mind", hi: "मन", now: "Listens, and stops coaching to show a helpline if you sound in danger.", next: "Follows mood and sleep over weeks, and takes a one-minute brain check against your own past." },
  { name: "Sport", hi: "खेल", now: "Answers questions about your sport.", next: "Plans around match days, so your legs are fresh when it counts." },
];

export default function Home() {
  return (
    <main>
      <Hero />
      <section className="coaches" aria-labelledby="coaches">
        <h2 id="coaches">Four coaches, one plan</h2>
        <p className="lead">They share one body, so they have to agree. When they don’t, fixed rules decide: pain stops work on that area, and a bad night means a lighter day. Those rules are the next thing to be built. On this site the coaches answer a few sample lines; live answers are built but haven’t run against Sarvam yet.</p>
        <table>
          <thead><tr><th scope="col">Coach</th><th scope="col">Built</th><th scope="col">Next</th></tr></thead>
          <tbody>
            {COACHES.map((c) => (
              <tr key={c.name}>
                <th scope="row">{c.name}<span lang="hi">{c.hi}</span></th>
                <td data-label="Built">{c.now}</td>
                <td data-label="Next">{c.next}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="to-build">
        <h2>Built in the open</h2>
        <p className="lead">Day one of the Sarvam Year-End Hackathon. The build page shows the path of one sentence through the system, every Sarvam product behind the router, and what doesn’t work yet.</p>
        <p><Link href="/build">See how it’s built</Link> <a href="https://github.com/SawhneySatvik/health-tracker">Code on GitHub</a></p>
      </section>
      <footer>
        <p>Taal notices things. It doesn’t diagnose, and it isn’t a doctor. If you are in danger, call <a href="tel:112">112</a>. To talk to someone, call Tele-MANAS on <a href="tel:14416">14416</a>.</p>
        <p>Body: BodyParts3D, © The Database Center for Life Science, licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC Attribution 4.0 International</a>. The abs and lats were added by us. It is one adult male body. <a href="/ATTRIBUTION.md">Full credits</a></p>
      </footer>
    </main>
  );
}
