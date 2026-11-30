import { redirect } from "next/navigation";

/** The growth page was removed; old links go to the skill report. */
export default function GrowthRemoved() {
  redirect("/skills");
}
