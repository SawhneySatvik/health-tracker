import { foodWords } from "@/server/food";

export const dynamic = "force-static";
export const dynamicParams = false;
export const generateStaticParams = () => [{ language: "en" }, { language: "hi" }];

/** What dishes and small food changes are called, for the plan and Today with no signal. */
export async function GET(_: Request, { params }: { params: Promise<{ language: string }> }) {
  return Response.json(foodWords((await params).language), { headers: { "cache-control": "public, max-age=300, stale-while-revalidate=604800" } });
}
