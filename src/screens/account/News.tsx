"use client";
import type { DeviceStore, Medicine } from "@taal/store";
import { Button } from "../parts";
import { useWords } from "../shell/words";
import css from "./account.module.css";

/** What another device did to a medicine of this one. It stays until the person has answered, because a medicine never goes without a word. */
export function MedicineNews({ store, putBack }: { store: DeviceStore; putBack: (m: Medicine) => void }) {
  const { say } = useWords(), news = store.news();
  if (!news.length) return null;
  return <ul className={css.news}>{news.map((n) => (
    <li key={n.id}>
      <p>{say(`account.news.${n.what}`, { name: n.medicine.name })}</p>
      <div>{n.what !== "twice" && <Button small onClick={() => { putBack(n.medicine); void store.heard(n.id); }}>{say("account.news.back")}</Button>}<Button small onClick={() => void store.heard(n.id)}>{say("account.news.ok")}</Button></div>
    </li>
  ))}</ul>;
}
