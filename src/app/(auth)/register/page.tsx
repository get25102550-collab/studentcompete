import { redirect } from "next/navigation";

/** /register?ref=CODE is an alias of the sign-up page (referral links may use either). */
export default async function RegisterAlias({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const ref = Array.isArray(sp.ref) ? sp.ref[0] : sp.ref;
  redirect(ref ? `/signup?ref=${encodeURIComponent(ref.slice(0, 60))}` : "/signup");
}
