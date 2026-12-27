import { Suspense } from "react";
import { VerifyOtpForm } from "@/components/auth/verify-otp-form";

export const metadata = { title: "Verify OTP" };

export default function Page() {
  return <Suspense><VerifyOtpForm next="/user/dashboard" /></Suspense>;
}
