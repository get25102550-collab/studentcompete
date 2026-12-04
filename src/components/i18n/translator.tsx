"use client";
import { useEffect } from "react";
import { LOCALE_EVENT, readClientLocale } from "@/lib/i18n/locale";

/**
 * English mode for every page. The app renders in Thai; when the visitor picks
 * English this swaps UI text, placeholders, labels and the tab title for their
 * English versions after React has hydrated, and keeps doing so as pages change.
 * User content (posts, team names, competition descriptions) is never touched
 * because only known UI strings are translated. The landing page has its own
 * bilingual copy and is skipped.
 */
const SKIP = "script,style,noscript,textarea,code,pre,[contenteditable],[data-no-translate],.lp";
// Attributes (placeholder, aria-label…) are translated on form fields too.
const SKIP_ATTR = "[data-no-translate],.lp";
const ATTRS = ["placeholder", "title", "aria-label", "alt"] as const;

// The Thai → English dictionary is large (~300 KB) and only English visitors need it,
// so it is loaded on demand instead of shipping with every page.
type TranslateModule = typeof import("@/lib/i18n/translate");
let dict: TranslateModule | null = null;
let loading: Promise<TranslateModule> | null = null;
const pendingPairs: Record<string, string>[] = [];
function loadDict() {
  loading ??= import("@/lib/i18n/translate").then((m) => {
    dict = m;
    pendingPairs.splice(0).forEach((p) => m.addTranslations(p));
    return m;
  });
  return loading;
}
function addTranslations(pairs: Record<string, string>) {
  if (dict) dict.addTranslations(pairs);
  else pendingPairs.push(pairs);
}
const toEnglish = (text: string) => (dict ? dict.toEnglish(text) : null);

// JSX like `เวลา {n} นาที` renders as several adjacent text nodes ("เวลา ", "5", " นาที"),
// and server rendering puts <!-- --> comments between them. Each piece alone has no
// translation, so a run of adjacent text nodes is translated as one sentence: the
// English goes in the first node and the others are emptied. The Thai each node
// held is remembered so a later React update can be re-translated with its neighbours.
const original = new WeakMap<Text, string>();
const written = new WeakMap<Text, string>();
const TH = /[฀-๿]/;

function sourceOf(n: Text) {
  const v = n.nodeValue ?? "";
  if (written.get(n) !== v) { original.set(n, v); written.delete(n); }
  return original.get(n) ?? v;
}
function write(n: Text, v: string) {
  if (n.nodeValue === v) return;
  written.set(n, v);
  n.nodeValue = v;
}
function runOf(node: Text): Text[] {
  let first: Node = node;
  for (let s = first.previousSibling; s && (s.nodeType === Node.TEXT_NODE || s.nodeType === Node.COMMENT_NODE); s = s.previousSibling) first = s;
  const run: Text[] = [];
  for (let n: Node | null = first; n && (n.nodeType === Node.TEXT_NODE || n.nodeType === Node.COMMENT_NODE); n = n.nextSibling) {
    if (n.nodeType === Node.TEXT_NODE) run.push(n as Text);
  }
  return run;
}

function translateText(node: Text) {
  const p = node.parentElement;
  if (!p || p.closest(SKIP)) return;
  const run = runOf(node);
  const src = run.map(sourceOf);
  if (run.length > 1) {
    const joined = src.join("");
    if (!TH.test(joined)) return;
    const t = toEnglish(joined);
    if (t != null && t !== joined) { run.forEach((n, i) => write(n, i === 0 ? t : "")); return; }
  }
  // One node, or a run with no whole-sentence translation: translate piece by piece.
  run.forEach((n, i) => {
    const v = src[i];
    if (!v) return;
    const t = toEnglish(v);
    write(n, t != null && t !== v ? t : v);
  });
}
// Attribute values replaced with English: [Thai, English], so switching back can restore them.
const attrOriginal = new WeakMap<Element, Partial<Record<(typeof ATTRS)[number], [string, string]>>>();
function translateAttrs(el: Element) {
  if (el.closest(SKIP_ATTR)) return;
  for (const a of ATTRS) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const t = toEnglish(v);
    if (t != null && t !== v) {
      const saved = attrOriginal.get(el) ?? {};
      saved[a] = [v, t];
      attrOriginal.set(el, saved);
      el.setAttribute(a, t);
    }
  }
}
function translateTree(root: Node) {
  if (root.nodeType === Node.TEXT_NODE) return translateText(root as Text);
  if (root.nodeType !== Node.ELEMENT_NODE) return;
  const el = root as Element;
  translateAttrs(el);
  if (el.closest(SKIP)) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
    acceptNode: (n) => (n.nodeType === Node.ELEMENT_NODE && (n as Element).matches(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.nodeType === Node.TEXT_NODE) translateText(n as Text);
    else translateAttrs(n as Element);
  }
  // Form fields are rejected by the walker (their text is user input) but their labels are UI.
  el.querySelectorAll("textarea[placeholder],textarea[aria-label]").forEach(translateAttrs);
}

// Set once the page has hydrated and the first pass has run. Before that,
// touching the DOM would break React's hydration of streamed sections.
let started = false;

/** Re-run over the whole page, e.g. after adding runtime translations. */
export function retranslate() {
  if (started && readClientLocale() === "en") translateTree(document.body);
}

/** Skill and domain names from the database (admins can add skills), registered at runtime. */
export function ExtraTranslations({ pairs }: { pairs: Record<string, string> }) {
  useEffect(() => { addTranslations(pairs); retranslate(); }, [pairs]);
  return null;
}

/** Put back the Thai text and attributes this translator replaced (switching to Thai without a reload). */
function restoreThai() {
  const roots: Node[] = [document.body];
  const title = document.querySelector("title");
  if (title) roots.push(title);
  for (const root of roots) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode() as Text | null; n; n = w.nextNode() as Text | null) {
      const o = original.get(n);
      if (o != null && written.get(n) === n.nodeValue) write(n, o);
    }
  }
  document.querySelectorAll(ATTRS.map((a) => `[${a}]`).join(",")).forEach((el) => {
    const saved = attrOriginal.get(el);
    if (!saved) return;
    for (const a of ATTRS) {
      const pair = saved[a];
      if (pair && el.getAttribute(a) === pair[1]) el.setAttribute(a, pair[0]);
    }
    attrOriginal.delete(el);
  });
}

/** Translate the page now and keep translating as it changes. Returns a function that stops it. */
function startEnglish(): () => void {
  const html = document.documentElement;
  // Wait until React has finished hydrating (streamed sections hydrate after
  // the layout): changing text React has not hydrated yet causes a mismatch.
  let mo: MutationObserver | null = null;
  let cancelled = false;
  const start = () => {
    if (cancelled) return;
    started = true;
    translateTree(document.body);
    const title = document.querySelector("title");
    if (title) translateTree(title);
    html.setAttribute("data-i18n-ready", "");
    mo = new MutationObserver(onMutations);
    mo.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS] });
    if (title?.parentNode) mo.observe(title.parentNode, { subtree: true, childList: true, characterData: true });
  };
  const ready = loadDict();
  const begin = () => { void ready.then(start); };
  const idle = () => ("requestIdleCallback" in window ? window.requestIdleCallback(begin, { timeout: 400 }) : setTimeout(begin, 50));
  if (document.readyState === "complete") idle(); else window.addEventListener("load", idle, { once: true });
  return () => { cancelled = true; started = false; window.removeEventListener("load", idle); mo?.disconnect(); };
}

export function Translator({ extra }: { extra?: Record<string, string> }) {
  useEffect(() => { if (extra) addTranslations(extra); }, [extra]);
  useEffect(() => {
    // The language can change without a reload (the landing page switches in place,
    // then the visitor follows a link), so follow every change, not only the first value.
    let stop: (() => void) | null = null;
    const sync = () => {
      const en = readClientLocale() === "en";
      if (en && !stop) stop = startEnglish();
      else if (!en && stop) { stop(); stop = null; restoreThai(); }
    };
    sync();
    window.addEventListener(LOCALE_EVENT, sync);
    return () => { window.removeEventListener(LOCALE_EVENT, sync); stop?.(); };
  }, []);
  return null;
}

function onMutations(list: MutationRecord[]) {
  for (const m of list) {
    if (m.type === "characterData") translateText(m.target as Text);
    else if (m.type === "attributes") translateAttrs(m.target as Element);
    else m.addedNodes.forEach(translateTree);
  }
}
