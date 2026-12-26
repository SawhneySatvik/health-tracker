import { still } from "@/field/places";
import { FirstPage } from "@/screens/first/FirstPage";

/** The first picture is asked for with the page itself, so it is there by the time the drawing starts. */
export default function Page() {
  return (
    <>
      <link rel="preload" as="image" type="image/avif" href={still("lake", "night")} media="(prefers-color-scheme: dark)" fetchPriority="high" />
      <link rel="preload" as="image" type="image/avif" href={still("lake", "day")} media="(prefers-color-scheme: light)" fetchPriority="high" />
      <FirstPage />
    </>
  );
}
