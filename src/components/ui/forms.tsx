"use client";
import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import { Check, ChevronDown, CircleAlert, CircleCheck, TriangleAlert, X } from "lucide-react";
import type { ActionState } from "@/lib/action";
import { Button, Ico, cx } from "./core";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;
const FormCtx = createContext<ActionState>({});
export const useFormResult = () => useContext(FormCtx);
/** For custom forms that run client steps (e.g. a direct upload) before the server action. */
export const FormResultProvider = FormCtx.Provider;

/** Form bound to a server action; shows errors and success feedback. */
/** Pending state of the surrounding ActionForm (useFormStatus does not see manual submits). */
const PendingCtx = createContext(false);
export const FormPendingProvider = PendingCtx.Provider;

export function ActionForm({
  action, children, className, style, resetOnSuccess, successRedirect, refreshOnSuccess = true, id, encType,
}: {
  action: Action; children: ReactNode; className?: string; style?: React.CSSProperties; resetOnSuccess?: boolean;
  successRedirect?: string; refreshOnSuccess?: boolean; id?: string; encType?: string;
}) {
  const [state, formAction, isPending] = useActionState(action, {});
  const ref = useRef<HTMLFormElement>(null);
  const router = useRouter();
  useEffect(() => {
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      if (successRedirect) router.push(successRedirect);
      else if (refreshOnSuccess) router.refresh();
    }
  }, [state, resetOnSuccess, successRedirect, refreshOnSuccess, router]);
  return (
    <FormCtx.Provider value={state}>
     <PendingCtx.Provider value={isPending}>
      {/* Submit through onSubmit instead of the action prop: React 19 resets a
          form after an action runs, which would wipe what the user typed when
          the server answers with an error. resetOnSuccess still clears it. */}
      <form ref={ref} action={formAction} onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
        startTransition(() => formAction(fd));
      }} className={className} style={style} noValidate id={id} encType={encType}>
        {children}
      </form>
     </PendingCtx.Provider>
    </FormCtx.Provider>
  );
}

export function FormMessage() {
  const s = useFormResult();
  if (s.error) return <FieldMessage tone="error">{s.error}</FieldMessage>;
  if (s.ok && s.message) return <FieldMessage tone="success">{s.message}</FieldMessage>;
  if (s.fieldErrors && Object.keys(s.fieldErrors).length) return <FieldMessage tone="error">ตรวจสอบข้อมูลที่ไฮไลต์ไว้</FieldMessage>;
  return null;
}

const MI: Record<string, LucideIcon> = { error: CircleAlert, success: CircleCheck, warning: TriangleAlert };
export function FieldMessage({ tone = "error", id, children }: { tone?: "error" | "success" | "warning"; id?: string; children: ReactNode }) {
  return (
    <p id={id} className={`sc-msg sc-msg--${tone}`} role={tone === "error" ? "alert" : "status"} style={{ margin: 0 }}>
      <Ico icon={MI[tone]} size={14} />
      {children}
    </p>
  );
}

/** Gives each Field's control a unique id so its label works even when a page has several forms with the same field names. */
const FieldIdCtx = createContext<string | undefined>(undefined);

export function Field({ label, htmlFor: explicitFor, name, required, optional, hint, children }: {
  label?: ReactNode; htmlFor?: string; name?: string; required?: boolean; optional?: boolean; hint?: ReactNode; children: ReactNode;
}) {
  const s = useFormResult();
  const auto = useId();
  const htmlFor = explicitFor ?? (name ? `f-${name}-${auto.replace(/:/g, "")}` : undefined);
  const err = name ? s.fieldErrors?.[name] : undefined;
  return (
    <FieldIdCtx.Provider value={htmlFor}>
    <div className="sc-field">
      {label && (
        <label className="sc-field__label" htmlFor={htmlFor}>
          {label}
          {required && <span className="sc-field__req" aria-hidden="true">*</span>}
          {optional && <span className="sc-field__opt">(ไม่บังคับ)</span>}
        </label>
      )}
      {children}
      {hint && !err && <p className="sc-field__hint" id={htmlFor ? htmlFor + "-hint" : undefined} style={{ margin: 0 }}>{hint}</p>}
      {err && <FieldMessage id={htmlFor ? htmlFor + "-err" : undefined}>{err}</FieldMessage>}
    </div>
    </FieldIdCtx.Provider>
  );
}

export function TextInput({ icon, suffix, name, id, ...rest }: ComponentProps<"input"> & { icon?: LucideIcon; suffix?: ReactNode }) {
  const s = useFormResult();
  const invalid = !!(name && s.fieldErrors?.[name]);
  const ctxId = useContext(FieldIdCtx);
  const iid = id ?? ctxId ?? name;
  return (
    <div className={cx("sc-control", invalid && "sc-control--invalid", rest.disabled && "sc-control--disabled")}>
      {icon && <Ico icon={icon} size={16} />}
      <input id={iid} name={name} aria-invalid={invalid || undefined} aria-describedby={iid ? (invalid ? iid + "-err" : iid + "-hint") : undefined} {...rest} />
      {suffix}
    </div>
  );
}

export function Textarea({ name, id, maxLength, rows = 4, defaultValue, ...rest }: ComponentProps<"textarea">) {
  const s = useFormResult();
  const invalid = !!(name && s.fieldErrors?.[name]);
  const [len, setLen] = useState(String(defaultValue ?? "").length);
  const ctxId = useContext(FieldIdCtx);
  const tid = id ?? ctxId ?? name;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      <div className={cx("sc-control sc-control--textarea", invalid && "sc-control--invalid")}>
        <textarea id={tid} name={name} aria-describedby={tid ? (invalid ? tid + "-err" : tid + "-hint") : undefined} rows={rows} maxLength={maxLength} defaultValue={defaultValue} aria-invalid={invalid || undefined}
          onChange={(e) => setLen(e.target.value.length)} {...rest} />
      </div>
      {maxLength && <span className="sc-counter">{len} / {maxLength}</span>}
    </div>
  );
}

export function Select({ options, placeholder, name, id, ...rest }: ComponentProps<"select"> & { options: { value: string | number; label: string }[]; placeholder?: string }) {
  const s = useFormResult();
  const invalid = !!(name && s.fieldErrors?.[name]);
  const ctxId = useContext(FieldIdCtx);
  return (
    <div className={cx("sc-control sc-control--select", invalid && "sc-control--invalid")}>
      <select id={id ?? ctxId ?? name} name={name} aria-invalid={invalid || undefined} {...rest}>
        {placeholder != null && <option value="">{placeholder}</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <Ico icon={ChevronDown} size={16} />
    </div>
  );
}

export function Checkbox({ label, description, ...rest }: ComponentProps<"input"> & { label: ReactNode; description?: ReactNode }) {
  return (
    <label className="sc-choice">
      <input type="checkbox" {...rest} />
      <span>{label}{description && <span className="sc-choice__desc">{description}</span>}</span>
    </label>
  );
}

export function Switch({ label, description, name, defaultChecked, onChange, checked }: { label: ReactNode; description?: ReactNode; name?: string; defaultChecked?: boolean; checked?: boolean; onChange?: (v: boolean) => void }) {
  const [on, setOn] = useState(!!defaultChecked);
  const value = checked ?? on;
  return (
    <label className="sc-switch" style={{ alignItems: description ? "flex-start" : "center" }}>
      <input type="checkbox" role="switch" name={name} checked={value} aria-checked={value}
        onChange={(e) => { setOn(e.target.checked); onChange?.(e.target.checked); }} />
      <span>{label}{description && <span className="sc-choice__desc">{description}</span>}</span>
    </label>
  );
}

/** Multi-select chips that post their values as repeated hidden inputs. */
export function ChipGroup({ name, options, defaultValue = [], max, allowCustom, label }: {
  name: string; options: string[]; defaultValue?: string[]; max?: number; allowCustom?: boolean; label?: string;
}) {
  const [sel, setSel] = useState<string[]>(defaultValue);
  const [extra, setExtra] = useState<string[]>(defaultValue.filter((v) => !options.includes(v)));
  const [custom, setCustom] = useState("");
  const all = [...options, ...extra];
  const toggle = (v: string) => setSel((s) => (s.includes(v) ? s.filter((x) => x !== v) : max && s.length >= max ? s : [...s, v]));
  const add = () => {
    const v = custom.trim().slice(0, 60);
    if (!v) return;
    if (!all.includes(v)) setExtra((e) => [...e, v]);
    if (!sel.includes(v) && (!max || sel.length < max)) setSel((s) => [...s, v]);
    setCustom("");
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }} role="group" aria-label={label}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {all.map((o) => {
          const on = sel.includes(o);
          return (
            <button type="button" key={o} className="sc-chip" aria-pressed={on} onClick={() => toggle(o)}>
              {on && <Ico icon={Check} size={14} />}{o}
            </button>
          );
        })}
      </div>
      {allowCustom && (
        <div style={{ display: "flex", gap: 8, maxWidth: 360 }}>
          <div className="sc-control" style={{ flex: 1 }}>
            <input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="เพิ่มเอง แล้วกด Enter" aria-label={`เพิ่ม${label ?? ""}`}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} maxLength={60} />
          </div>
          <Button variant="outline" size="sm" onClick={add}>เพิ่ม</Button>
        </div>
      )}
      {max && <span className="sc-field__hint">เลือกแล้ว {sel.length}{max ? ` / ${max}` : ""}</span>}
      {sel.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
    </div>
  );
}

/** Radio or checkbox options rendered as design-system selectable cards. */
export function CardChoice({ name, options, defaultValue, multi = false, columns = 2 }: {
  name: string; options: { value: string; title: string; description?: string; icon?: LucideIcon }[]; defaultValue?: string | string[]; multi?: boolean; columns?: number;
}) {
  const init = Array.isArray(defaultValue) ? defaultValue : defaultValue ? [defaultValue] : [];
  const [sel, setSel] = useState<string[]>(init);
  const pick = (v: string) => setSel((s) => (multi ? (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]) : [v]));
  return (
    <div role={multi ? "group" : "radiogroup"} style={{ display: "grid", gridTemplateColumns: `repeat(auto-fit,minmax(min(100%,${columns === 3 ? 180 : 220}px),1fr))`, gap: 12 }}>
      {options.map((o) => {
        const on = sel.includes(o.value);
        return (
          <button key={o.value} type="button" className="sc-select-card" role={multi ? "checkbox" : "radio"} aria-checked={on} onClick={() => pick(o.value)}>
            {o.icon && <span className="sc-select-card__icon"><Ico icon={o.icon} size={18} /></span>}
            <span style={{ minWidth: 0, paddingRight: 24 }}>
              <span className="sc-select-card__title" style={{ display: "block" }}>{o.title}</span>
              {o.description && <span className="sc-select-card__desc" style={{ display: "block" }}>{o.description}</span>}
            </span>
            <span className="sc-select-card__check" aria-hidden="true" style={multi ? { borderRadius: 4 } : undefined}>{on && <Ico icon={Check} size={12} />}</span>
          </button>
        );
      })}
      {sel.map((v) => <input key={v} type="hidden" name={name} value={v} />)}
    </div>
  );
}

export function SubmitButton({ children, pendingText, ...rest }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const status = useFormStatus();
  const formPending = useContext(PendingCtx);
  const pending = status.pending || formPending;
  return (
    <Button type="submit" loading={pending} disabled={pending || rest.disabled} {...rest}>
      {pending && pendingText ? pendingText : children}
    </Button>
  );
}

/** A button that asks for confirmation, then submits its form. */
export function ConfirmSubmit({ children, title, description, confirmLabel = "ยืนยัน", tone = "danger", variant = "outline", size = "sm", icon }: {
  children: ReactNode; title: string; description?: string; confirmLabel?: string; tone?: "danger" | "default";
  variant?: ComponentProps<typeof Button>["variant"]; size?: ComponentProps<typeof Button>["size"]; icon?: LucideIcon;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const status = useFormStatus();
  const formPending = useContext(PendingCtx);
  const pending = status.pending || formPending;
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open]);
  return (
    <>
      <Button ref={btn} variant={variant} size={size} icon={icon} loading={pending} onClick={() => setOpen(true)}>{children}</Button>
      {open && (
        <div className="sc-overlay" onClick={() => setOpen(false)}>
          <div className={cx("sc-dialog", tone === "danger" && "sc-dialog--danger")} role="alertdialog" aria-modal="true" aria-labelledby="dlg-t" onClick={(e) => e.stopPropagation()} data-pop>
            <span className="sc-dialog__icon"><Ico icon={tone === "danger" ? TriangleAlert : CircleAlert} size={20} /></span>
            <div>
              <h2 className="sc-dialog__title" id="dlg-t">{title}</h2>
              {description && <p className="sc-dialog__desc">{description}</p>}
            </div>
            <div className="sc-dialog__actions">
              <Button variant="outline" onClick={() => setOpen(false)} autoFocus>ยกเลิก</Button>
              <Button variant={tone === "danger" ? "destructive" : "primary"}
                onClick={() => { setOpen(false); btn.current?.form?.requestSubmit(); }}>{confirmLabel}</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function Dismissible({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div style={{ position: "relative" }}>
      {children}
      <button type="button" className="sc-btn sc-btn--ghost sc-btn--sm sc-iconbtn" aria-label="ปิด" onClick={() => setOpen(false)} style={{ position: "absolute", top: 8, right: 8 }}>
        <Ico icon={X} size={16} />
      </button>
    </div>
  );
}

export function FileInput({ name, id, ...rest }: Omit<ComponentProps<"input">, "type">) {
  const s = useFormResult();
  const ctxId = useContext(FieldIdCtx);
  const fid = id ?? ctxId ?? name;
  const invalid = !!(name && s.fieldErrors?.[name]);
  return <input type="file" id={fid} name={name} className="sc-file" aria-invalid={invalid || undefined} aria-describedby={fid ? (invalid ? fid + "-err" : fid + "-hint") : undefined} {...rest} />;
}
