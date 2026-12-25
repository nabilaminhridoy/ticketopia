import type { Metadata } from "next";
import { ToastProvider } from "@/components/ui/client";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Ticketopia — Your Ticket, A New Journey.",
    template: "%s | Ticketopia",
  },
  description:
    "Ticketopia is an authorized secondary ticket resale marketplace for Bangladesh. Buy and sell eligible tickets only where the provider authorizes resale.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
