import { cards } from "@/server/cards";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => [{ language: "en" }, { language: "hi" }];

/** Every movement in one language, for the library, the plan and workouts with no signal. */
export async function GET(_: Request, { params }: { params: Promise<{ language: string }> }) {
  const { language } = await params;
  return Response.json(cards(language as "en"), { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=604800" } });
}
