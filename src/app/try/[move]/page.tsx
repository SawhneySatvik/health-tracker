import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { OPEN_MOVES } from "@/screens/shell/preview";
import { TryPage } from "@/screens/try/TryPage";
import { lesson } from "@/server/lesson";

/** The movements anyone can learn without setting up. Any other address isn't here. */
export const dynamicParams = false;
export const generateStaticParams = () => OPEN_MOVES.filter((move) => move !== "squat").map((move) => ({ move }));

export async function generateMetadata({ params }: { params: Promise<{ move: string }> }): Promise<Metadata> {
  const { move } = await params, card = lesson(move).en?.[move];
  return { title: card?.names.en };
}
export default async function Page({ params }: { params: Promise<{ move: string }> }) {
  const { move } = await params, cards = lesson(move);
  if (!cards.en?.[move]) notFound();
  return <TryPage key={move} cards={cards} move={move} />;
}
