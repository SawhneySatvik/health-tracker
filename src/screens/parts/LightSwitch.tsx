"use client";
import { chooseLight, useLight } from "../shell/light";
import { useWords } from "../shell/words";
import { IconButton } from "./Button";

/** Shows the light you would get. The picture re-forms as the same place at that time of day. */
export function LightSwitch() {
  const light = useLight(), { say } = useWords(), other = light === "day" ? "night" : "day";
  return <IconButton plain icon={other === "day" ? "sun" : "moon"} name={say(other === "day" ? "app.light.to_day" : "app.light.to_night")} onClick={() => chooseLight(other)} suppressHydrationWarning />;
}
