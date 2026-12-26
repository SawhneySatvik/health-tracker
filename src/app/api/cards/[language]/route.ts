import { TAUGHT, type Taught } from "@/screens/shell/languages";
import { cards } from "@/server/cards";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => TAUGHT.map((language) => ({ language }));

/** Every movement in one language, for the library, the plan and workouts with no signal. */
export async function GET(_: Request, { params }: { params: Promise<{ language: string }> }) {
  const { language } = await params;
  return Response.json(cards(language as Taught), { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=604800" } });
}
