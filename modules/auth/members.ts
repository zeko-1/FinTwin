import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { membershipSchema, type Membership } from "@/modules/schemas";
import { getVerifiedUser } from "./identity";

const uuid = z.guid().transform((id) => id.toLowerCase());
const role = membershipSchema.shape.role;
const scopeSchema = z.strictObject({ companyId: uuid, userId: uuid, role });
const rowsSchema = z.array(
  z.strictObject({ company_id: uuid, user_id: uuid, role }),
);

export type CompanyMember = Pick<Membership, "userId" | "role">;

export async function listCompanyMembers(
  client: SupabaseClient,
  current: Membership,
): Promise<CompanyMember[]> {
  const scope = scopeSchema.safeParse(current).data;
  if (!scope) throw new Error("company_members_invalid_input");
  const actor = await getVerifiedUser(client);
  if (!actor || actor.id !== scope.userId)
    throw new Error("company_members_auth_required");

  const query = client
    .from("memberships")
    .select("company_id,user_id,role")
    .eq("company_id", scope.companyId)
    .order("role", { ascending: true })
    .order("user_id", { ascending: true });
  if (scope.role !== "owner") query.eq("user_id", actor.id);

  const { data, error } = await query;
  const rows = rowsSchema.safeParse(data).data;
  if (error || !rows) throw new Error("company_members_unavailable");
  const members = new Map<string, CompanyMember>();
  for (const member of rows) {
    if (
      member.company_id !== scope.companyId ||
      members.has(member.user_id) ||
      (scope.role !== "owner" && member.user_id !== actor.id)
    )
      throw new Error("company_members_unavailable");
    members.set(member.user_id, { userId: member.user_id, role: member.role });
  }
  if (members.get(actor.id)?.role !== scope.role)
    throw new Error("company_members_unavailable");
  return [...members.values()];
}
