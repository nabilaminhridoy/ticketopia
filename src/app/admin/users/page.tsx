import { prisma } from "@/lib/db";
import { requireAdmin } from "@/server/auth";
import { formatDate, maskPhone } from "@/lib/utils";
import { StatusBadge, Badge } from "@/components/ui/primitives";
import { UserActions } from "@/components/admin/user-actions";
import { SignOutUsers } from "@/components/admin/user-actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "User Management" };

export default async function AdminUsersPage() {
  await requireAdmin();
  const users = await prisma.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      sellerProfile: { select: { status: true } },
      _count: { select: { buyerTransactions: true, sellerTransactions: true, sessions: true } },
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-navy-900">User management</h1>
        <p className="mt-1 text-sm text-slate-500">
          Suspend/activate accounts; role changes are super-admin only. Suspension deletes active sessions immediately.
        </p>
      </div>

      <div className="overflow-hidden rounded-xl2 border border-slate-200 bg-white shadow-card">
        <div className="tp-scrollbar overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">User</th>
                <th className="px-4 py-3 font-semibold">Contact</th>
                <th className="px-4 py-3 font-semibold">Role</th>
                <th className="px-4 py-3 font-semibold">Seller</th>
                <th className="px-4 py-3 font-semibold">Activity</th>
                <th className="px-4 py-3 font-semibold">Status</th>
                <th className="px-4 py-3 font-semibold">Joined</th>
                <th className="px-4 py-3 font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <p className="font-medium text-navy-900">{u.name}</p>
                    <p className="text-xs text-slate-400">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    {maskPhone(u.phone)} {u.emailVerifiedAt ? <Badge tone="green">email ✓</Badge> : <Badge tone="amber">email ✗</Badge>}
                  </td>
                  <td className="px-4 py-3"><Badge tone={u.role === "SUPER_ADMIN" ? "purple" : u.role === "ADMIN" ? "blue" : "gray"}>{u.role}</Badge></td>
                  <td className="px-4 py-3"><StatusBadge status={u.sellerProfile?.status ?? "NONE"} /></td>
                  <td className="px-4 py-3 text-xs text-slate-500">{u._count.buyerTransactions} buys · {u._count.sellerTransactions} sells · {u._count.sessions} sessions</td>
                  <td className="px-4 py-3"><StatusBadge status={u.status} /></td>
                  <td className="px-4 py-3 text-xs text-slate-400">{formatDate(u.createdAt)}</td>
                  <td className="px-4 py-3"><UserActions userId={u.id} status={u.status} role={u.role} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// keep import used
void SignOutUsers;
