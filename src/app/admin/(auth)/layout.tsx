import { ThemeToggle } from "@/components/ui/theme-toggle";
import Link from "next/link";
import { Ticket } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <div className="absolute inset-0 opacity-60" aria-hidden />
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-7xl items-center px-4 sm:px-6">
        <Link href="/login" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
            <Ticket className="h-5 w-5 text-ink" />
          </span>
          <span className="text-lg font-bold tracking-tight text-ink">
            Ticket<span className="text-accent-500">opia</span>
          </span>
        </Link>
        <div className="ml-auto"><ThemeToggle /></div>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="relative z-10 pb-6 text-center text-xs text-slate-500">
        <Link href="/login" className="hover:text-accent-500">Admin sign in</Link>
      </footer>
    </div>
  );
}
