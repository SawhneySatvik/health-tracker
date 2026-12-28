import { plainText } from "@/server/plain";

// The four plain pages as one plain text, for whoever reads without a browser. It is made when the app is built, from the same words as the pages.
export const dynamic = "force-static";
export const GET = () => new Response(plainText(), { headers: { "content-type": "text/plain; charset=utf-8" } });
