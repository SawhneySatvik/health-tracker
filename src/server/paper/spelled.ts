import "server-only";

/** Names in Hindi letters, each with the same name as our table writes it. Exact spellings only: a name that is merely close stays unknown. */
const SPELLED: Record<string, string> = {
  insulin: "इंसुलिन,इन्सुलिन", lantus: "लैंटस,लेंटस", mixtard: "मिक्सटार्ड",
  glycomet: "ग्लाइकोमेट,ग्लायकोमेट", gp: "जीपी,जी.पी", glimepiride: "ग्लिमेपिराइड,ग्लाइमेपिराइड", gliclazide: "ग्लिक्लाजाइड", amaryl: "एमारिल,अमारिल", metformin: "मेटफॉर्मिन,मेटफार्मिन,मेटफोर्मिन,मेटफ़ॉर्मिन",
  metoprolol: "मेटोप्रोलोल", atenolol: "एटेनोलोल,अटेनोलोल", concor: "कॉनकोर,कॉन्कोर",
  telma: "टेल्मा,टेलमा", telmisartan: "टेल्मिसार्टन,टेलमिसार्टन", amlodipine: "एमलोडिपिन,एम्लोडिपिन,अम्लोडिपिन,एम्लोडिपाइन", losartan: "लोसार्टन,लोसारटन", losar: "लोसार", amlong: "एमलॉन्ग,एमलोंग", ramipril: "रेमिप्रिल,रामिप्रिल",
  thyronorm: "थायरोनॉर्म,थाइरोनॉर्म,थायरोनोर्म", eltroxin: "एल्ट्रॉक्सिन,एल्ट्रोक्सिन", thyroxine: "थायरॉक्सिन,थायरोक्सिन",
  iron: "आयरन", livogen: "लिवोजेन,लिवोजन", orofer: "ओरोफर", autrin: "ऑट्रिन", atorvastatin: "एटोरवास्टेटिन,अटोरवास्टेटिन,एटोरवास्टैटिन", atorva: "एटोरवा,अटोरवा", warfarin: "वारफारिन,वार्फरिन",
};
const flat = (s: string) => s.normalize("NFD").replace(/\u093c/g, "").replace(/[.\s]/g, "").normalize("NFC");
const LATIN = new Map(Object.entries(SPELLED).flatMap(([latin, all]) => all.split(",").map((w) => [flat(w), latin] as const)));
/** "ग्लाइकोमेट जीपी" gives "glycomet gp". Nothing when no word is on the list. */
export const inLatin = (name: string): string => name.split(/[\s-]+/).map((w) => LATIN.get(flat(w)) ?? "").filter(Boolean).join(" ");
