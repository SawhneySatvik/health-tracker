// Draws the six sample papers that tests/papers.mjs reads: made-up people, a made-up clinic, and SAMPLE on every one. Uses fonts that are on a Mac.
//   node tests/papers.make.mjs
import { mkdirSync, statSync } from "node:fs";
import { openBrowser } from "./pictures.browser.mjs";

const out = new URL("./papers/", import.meta.url).pathname; mkdirSync(out, { recursive: true });
const band = (text = "SAMPLE. Made up for a test. Not a real person, doctor or paper.") => `<p class="band">${text}</p>`;
const page = (body, css = "") => `<!doctype html><meta charset="utf-8"><style>
  * { margin: 0; box-sizing: border-box; } body { width: 1000px; height: 1300px; padding: 0 70px; background: #fdfcf8; color: #1b1b1b; font: 26px/1.5 Georgia, "Kohinoor Devanagari", serif; position: relative; overflow: hidden; }
  .band { margin: 0 -70px; padding: 14px 70px; background: #dfe3e6; font: 600 22px/1.3 Helvetica, "Kohinoor Devanagari", sans-serif; } .band + * { margin-top: 34px; } .band:last-child { position: absolute; left: 70px; right: 70px; bottom: 0; }
  h1 { font-size: 40px; } h2 { font-size: 30px; margin: 34px 0 10px; } hr { border: 0; border-top: 2px solid #555; margin: 20px 0; } table { width: 100%; border-collapse: collapse; } td, th { text-align: left; padding: 12px 10px; border: 1px solid #888; vertical-align: top; } .far { display: flex; justify-content: space-between; } li { margin: 12px 0; } ${css}</style><body>${body}</body>`;

const typed = (css) => page(`${band()}
  <h1>Dr. A. Sample</h1><p>Sample Clinic, 12 Example Road, Pune</p><hr>
  <p class="far"><span>Patient: Asha Namoona, 46 F</span><span>Date: 20/12/2026</span></p><p>BP 148/92 mmHg &nbsp; Weight 71 kg &nbsp; HbA1c 7.9 %</p>
  <h2>Rx</h2>
  <table><tr><th></th><th>Medicine</th><th>Dose</th><th>When</th><th>Days</th></tr>
  <tr><td>1</td><td>Tab. Telma 40 mg</td><td>1-0-0</td><td>After breakfast</td><td>30</td></tr>
  <tr><td>2</td><td>Tab. Glycomet GP2</td><td>1-0-1</td><td>Before food</td><td>30</td></tr>
  <tr><td>3</td><td>Cap. Zentorva 20</td><td>0-0-1</td><td>At bedtime</td><td>30</td></tr></table>
  <h2>Stop</h2><p>Stop Tab. Amlong 5 mg from today.</p>
  <h2>Advice</h2><p>Walk for 30 minutes a day. Less salt. Come back after 4 weeks.</p>${band()}`, css);

const PAPERS = {
  typed: { html: typed("") },
  handwritten: { html: page(`${band()}
    <h1>Dr. B. Sample</h1><p>Sample Clinic, Nagpur</p><hr>
    <div class="hand"><p class="far"><span>Ravi Namoona, 52 M</span><span>18 / 12 / 26</span></p><p>c/o tired, cold hands</p><p class="rx">Rx</p>
    <p>Tab Thyronorm 50 mcg &nbsp; 1-0-0 &nbsp; empty stomach</p><p>Tab Livogen &nbsp; 0-1-0 &nbsp; after lunch</p><p>Tab Me<i></i> 500 &nbsp; 1-0-1</p><p>Cap Corvadil 10 &nbsp; HS</p><p>TSH after 6 weeks</p></div>${band()}`,
    `.hand { font: 40px/1.75 "Bradley Hand", Noteworthy; color: #1d2f6f; transform: rotate(-1.2deg); } .hand p:nth-child(5) { transform: rotate(.7deg); } .rx { font-size: 54px; } .hand i { display: inline-block; width: 120px; height: 46px; margin: 0 4px -14px; background: #1d2f6f; border-radius: 40% 60% 45% 55%; } body { background: linear-gradient(115deg, #f7f3e6, #e6dfcc); }`) },
  hindi: { html: page(`${band("SAMPLE नमूना। जाँच के लिए बनाया गया। यह किसी असली व्यक्ति का काग़ज़ नहीं है।")}
    <h1>डॉ. सी. नमूना</h1><p>नमूना क्लिनिक, भोपाल</p><hr>
    <p class="far"><span>मरीज़: सीता नमूना, 58 वर्ष</span><span>दिनांक: 19/12/2026</span></p><p>बी.पी. 152/94</p>
    <h2>दवाएँ</h2><ol><li>टैब. टेल्मा 40 मि.ग्रा. – सुबह 1 गोली, नाश्ते के बाद</li><li>टैब. मेटफॉर्मिन 500 मि.ग्रा. – सुबह-शाम 1 गोली, खाने के साथ</li><li>सिरप कफ़ोरिन 10 मि.ली. – रात को सोते समय</li></ol>
    <h2>सलाह</h2><p>नमक कम खाएँ। रोज़ 30 मिनट टहलें। 1 महीने बाद फिर दिखाएँ।</p>${band("SAMPLE नमूना")}`, `body { font-family: "Kohinoor Devanagari", Georgia; }`) },
  diet: { html: page(`${band()}
    <h1>Diet chart</h1><p>D. Sample, Dietitian, Sample Clinic</p><p>For: Meena Namoona</p><hr>
    <table><tr><th>Time</th><th>Meal</th><th>What to eat</th></tr>
    <tr><td>7:00 am</td><td>On waking</td><td>1 glass warm water</td></tr><tr><td>8:30 am</td><td>Breakfast</td><td>2 idli, sambar, 1 cup tea without sugar</td></tr><tr><td>11:00 am</td><td>Mid-morning</td><td>1 fruit</td></tr>
    <tr><td>1:15 pm</td><td>Lunch</td><td>2 roti, 1 katori dal, sabzi, curd, salad</td></tr><tr><td>5:00 pm</td><td>Evening</td><td>Roasted chana, 1 cup tea</td></tr><tr><td>8:00 pm</td><td>Dinner</td><td>2 roti, 1 katori dal, sabzi</td></tr></table>
    <h2>Avoid</h2><p>Sweets, fried snacks, soft drinks. No food after 9 pm.</p>${band()}`) },
  // The mark is large here, so that it can still be read through the blur.
  blurred: { html: typed("body { filter: blur(6px); } .band { font-size: 0; padding: 6px 70px; } .band::after { content: 'SAMPLE, made up'; font-size: 64px; }") },
  ticket: { html: page(`${band()}
    <h1>Sample Travels</h1><p>Bus ticket</p><hr>
    <table><tr><td>From</td><td>Pune, Swargate</td></tr><tr><td>To</td><td>Nashik, CBS</td></tr><tr><td>Leaves</td><td>27 Dec 2026, 6:45 am</td></tr><tr><td>Seat</td><td>14 (window)</td></tr><tr><td>Fare</td><td>Rs 420</td></tr><tr><td>Ticket no.</td><td>SMP-0042</td></tr></table>
    <h2>Please note</h2><p>Reach the stand 15 minutes before the bus leaves. Carry a photo ID. One bag up to 15 kg.</p>${band()}`) },
};
const browser = await openBrowser(), context = await browser.newContext({ viewport: { width: 1000, height: 1300 }, deviceScaleFactor: 1.4 }), tab = await context.newPage();
for (const [name, { html }] of Object.entries(PAPERS)) {
  await tab.setContent(html); await tab.evaluate(() => document.fonts.ready);
  const path = `${out}${name}.jpg`; await tab.screenshot({ path, type: "jpeg", quality: 58 }); console.log(`${name}.jpg  ${(statSync(path).size / 1024).toFixed(0)} KB`);
}
await browser.close();
