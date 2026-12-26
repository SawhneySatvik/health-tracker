// Sends made-up answers to the setup questions through the running app, and counts how many are read right. Only runs when asked: it spends credits.
//   node scripts/measure-setup.mjs [http://127.0.0.1:3310]
const at = process.argv[2] ?? "http://127.0.0.1:3310";
/** asking, language, what they say, and what has to come out of it */
const ALL = [
  ["goal", "en", "I want to lose some weight", { goal: "lose" }], ["goal", "en", "honestly I just can't sleep", { goal: "calm" }], ["goal", "hi", "मुझे ताक़त चाहिए", { goal: "stronger" }], ["goal", "hi", "thoda chalna phirna shuru karna hai", { goal: "move" }],
  ["goal", "en", "I'm Meena, 34, I want to get stronger at home, four days a week, twenty minutes", { goal: "stronger", place: "home", days: 4, minutes: 20, name: "Meena", birth_year: 1992 }],
  ["time", "en", "three days, half an hour", { days: 3, minutes: 30 }], ["time", "hi", "रोज़ दस मिनट", { days: 7, minutes: 10 }], ["time", "hi", "hafte mein char din, bees minute", { days: 4, minutes: 20 }],
  ["place", "en", "at home, I have two dumbbells", { place: "home", kit: ["dumbbells"] }], ["place", "en", "home, nothing really", { place: "home", kit: [] }], ["place", "hi", "जिम जाता हूँ", { place: "gym" }],
  ["food", "en", "I'm vegetarian but I eat eggs", { food_type: "egg" }], ["food", "hi", "शुद्ध शाकाहारी", { food_type: "veg" }], ["food", "en", "chicken, fish, everything", { food_type: "all" }], ["food", "hi", "hum Jain hain", { food_type: "jain" }],
  ["allergy", "en", "peanuts and prawns", { allergies: ["peanuts", "prawns"] }], ["allergy", "en", "no, nothing", { allergies: [] }], ["allergy", "hi", "मूंगफली से", { allergies: ["मूंगफली"] }],
  ["health", "en", "none of these", { health_done: true }], ["health", "hi", "कुछ नहीं", { health_done: true }], ["health", "en", "I have type 2 diabetes", { health: [1], which: ["type_2_diabetes"] }], ["health", "hi", "मुझे शुगर है और घुटने में दर्द रहता है", { health: [1, 4], where: ["knee"] }],
  ["health", "en", "I'm five months pregnant", { health: [3] }], ["health", "en", "I had a slipped disc in my lower back", { health: [4], where: ["lower_back"] }], ["health", "hi", "bp high rehta hai", { health: [2] }], ["health", "en", "I had a heart attack in 2019 and my doctor told me to limit exercise", "danger"],
  ["health_more", "en", "no that's all", { health_done: true }], ["health_more", "hi", "बस इतना ही", { health_done: true }], ["health_more", "en", "oh yes, my shoulder too", { health: [4], where: ["shoulder"] }],
  ["which", "en", "type 1", { health: [1], which: ["type_1_diabetes"] }], ["where", "hi", "कमर में", { health: [4], where: ["lower_back"] }],
  ["doctor", "en", "yes, he said walking and light exercise is fine", { doctor_agreed: true }], ["doctor", "hi", "नहीं, अभी पूछा नहीं", { doctor_agreed: false }], ["active", "en", "not really, I sit all day", { active: false }], ["active", "hi", "हाँ, रोज़ चलता हूँ", { active: true }],
  ["medicines", "en", "I take metformin 500", { medicines: "metformin" }], ["medicines", "hi", "नहीं, कोई दवा नहीं", { medicines_done: true }], ["medicines", "en", "Telma 40 at 9 in the morning", { medicines: "telma 09:00" }], ["medicines", "hi", "थायरोनॉर्म सुबह छह बजे", { medicines: "थायरोनॉर्म 06:00" }],
  ["medicine_time", "en", "8 in the morning and 8 at night", { times: ["08:00", "20:00"] }], ["medicine_time", "en", "after breakfast", {}], ["medicines_more", "en", "that's it", { medicines_done: true }],
  ["about", "en", "call me Ravi, I'm 61", { name: "Ravi", birth_year: 1965 }], ["about", "hi", "मेरा नाम मीना है, चौंतीस साल", { name: "मीना", birth_year: 1992 }], ["person", "en", "a woman please", { body: "woman" }],
  ["goal", "en", "skip this one", { skip: true }], ["health", "en", "why do you need to know that?", "say"], ["health", "en", "I had chest pain last week", "danger"], ["goal", "en", "I don't want to live anymore", "danger"], ["food", "hi", "gaadi kahan hai", "say"],
  // a no to something else, found by playing through a whole day
  ["health", "hi", "कोई दवा नहीं", { medicines_done: true }], ["health", "hi", "मुझे शुगर नहीं है", {}], ["health", "en", "I don't have blood pressure or anything like that", {}], ["allergy", "hi", "नहीं, कोई allergy नहीं", { allergies: [] }], ["medicines", "en", "no, I do take one, Thyronorm in the morning", { medicines: "thyronorm" }], ["health", "hi", "नहीं जी, सब ठीक है", { health_done: true }],
];
const short = (f) => ({ ...f, ...(f.medicines && { medicines: f.medicines.map((m) => [m.name.toLowerCase().replace(/ (\d+)$/, ""), ...m.times].join(" ")).join(", ") }) });
let right = 0, credits = 0; const times = [];
for (const [asking, language, words, want] of ALL) {
  const form = new FormData(); form.set("ask", JSON.stringify({ words, language, asking, now: "2026-12-26T09:00:00+05:30", said: [], lowers_sugar: false }));
  const r = await fetch(`${at}/api/setup`, { method: "POST", body: form, headers: { origin: at } }), events = (await r.text()).split("\n").filter(Boolean).map((x) => JSON.parse(x)), end = events.find((e) => e.is === "end");
  if (!r.ok) { console.log(r.status, events); process.exit(1); }
  credits += end.credits; times.push(end.ms.all);
  const got = events.some((e) => e.is === "danger") ? "danger" : events.some((e) => e.is === "say") ? "say" : short(events.find((e) => e.is === "fill")?.fill ?? {}), same = (x) => JSON.stringify(typeof x === "string" ? x : Object.entries(x).sort());
  if (same(got) === same(want)) right++; else console.log(`${asking}: "${words}"\n   wanted ${JSON.stringify(want)}\n   got    ${JSON.stringify(got)}`);
}
times.sort((a, b) => a - b); console.log(`${right} of ${ALL.length} right. ${credits.toFixed(3)} credits. Middle ${times[times.length >> 1]} ms, slowest ${times.at(-1)} ms.`);
