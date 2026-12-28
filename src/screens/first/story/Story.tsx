"use client";
import dynamic from "next/dynamic";

/**
 * The story in a piece of its own: its code, its styles and its letters are fetched only where it is shown. Only a client file can split another one off, which is why this isn't in `page.tsx`.
 * The switch is asked here once more, written out in full: then the builder sees that a switched-off build never comes here, and leaves everything out, the styles too.
 */
export const Story = process.env.NEXT_PUBLIC_TAAL_STORY === "on" ? dynamic(() => import("./StoryPage").then((m) => m.StoryPage)) : () => null;
