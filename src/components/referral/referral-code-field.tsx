"use client";
import { useEffect, useState } from "react";
import { Field, FieldMessage, TextInput, useFormResult } from "@/components/ui/forms";
import { UserPlus } from "@/components/ui/icons";
import { checkReferralCode } from "@/app/(auth)/actions";
import { normalizeReferralCode, REFERRAL_INVALID, REFERRAL_SELF } from "@/lib/referral";

const KEY = "sc_ref";
const LINK_OK = "ใส่รหัสแนะนำจากลิงก์ของเพื่อนให้แล้ว เมื่อคุณยืนยันอีเมล เพื่อนจะได้รับ 50 Referral Points";
const CODE_OK = "รหัสแนะนำถูกต้อง เมื่อคุณยืนยันอีเมล เพื่อนจะได้รับ 50 Referral Points";
type Status = "empty" | "checking" | "valid" | "invalid" | "self" | "unknown";

/**
 * Optional referral code on the sign-up form. Filled from ?ref= (and kept in
 * localStorage, so it survives a detour to the login page); the visitor can
 * still change or clear it. The server checks it again on submit.
 */
export function ReferralCodeField({ initial }: { initial?: string | null }) {
  const [value, setValue] = useState(initial ?? "");
  const [fromLink, setFromLink] = useState(!!initial);
  const [result, setResult] = useState<{ code: string; status: Status } | null>(null);
  const state = useFormResult();
  const serverError = state.fieldErrors?.referral_code;
  const code = normalizeReferralCode(value);
  const status: Status = !code ? "empty" : result?.code === code ? result.status : "checking";

  // Remember a code that came from a link; restore it when the page is opened without one.
  useEffect(() => {
    try {
      if (initial) { localStorage.setItem(KEY, initial); return; }
      const saved = localStorage.getItem(KEY);
      if (saved) queueMicrotask(() => { setValue(saved); setFromLink(true); });
    } catch { /* storage blocked */ }
  }, [initial]);

  // The account was created: the code is recorded, forget it.
  useEffect(() => {
    if (state.ok) try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  }, [state.ok]);

  useEffect(() => {
    if (!code) return;
    let live = true;
    const t = setTimeout(async () => {
      let next: Status = "unknown";
      try { next = (await checkReferralCode(code)).status; } catch { /* network */ }
      if (live) setResult({ code, status: next });
    }, 450);
    return () => { live = false; clearTimeout(t); };
  }, [code]);

  return (
    <Field label="รหัสแนะนำจากเพื่อน" htmlFor="referral_code" name="referral_code" optional
      hint={status === "empty" ? "ถ้าเพื่อนชวนมา ให้กรอกรหัสแนะนำของเพื่อน ถ้าไม่มีเว้นว่างไว้ได้เลย" : undefined}>
      <TextInput id="referral_code" name="referral_code" icon={UserPlus} value={value} maxLength={120}
        onChange={(e) => {
          setValue(e.target.value);
          setFromLink(false);
          try { if (!e.target.value.trim()) localStorage.removeItem(KEY); } catch { /* ignore */ }
        }}
        autoComplete="off" autoCapitalize="none" spellCheck={false} lang="en" placeholder="กรอกรหัสแนะนำของเพื่อน" />
      {!serverError && status === "valid" && <FieldMessage tone="success">{fromLink ? LINK_OK : CODE_OK}</FieldMessage>}
      {!serverError && status === "invalid" && <FieldMessage>{REFERRAL_INVALID}</FieldMessage>}
      {!serverError && status === "self" && <FieldMessage>{REFERRAL_SELF}</FieldMessage>}
    </Field>
  );
}
