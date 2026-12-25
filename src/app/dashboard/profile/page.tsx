import { prisma } from "@/lib/db";
import { requireUser } from "@/server/auth";
import { formatDate, maskPhone } from "@/lib/utils";
import { StatusBadge, Badge } from "@/components/ui/primitives";
import { ProfileVerification, ProfileForm } from "@/components/dashboard/profile-client";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile & Security" };

export default async function ProfilePage() {
  const user = await requireUser();
  const full = await prisma.user.findUnique({
    where: { id: user.id },
    include: { sellerProfile: true, notificationPref: true },
  });
  if (!full) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">Profile & security</h1>
        <p className="mt-1 text-sm text-slate-500">Account details, email/phone verification and session management.</p>
      </div>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Account</h2>
        <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Name</p>
            <p className="text-sm font-medium text-navy-900">{full.name}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Email</p>
            <p className="flex items-center gap-2 text-sm font-medium text-navy-900">
              {full.email}
              {full.emailVerifiedAt ? <Badge tone="green">verified</Badge> : <Badge tone="amber">unverified</Badge>}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Phone</p>
            <p className="flex items-center gap-2 text-sm font-medium text-navy-900">
              {maskPhone(full.phone)}
              {full.phoneVerifiedAt ? <Badge tone="green">verified</Badge> : full.phone ? <Badge tone="amber">unverified</Badge> : <Badge tone="gray">not set</Badge>}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Role</p>
            <p className="text-sm font-medium text-navy-900">{full.role}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Member since</p>
            <p className="text-sm font-medium text-navy-900">{formatDate(full.createdAt)}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Seller status</p>
            <p className="text-sm font-medium text-navy-900"><StatusBadge status={full.sellerProfile?.status ?? "NONE"} /></p>
          </div>
        </div>
        <div className="border-t border-slate-100 px-5 py-4">
          <ProfileVerification email={full.email} phone={full.phone} emailVerified={!!full.emailVerifiedAt} phoneVerified={!!full.phoneVerifiedAt} />
        </div>
      </section>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Edit profile</h2>
        <div className="px-5 py-4">
          <ProfileForm name={full.name} phone={full.phone ?? ""} />
        </div>
      </section>

      <section className="rounded-xl2 border border-slate-200 bg-white shadow-card">
        <h2 className="border-b border-slate-100 px-5 py-3.5 text-sm font-semibold text-navy-900">Security notes</h2>
        <ul className="space-y-1.5 px-5 py-4 text-sm text-slate-600">
          <li>• Passwords are hashed with Argon2id; raw values are never stored or logged.</li>
          <li>• OTP codes are stored as hashes, expire in 10 minutes, and allow a maximum of 5 attempts.</li>
          <li>• Sessions are server-side with HttpOnly cookies and expire after 7 days; changing your password signs out all sessions.</li>
          <li>• Last password/session activity is recorded in the audit log with IP and user agent.</li>
        </ul>
      </section>
    </div>
  );
}
