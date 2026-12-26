import type { ComponentType } from "react";
import type { PlaceId } from "@/field";
import type { WordKey } from "../shell/words";

export interface Scene { id: string; place: PlaceId; title: WordKey; text: WordKey; Demo?: ComponentType<{ on: boolean }> }
