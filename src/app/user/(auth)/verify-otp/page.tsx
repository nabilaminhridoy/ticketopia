import { Suspense } from "react";
import { VerifyOtpForm } from "@/components/auth/verify-otp-form";

export default function Page() {
  return <Suspense><VerifyOtpForm next="/user/dashboard" /></Suspense>;
}
