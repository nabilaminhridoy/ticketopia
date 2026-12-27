"use client";
import * as React from "react";
import { Eye, EyeOff } from "lucide-react";

/** Password field with a show/hide button. Used automatically by <Input type="password">. */
export const PasswordInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => {
    const [show, setShow] = React.useState(false);
    return (
      <span className="relative block">
        <input ref={ref} {...props} type={show ? "text" : "password"} className={`${className} pr-10`} />
        <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
          className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-slate-500 hover:text-ink">
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </span>
    );
  }
);
PasswordInput.displayName = "PasswordInput";
