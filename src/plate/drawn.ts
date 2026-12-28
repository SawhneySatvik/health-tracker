// Which drawing shows a dish. The 30 dishes the planner uses most, and a few more, have one of their own. The others share one with their kind: a dal is a dal, whichever lentil is in it.
// The drawings are made by tools/food/draw.mjs, and the names here are the names of its pictures.

/** How a drawing lies on the plate. `stack`: one on another. `each`: side by side, as many as there are. `one`: a single one, however many are meant. */
type Lies = "stack" | "each" | "one";
export interface Drawing {
  pic: string;
  lies: Lies;
  /** How far the food itself reaches in its picture, from the middle, where the picture ends at 1. */
  reach: number;
  /** How wide it is on the plate, as a part of the plate's flat middle. */
  wide: number;
}
const BOWL = { reach: 0.72, lies: "one" } as const, bowl = (pic: string, wide = 0.285): Drawing => ({ pic, ...BOWL, wide }), little = (pic: string): Drawing => bowl(pic, 0.235);
const glass = (pic: string): Drawing => ({ pic, reach: 0.6, lies: "one", wide: 0.215 }), round = (pic: string): Drawing => ({ pic, reach: 0.87, lies: "stack", wide: 0.44 }), heap = (pic: string, wide = 0.40): Drawing => ({ pic, reach: 0.76, lies: "one", wide });

/** By the name of the picture. */
export const DRAWINGS = {
  rice: heap("rice"), peanuts: little("peanuts"), roti: round("roti"), curd: bowl("curd", 0.265), tofu: bowl("tofu"), paneer: bowl("paneer"), sambar: bowl("sambar"), banana: { pic: "banana", lies: "each", reach: 0.74, wide: 0.30 }, milk: glass("milk"), sprouts: bowl("sprouts"),
  buttermilk: glass("buttermilk"), raita: bowl("raita", 0.265), tori: bowl("tori"), cucumber: { pic: "cucumber", lies: "one", reach: 0.8, wide: 0.29 }, baingan_bharta: bowl("baingan_bharta"), aloo_gobi: bowl("aloo_gobi"), pomegranate: bowl("pomegranate"), pineapple: bowl("pineapple"), idli: { pic: "idli", lies: "each", reach: 0.78, wide: 0.23 }, walnuts: little("walnuts"),
  aloo_methi: bowl("aloo_methi"), almonds: little("almonds"), pumpkin_sabzi: bowl("pumpkin_sabzi"), dosa: { pic: "dosa", lies: "stack", reach: 0.88, wide: 0.52 }, bhindi: bowl("bhindi"), carrot_poriyal: bowl("carrot_poriyal"), coconut_rice: heap("coconut_rice", 0.47), roasted_chana: little("roasted_chana"), khakhra: round("khakhra"), papaya: bowl("papaya"),
  kala_chana: bowl("kala_chana"), jowar_roti: round("jowar_roti"), lauki: bowl("lauki"), cabbage_sabzi: bowl("cabbage_sabzi"), karela: bowl("karela"), bhurji: bowl("bhurji"), guava: { pic: "guava", lies: "each", reach: 0.72, wide: 0.25 }, chikoo: { pic: "chikoo", lies: "each", reach: 0.7, wide: 0.22 }, orange: { pic: "orange", lies: "each", reach: 0.71, wide: 0.24 },
  // one for each other kind of food
  flatbread: round("flatbread"), paratha: round("paratha"), pancake: round("pancake"), steamed: { pic: "steamed", lies: "one", reach: 0.86, wide: 0.36 }, dal: bowl("dal"), beans: bowl("beans"), curry: bowl("curry"), greens: bowl("greens"), greens_and_cubes: bowl("greens_and_cubes"), sabzi: bowl("sabzi"), pilaf: heap("pilaf", 0.47), porridge: bowl("porridge", 0.38),
  boiled_egg: { pic: "boiled_egg", lies: "each", reach: 0.8, wide: 0.27 }, omelette: { pic: "omelette", lies: "one", reach: 0.88, wide: 0.42 }, grill: { pic: "grill", lies: "one", reach: 0.86, wide: 0.38 }, fruit: { pic: "fruit", lies: "each", reach: 0.7, wide: 0.25 }, grapes: bowl("grapes"), puffs: little("puffs"), balls: { pic: "balls", lies: "one", reach: 0.8, wide: 0.36 },
  loaf: { pic: "loaf", lies: "one", reach: 0.86, wide: 0.38 }, drink: glass("drink"), chutney: little("chutney"), relish: little("relish"), dates: little("dates"),
} satisfies Record<string, Drawing>;
export type Pic = keyof typeof DRAWINGS;

/** The dishes that share a drawing with others of their kind. */
const KIND: Partial<Record<Pic, string>> = {
  rice: "brown_rice", flatbread: "bajra_roti makki_roti missi_roti tandoori_roti thalipeeth", roti: "ghee_roti", paratha: "aloo_paratha gobi_paratha paneer_paratha thepla", pancake: "uttapam onion_dosa ragi_dosa pesarattu adai besan_chilla appam", dosa: "masala_dosa", idli: "rava_idli idiyappam puttu",
  steamed: "dhokla", dal: "dal moong_dal masoor_dal chana_dal pithla kadhi dalma", beans: "dal_makhani rajma chole lobia", curry: "soya_curry matar_paneer mushroom_curry egg_curry chicken_curry mutton_curry fish_curry prawn_curry shorshe_ilish keema", greens: "saag", greens_and_cubes: "palak_paneer",
  bhurji: "paneer_bhurji", sabzi: "beans_poriyal avial", pilaf: "jeera_rice lemon_rice tamarind_rice tomato_rice veg_pulao veg_biryani egg_biryani chicken_biryani bisi_bele_bath poha upma pongal khichdi", porridge: "oats dalia chura_dahi curd_rice", omelette: "bread_omelette egg_bhurji",
  grill: "tandoori_chicken grilled_chicken fish_fry", fruit: "apple", puffs: "makhana", balls: "litti", loaf: "brown_bread bread pav", drink: "sattu", chutney: "coconut_chutney", relish: "tomato_chutney",
};
const OF = new Map<string, Pic>([...(Object.keys(DRAWINGS) as Pic[]).map((p) => [p, p] as const), ...Object.entries(KIND).flatMap(([pic, all]) => all!.split(" ").map((d) => [d, pic as Pic] as const))]);
/** A dish nobody drew is a bowl of something. It says its name either way. */
export const drawingOf = (dish: string): Drawing => DRAWINGS[OF.get(dish) ?? "sabzi"];
export const isDrawn = (dish: string) => OF.has(dish);
export const pictureOf = (pic: string, light: "day" | "night") => `/food/${pic}-${light}.avif`;
