"use client";
import { useEffect } from "react";
import { Soon } from "@/screens/soon/Soon";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <Soon page="broken" again={retry} />;
}
