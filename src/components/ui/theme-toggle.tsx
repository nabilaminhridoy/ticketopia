"use client";
import * as React from "react";
import { LanguageToggle } from "@/components/ui/language-toggle";
import { Sun, Moon, Monitor } from "lucide-react";

const OPTIONS = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

/** Runs before first paint so the page never flashes the wrong theme. */
export const themeScript = `(function(){var m=matchMedia("(prefers-color-scheme: dark)");function a(){var t="system";try{t=localStorage.getItem("tp-theme")||t}catch(e){}document.documentElement.classList.toggle("dark",t==="dark"||(t==="system"&&m.matches))}a();m.addEventListener("change",a);addEventListener("storage",a);addEventListener("tp-theme",a)})()`;

export function ThemeToggle() {
  const [theme, setTheme] = React.useState<string | null>(null);
  React.useEffect(() => {
    let saved = "system";
    try { saved = localStorage.getItem("tp-theme") || saved; } catch {}
    setTheme(saved);
  }, []);

  function choose(value: string) {
    setTheme(value);
    try { localStorage.setItem("tp-theme", value); } catch {}
    dispatchEvent(new Event("tp-theme"));
  }

  return (
    <div className="inline-flex shrink-0 items-center gap-1.5">
    <LanguageToggle />
    <div role="group" aria-label="Theme" className="inline-flex shrink-0 rounded-full bg-slate-100 p-0.5">
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" onClick={() => choose(o.value)} aria-pressed={theme === o.value} aria-label={`${o.label} theme`} title={`${o.label} theme`}
          className={`cursor-pointer rounded-full p-1.5 ${theme === o.value ? "bg-surface text-ink shadow-card" : "text-slate-500 hover:text-ink"}`}>
          <o.icon className="h-3.5 w-3.5" />
        </button>
      ))}
    </div>
    </div>
  );
}
