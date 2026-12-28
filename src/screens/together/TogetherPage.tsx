"use client";
import type { Card } from "@taal/cards";
import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";

const LinkSide = dynamic(() => import("./LinkSide").then((m) => m.LinkSide), { ssr: false }), OwnSide = dynamic(() => import("./OwnSide").then((m) => m.OwnSide), { ssr: false });
const nothing = () => () => {};
/** Whether this phone holds a friend's link that somebody said yes to. `?me` asks for one's own side, on a phone that has both. */
const byLink = () => { try { return !new URLSearchParams(location.search).has("me") && Boolean((JSON.parse(localStorage.getItem("taal.with") ?? "null") as { on?: boolean } | null)?.on); } catch { return false; } };

/** Three minutes side by side. A friend with a link gets the same session, and nothing of what Taal keeps on a device is loaded for them. */
export function TogetherPage({ cards }: { cards: Record<string, Card> }) {
  const side = useSyncExternalStore(nothing, byLink, () => null);
  return side === null ? null : side ? <LinkSide cards={cards} /> : <OwnSide cards={cards} />;
}
