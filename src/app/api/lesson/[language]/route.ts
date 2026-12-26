import { OPEN_MOVES } from "@/screens/shell/preview";
import { TAUGHT, type Taught } from "@/screens/shell/languages";
import { lessonIn } from "@/server/lesson";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => TAUGHT.map((language) => ({ language }));

/** The open movements, and what the coach may change them to, in one language. English and Hindi come with the page itself. */
export async function GET(_: Request, { params }: { params: Promise<{ language: string }> }) {
  const { language } = await params;
  return Response.json(lessonIn(OPEN_MOVES, language as Taught), { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=604800" } });
}
