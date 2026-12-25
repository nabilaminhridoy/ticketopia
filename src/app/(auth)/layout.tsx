import Link from "next/link";
import { Ticket } from "lucide-react";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-navy-950">
      <div className="absolute inset-0 tp-hero-grid opacity-60" aria-hidden />
      <div className="absolute -right-32 top-0 h-80 w-80 rounded-full bg-brand-600/20 blur-3xl" aria-hidden />
      <div className="absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-cyanx-500/10 blur-3xl" aria-hidden />
      <header className="relative z-10 mx-auto flex h-16 w-full max-w-7xl items-center px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
            <Ticket className="h-5 w-5 text-white" />
          </span>
          <span className="text-lg font-bold tracking-tight text-white">
            Ticket<span className="text-cyanx-500">opia</span>
          </span>
        </Link>
      </header>
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="relative z-10 pb-6 text-center text-xs text-slate-500">
        <Link href="/" className="hover:text-cyanx-500">← Back to marketplace</Link>
      </footer>
    </div>
  );
}
