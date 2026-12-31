"use client";
import * as React from "react";

const originals = new WeakMap<Node, { en: string; bn: string }>();
const ATTRS = ["placeholder", "title", "aria-label"];

/** Swaps text that exactly matches a dictionary entry. Names and other user content are left alone. */
function translate(toBangla: boolean, dictionary: Record<string, string> = {}) {
  const walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest("script,style,textarea,[data-no-translate]")) continue;
    const value = node.nodeValue ?? "";
    const saved = originals.get(node);
    if (toBangla) {
      const hit = dictionary[value.trim()];
      if (!hit) continue;
      const next = value.replace(value.trim(), hit);
      originals.set(node, { en: value, bn: next });
      node.nodeValue = next;
    } else if (saved?.bn === value) node.nodeValue = saved.en;
  }
  for (const el of document.querySelectorAll<HTMLElement>(ATTRS.map((a) => `[${a}]`).join(","))) {
    for (const a of ATTRS) {
      const current = el.getAttribute(a);
      const source = el.dataset[`en${a.replace("-", "")}`] ?? current;
      if (!source || (toBangla && !dictionary[source]) || (!toBangla && source === current)) continue;
      el.dataset[`en${a.replace("-", "")}`] = source;
      const next = toBangla ? dictionary[source] : source;
      if (current !== next) el.setAttribute(a, next);
    }
  }
}

export function LanguageToggle() {
  const [lang, setLang] = React.useState("en");

  React.useEffect(() => {
    try { setLang(localStorage.getItem("tp-lang") === "bn" ? "bn" : "en"); } catch {}
    const sync = (e: Event) => setLang((e as CustomEvent<string>).detail);
    addEventListener("tp-lang", sync);
    return () => removeEventListener("tp-lang", sync);
  }, []);

  React.useEffect(() => {
    document.documentElement.lang = lang;
    let observer: MutationObserver | undefined;
    let cancelled = false;
    // Wait for hydration, then follow page changes
    const timer = setTimeout(async () => {
      if (lang !== "bn") return translate(false);
      const dictionary = (await import("@/lib/bn.json")).default as Record<string, string>;
      if (cancelled) return;
      const run = () => translate(true, dictionary);
      run();
      observer = new MutationObserver(run);
      observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    }, 50);
    return () => { cancelled = true; clearTimeout(timer); observer?.disconnect(); };
  }, [lang]);

  function toggle() {
    const next = lang === "bn" ? "en" : "bn";
    try { localStorage.setItem("tp-lang", next); } catch {}
    dispatchEvent(new CustomEvent("tp-lang", { detail: next }));
  }

  return (
    <button type="button" onClick={toggle} data-no-translate className="cursor-pointer rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 hover:text-ink">
      {lang === "bn" ? "English" : "বাংলা"}
    </button>
  );
}
