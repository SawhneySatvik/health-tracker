import type { ComponentType } from "react";
import type { PlaceId } from "@/field";
import { SWITCHES } from "@/switches";
import type { WordKey } from "../shell/words";

/** One of the app's words by its name, or a line that looks itself up in the language of the page. */
export type Line = WordKey | ((language: string) => string);
export interface Scene { id: string; place: PlaceId; title: Line; text: Line; Demo?: ComponentType<{ on: boolean }> }
/** The first thing the page says. That it sees anyone move is only said where the camera is on. */
export const HELLO: Pick<Scene, "title" | "text"> = { title: "first.squat.title", text: SWITCHES.camera && SWITCHES.watch ? "first.squat.sees" : "first.squat.text" };
