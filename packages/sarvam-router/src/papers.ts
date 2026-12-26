/** What the stand-in finds on a page when it isn't told. */
const PAPER = `Dr. A. Sample
Sample Clinic

Rx

| Medicine | Dose | When | Days |
|---|---|---|---|
| Tab. Telma 40 mg | 1-0-0 | After breakfast | 30 |
| Cap. Zentorva 20 | 0-0-1 | At bedtime | 30 |

SAMPLE. Made up by the stand-in.`;

/**
 * Document AI for the stand-in. A page waits, is read, and is done, one step each time somebody asks. A `wrong` one can't be read.
 * The answers have the shape Sarvam sent on 27 December 2026, down to the link to the photo that comes with them.
 */
export function readPage(path: string, act: { text?: string; wrong?: boolean }, asked: Map<string, number>): { status: number; body: object } {
  if (path === "/doc-ai/v1/job/parse") { const job = `sample-${asked.size + 1}`; asked.set(job, 0); return { status: 201, body: { job_id: job, status: "pending", run_id: "sample" } }; }
  const [, job, what] = /^\/doc-ai\/v1\/job\/([^/]+)\/(status|results)$/.exec(path) ?? [], usage = { pages_total: 1, pages_processed: 1, pages_succeeded: act.wrong ? 0 : 1, pages_failed: act.wrong ? 1 : 0 };
  if (!job) return { status: 404, body: { error: { code: "not_found_error" } } };
  const times = asked.get(job) ?? 0;
  if (what === "status") { asked.set(job, times + 1); return { status: 200, body: { job_id: job, status: act.wrong ? "failed" : ["pending", "running"][times] ?? "completed", pipeline: "digitise", usage } }; }
  const block = { block_id: "p1-b1", text: act.text ?? PAPER, layout_tag: "paragraph", reading_order: 1, coordinates: { x1: 0, y1: 0, x2: 1400, y2: 1820 }, bbox_norm: [0, 0, 1, 1] };
  const page = { filename: "page.jpg", page_count: 1, status: "completed", language: "indic", partial: false, warnings: [], source_file: { url: "https://stand-in.invalid/the-photo" }, pages: [{ page_num: 1, status: "completed", image_width: 1400, image_height: 1820, rotation_cw: 0, blocks: [block] }] };
  return { status: 200, body: { job_id: job, type: "digitise", status: act.wrong ? "failed" : "completed", usage, documents: act.wrong ? [] : [page] } };
}
