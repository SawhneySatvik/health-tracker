import type { PlanItem } from "@taal/store";
import { overToday, personOf, type Held } from "@/device/person";
import { SWITCHES } from "@/switches";
import { comingBack } from "../move/easy";

/** Somebody is back after some days, and three easy minutes suit them today. The same as on the first page: never on a day that was stopped, and never while a doctor should be asked first. */
export const easyFirst = (held: Held, plan: readonly PlanItem[]): boolean => SWITCHES.flows && SWITCHES.welcome && comingBack(held, plan) && !overToday(held.profile, held.now) && personOf(held).facts.gate !== "doctor";
export const EASY = "/move/now?easy&begin";
