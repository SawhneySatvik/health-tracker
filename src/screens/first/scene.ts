import type { ComponentType } from "react";
import type { PlaceId } from "@/field";
import type { WordKey } from "../shell/words";

/** One of the app's words by its name, or a line that looks itself up in the language of the page. */
export type Line = WordKey | ((language: string) => string);
export interface Scene { id: string; place: PlaceId; title: Line; text: Line; Demo?: ComponentType<{ on: boolean }> }
