import type { Metadata } from "next";
import { UserMinus } from "lucide-react";
import { requireContext } from "@/lib/auth";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { can, ROLE_LABELS, type MemberRole } from "@/lib/domain";
import { formatDate } from "@/lib/format";
import { PLANS } from "@/lib/plans";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge, PageHeader, Table, TBody, TD, TH, THead, TR } from "@/components/ui/misc";
import { ConfirmAction } from "@/components/app/confirm-action";
import { InviteDialog, RoleSelect } from "@/components/app/team-controls";
import { removeMemberAction } from "@/app/actions/team";

export const metadata: Metadata = { title: "Jamoa" };

interface Member {
  user_id: string;
  email: string;
  full_name: string | null;
  role: MemberRole;
  joined_at: string;
}

export default async function TeamPage() {
  const ctx = await requireContext();
  if (ctx.role === "employee") redirect("/dashboard?denied=1");
  const manage = can(ctx.role, "team.manage") && ctx.writable;
  const supabase = await createClient();
  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.rpc("team_members"),
    supabase
      .from("invitations")
      .select("id, email, role, expires_at, created_at")
      .is("accepted_at", null)
      .is("revoked_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);
  const list = (members ?? []) as Member[];
  const pending = (invites ?? []) as { id: string; email: string; role: MemberRole; expires_at: string }[];
  const maxMembers = PLANS[ctx.subscription.plan].limits.maxMembers;
  const used = list.length + pending.length;

  return (
    <>
      <PageHeader
        title="Jamoa"
        description={`${list.length} aʼzo · tarif boʻyicha ${maxMembers} tagacha (egasi bilan)`}
        actions={manage && used < maxMembers ? <InviteDialog /> : undefined}
      />
      {manage && used >= maxMembers && (
        <p className="mb-4 rounded-md bg-warning-soft px-4 py-2.5 text-sm text-warning">
          Tarifingizdagi xodimlar chegarasiga yetdingiz. Koʻproq xodim uchun tarifni yangilang.
        </p>
      )}
      <Card>
        <Table>
          <THead>
            <tr>
              <TH>Aʼzo</TH>
              <TH>Rol</TH>
              <TH className="hidden sm:table-cell">Qoʻshilgan</TH>
              <TH className="w-10">
                <span className="sr-only">Amallar</span>
              </TH>
            </tr>
          </THead>
          <TBody>
            {list.map((m) => (
              <TR key={m.user_id}>
                <TD>
                  <p className="font-medium">{m.full_name || m.email}</p>
                  <p className="text-xs text-muted-foreground">{m.email}</p>
                </TD>
                <TD>
                  {manage && m.role !== "owner" ? (
                    <RoleSelect userId={m.user_id} role={m.role} />
                  ) : (
                    <Badge tone={m.role === "owner" ? "navy" : "neutral"}>{ROLE_LABELS[m.role]}</Badge>
                  )}
                </TD>
                <TD className="hidden sm:table-cell text-muted-foreground">{formatDate(m.joined_at, ctx.company.timezone)}</TD>
                <TD>
                  {can(ctx.role, "team.manage") && m.role !== "owner" && (
                    <ConfirmAction
                      trigger={
                        <Button variant="ghost" size="icon" aria-label="Jamoadan chiqarish">
                          <UserMinus />
                        </Button>
                      }
                      title="Xodimni chiqarish"
                      description={`${m.email} biznes maʼlumotlariga kira olmaydi. Uning kiritgan yozuvlari saqlanadi.`}
                      confirmLabel="Chiqarish"
                      action={removeMemberAction.bind(null, m.user_id)}
                    />
                  )}
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      {pending.length > 0 && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Kutilayotgan takliflar</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-border text-sm">
              {pending.map((i) => (
                <li key={i.id} className="flex items-center justify-between py-2">
                  <span>{i.email}</span>
                  <span className="text-muted-foreground">
                    {ROLE_LABELS[i.role]} · {formatDate(i.expires_at, ctx.company.timezone)} gacha
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Rollar va ruxsatlar</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="font-medium">Egasi</p>
            <p className="text-muted-foreground">Toʻliq kirish, obuna, jamoa va sozlamalar.</p>
          </div>
          <div>
            <p className="font-medium">Administrator</p>
            <p className="text-muted-foreground">Mijoz, qarz va toʻlovlarni boshqarish, bekor qilish, hisobotlar, import/eksport, Telegram.</p>
          </div>
          <div>
            <p className="font-medium">Xodim</p>
            <p className="text-muted-foreground">Mijoz va qarz qoʻshish, toʻlov qabul qilish, koʻrish. Tahrirlash va bekor qilish mumkin emas.</p>
          </div>
        </CardContent>
      </Card>
    </>
  );
}
