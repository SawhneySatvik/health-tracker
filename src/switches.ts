/**
 * Every new part has its own switch, and each one is off unless its setting says "on" when the app is built.
 * With all of them off the app is what it was before the night of 28 December. The names are in `.env.example`.
 * They are written out in full because that is how the builder finds them.
 */
const on = (setting: string | undefined) => setting === "on";

export const SWITCHES = {
  /** The camera watches a squat, on the device only. */
  camera: on(process.env.NEXT_PUBLIC_TAAL_CAMERA),
  /** The camera counts more than the squat: nineteen more movements, read from their cards. Needs "camera". */
  watch: on(process.env.NEXT_PUBLIC_TAAL_WATCH),
  /** One person you choose sees that you moved, and can nudge you. */
  buddy: on(process.env.NEXT_PUBLIC_TAAL_BUDDY),
  /** Notifications on the phone. */
  push: on(process.env.NEXT_PUBLIC_TAAL_PUSH),
  /** The buddy's nudge said aloud, and three easy minutes after some days away. */
  welcome: on(process.env.NEXT_PUBLIC_TAAL_WELCOME),
  /** Weight as an optional question, a plan made again, and "do this again". */
  replan: on(process.env.NEXT_PUBLIC_TAAL_REPLAN),
  /** One person of your own below 112. */
  amma: on(process.env.NEXT_PUBLIC_TAAL_AMMA),
  /** The new first page, and the example that opens with one tap. */
  front: on(process.env.NEXT_PUBLIC_TAAL_FRONT),
  /** You and your buddy, the same three minutes. */
  together: on(process.env.NEXT_PUBLIC_TAAL_TOGETHER),
  /** A picture of the week, made on the device. */
  card: on(process.env.NEXT_PUBLIC_TAAL_CARD),
  /** Last night's sleep from a watch, through Google. */
  sleep: on(process.env.NEXT_PUBLIC_TAAL_SLEEP),
  /** A reminder by telephone. Only ever against a stand-in for now. */
  ring: on(process.env.NEXT_PUBLIC_TAAL_RING),
  /** The body you can turn, come closer to and go through by hand, its signs, and its new look. */
  body: on(process.env.NEXT_PUBLIC_TAAL_BODY),
  /** The first page as one story in seven scenes, with the live body in it. Needs "front". */
  story: on(process.env.NEXT_PUBLIC_TAAL_STORY),
  /** Light and air in the places the body stands in: sun through the window, polished boards, rings on the water, mist and dust. */
  places: on(process.env.NEXT_PUBLIC_TAAL_PLACES),
  /** The same header on every page with a way back and help in one tap, old and new side by side, and what comes next after a workout. */
  flows: on(process.env.NEXT_PUBLIC_TAAL_FLOWS),
  /** The plate shows the real meal, dish by dish, and the week's meals make a shopping list. */
  meals: on(process.env.NEXT_PUBLIC_TAAL_MEALS),
  /** Someone you really trust may see a little more of today: your workout, meals, hours of sleep, and how many medicines are taken. Each after its own tick. Needs "buddy", and the database file "closer". */
  close: on(process.env.NEXT_PUBLIC_TAAL_CLOSE) && on(process.env.NEXT_PUBLIC_TAAL_BUDDY),
  /** "Try the demo" on the first page: a walk through the example in seven stops. Needs "front". */
  tour: on(process.env.NEXT_PUBLIC_TAAL_TOUR),
};
export type Switch = keyof typeof SWITCHES;
