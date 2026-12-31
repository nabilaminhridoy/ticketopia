"use client";
import * as React from "react";
import { Input } from "@/components/ui/input";

/** Fixed +88 prefix; the person types the 11-digit number. Submits "+8801XXXXXXXXX". */
export function PhoneInput({ name, defaultValue = "", required, id }: { name: string; defaultValue?: string; required?: boolean; id?: string }) {
  const [digits, setDigits] = React.useState(defaultValue.replace(/^\+?88/, ""));
  return (
    <span className="flex">
      <span data-no-translate className="flex h-10 items-center rounded-l-lg border border-r-0 border-slate-300 bg-slate-100 px-3 text-sm text-slate-600">+88</span>
      <Input id={id} type="tel" inputMode="numeric" autoComplete="tel-national" required={required} value={digits}
        // A pasted +880… or 880… loses its country code
        onChange={(e) => setDigits(e.target.value.replace(/\D/g, "").replace(/^88(?=01)/, "").slice(0, 11))}
        pattern="01[0-9]{9}" title="11-digit number starting with 01" placeholder="01XXXXXXXXX" className="rounded-l-none" />
      <input type="hidden" name={name} value={digits ? `+88${digits}` : ""} />
    </span>
  );
}
