import type { Metadata } from "next";
import { Biblioteca } from "@/site/editor/biblioteca";

export const metadata: Metadata = { title: "Site: mídias" };

export default function MidiasDoSite() {
  return <Biblioteca />;
}
