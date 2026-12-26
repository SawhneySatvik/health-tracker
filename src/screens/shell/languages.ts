/** Every language we will speak, by its own name. `ready` ones have their words in content/words. */
export const LANGUAGES = [
  { id: "en", name: "English", ready: true }, { id: "hi", name: "हिन्दी", ready: true }, { id: "bn", name: "বাংলা", ready: false },
  { id: "ta", name: "தமிழ்", ready: false }, { id: "te", name: "తెలుగు", ready: false }, { id: "mr", name: "मराठी", ready: false },
  { id: "gu", name: "ગુજરાતી", ready: false }, { id: "kn", name: "ಕನ್ನಡ", ready: false }, { id: "ml", name: "മലയാളം", ready: false },
  { id: "pa", name: "ਪੰਜਾਬੀ", ready: false }, { id: "od", name: "ଓଡ଼ିଆ", ready: false },
] as const;
export type LanguageId = (typeof LANGUAGES)[number]["id"];

/** What a browser calls each one. We write Odia as "od", the web writes "or". */
export const webName = (id: LanguageId) => (id === "od" ? "or" : id);
