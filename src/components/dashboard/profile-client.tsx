"use client";
import { apiFetch } from "@/lib/api-url";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useToast } from "@/components/ui/client";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/input";
import { Loader2, Mail, Smartphone, Send } from "lucide-react";
import { PhoneInput } from "@/components/ui/phone-input";

export function ProfileVerification({ phone, emailVerified, phoneVerified }: { email: string; phone: string | null; emailVerified: boolean; phoneVerified: boolean }) {
  const router = useRouter();
  const { push } = useToast();

  async function send(verify: "email" | "phone") {
    const res = await apiFetch("/api/auth/request-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ channel: verify === "phone" ? "SMS" : "EMAIL", verify: true }),
    });
    const json = await res.json();
    if (json.ok) router.push(`/user/verify-otp?verify=${verify}&next=/user/dashboard/profile`);
    else push("error", json.error ?? "Could not send code");
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => send("email")} disabled={emailVerified}>
        <Mail className="h-4 w-4" /> {emailVerified ? "Email verified" : "Verify email"}
      </Button>
      <Button variant="outline" onClick={() => send("phone")} disabled={phoneVerified || !phone}>
        <Smartphone className="h-4 w-4" /> {phoneVerified ? "Phone verified" : phone ? "Verify phone" : "Set phone first"}
      </Button>
    </div>
  );
}

export function ProfileForm({ name, phone, dateOfBirth }: { name: string; phone: string; dateOfBirth: string }) {
  const [loading, setLoading] = React.useState(false);
  const router = useRouter();
  const { push } = useToast();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setLoading(true);
    try {
      const res = await apiFetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), dateOfBirth: form.get("dateOfBirth") || undefined, phone: form.get("phone") || null, currentPassword: form.get("currentPassword") || undefined }),
      });
      const json = await res.json();
      if (json.ok) {
        push("success", "Profile updated");
        router.refresh();
      } else {
        push("error", json.error ?? "Update failed");
      }
    } catch {
      push("error", "Network error");
    }
    setLoading(false);
  }

  return (
    <form onSubmit={submit} className="grid max-w-xl gap-4 sm:grid-cols-2">
      <Field label="Full name" required>
        <Input name="name" defaultValue={name} required minLength={2} maxLength={100} />
      </Field>
      <Field label="Date of Birth" hint="As per your NID, Driving License, Birth Certificate or Passport.">
        <Input name="dateOfBirth" type="date" defaultValue={dateOfBirth} />
      </Field>
      <Field label="Phone" hint="Changing your phone resets verification.">
        <PhoneInput name="phone" defaultValue={phone} />
      </Field>
      <Field label="Current password" hint="Needed only to change your phone number.">
        <Input name="currentPassword" type="password" autoComplete="current-password" />
      </Field>
      <div>
        <Button type="submit" disabled={loading}>
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Save changes
        </Button>
      </div>
    </form>
  );
}
