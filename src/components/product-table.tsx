"use client";
import { useEffect, useState } from "react";
import { status, type Status } from "./api";

const STATE = { ready: "Ready", untested: "Built, not tried live", open: "Paused after failures", unavailable: "Not available" } as const;

export function ProductTable() {
  const [data, setData] = useState<Status | null>(null);
  const [problem, setProblem] = useState("");
  useEffect(() => { status().then(setData, (e: Error) => setProblem(e.message)); }, []);
  if (problem) return <p className="problem">{problem}</p>;
  if (!data) return <p className="busy">Asking the router…</p>;
  return (
    <>
      <p>
        <b className={data.mode === "live" ? "tag live" : "tag"}>{data.mode === "live" ? "Live" : "Sample"}</b>{" "}
        {data.mode === "live" ? "Calls go to Sarvam." : "This server gives saved sample answers and spends nothing."} Spent so far: {data.ledger.spent.toFixed(2)} of {data.ledger.cap} credits.
      </p>
      <div className="scroll">
        <table className="products">
          <thead><tr><th scope="col">Product</th><th scope="col">Jobs</th><th scope="col">Model</th><th scope="col">State</th><th scope="col" className="num">Last call</th><th scope="col" className="num">Credits</th></tr></thead>
          <tbody>
            {data.products.map((p) => (
              <tr key={p.name}>
                <th scope="row">{p.name}</th>
                <td>{p.tasks.map((t) => t.replaceAll("_", " ")).join(", ")}{p.note ? <><br /><small>{p.note}</small></> : null}</td>
                <td><code>{p.model}</code></td>
                <td className={`state ${p.state}`}>{STATE[p.state] ?? p.state}</td>
                <td className="num">{p.ms != null ? `${Math.round(p.ms)} ms` : "none"}</td>
                <td className="num">{p.credits != null ? p.credits.toFixed(2) : "0"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
