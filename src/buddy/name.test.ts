import { sort } from "@taal/rules";
import { describe, expect, it } from "vitest";
import { NAME_LETTERS, NAME_MOST, NAME_WORDS, plainName } from "./name";

/** First names and full ones, in every script Taal has, with the longest we could think of. */
const NAMES = ["Meena", "D'Souza", "José María", "J.R. Ravi", "Anne-Marie", "Nguyễn", "मीनाक्षी", "मृत्युंजय शर्मा", "ज़ुबैदा", "মীনাক্ষী", "জ্যোৎস্না রায়", "வெங்கடசுப்பிரமணியன்", "மீனாட்சிசுந்தரம்", "వెంకటసుబ్రహ్మణ్యం", "శ్రీనివాసులు రెడ్డి", "ज्ञानेश्वरी", "જ્યોત્સના", "ಲಕ್ಷ್ಮೀನಾರಾಯಣ", "മീനാക്ഷിക്കുട്ടിയമ്മ", "ଜ୍ୟୋତ୍ସ୍ନା", "ਮੀਨਾ", "فاطمہ"];
describe("a name", () => {
  it.each(NAMES)("%s stays as it is, and is no danger sign", (name) => { expect(plainName(name)).toBe(name.normalize("NFC")); expect(sort(name).is).not.toBe("danger"); });
  it("is no letter to anybody: two words, twenty letters", () => {
    expect(plainName("You look fat eat less today")).toBe("You look"); expect(plainName("Youlookfateatlesstodayplease")).toBe("Youlookfateatlesstod"); expect(plainName("a b c d e f")).toBe("a b"); expect(plainName("Come\nat\u2003six")).toBe("Come at");
    for (const n of [...NAMES, "x y z ".repeat(40), "क्षि".repeat(60), "e\u0301".repeat(90), `a${"\u0301".repeat(200)}`, "ക്ഷ്മീ".repeat(40)]) { const p = plainName(n); expect(p.split(" ").length).toBeLessThanOrEqual(NAME_WORDS); expect(p.match(/\p{L}/gu)!.length).toBeLessThanOrEqual(NAME_LETTERS); expect(p.length).toBeLessThanOrEqual(NAME_MOST); expect(plainName(p)).toBe(p); }
  });
  it("a letter is never cut off from its marks", () => { const long = plainName("കുട്ടിയമ്മ".repeat(5)); expect(long.match(/\p{L}/gu)).toHaveLength(NAME_LETTERS); expect("കുട്ടിയമ്മ".repeat(5).startsWith(long)).toBe(true); expect("കുട്ടിയമ്മ".repeat(5)[long.length]).toMatch(/\p{L}/u); });
  it("keeps letters, marks, a hyphen, an apostrophe and a dot, and nothing else", () => { expect(plainName("  <b>Meena</b> 9876543210 😀❤️ ")).toBe("bMeenab"); expect(plainName("D’Souza")).toBe("D'Souza"); expect(plainName("Mee\u200bna")).toBe("Meena"); for (const n of ["", "...", "- '", "12", "😀"]) expect(plainName(n)).toBe(""); });
});
