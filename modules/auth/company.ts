import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  companySchema,
  membershipSchema,
  type Company,
  type Membership,
} from "@/modules/schemas";
import { getVerifiedUser } from "./identity";

const uuidSchema = z.guid().transform((id) => id.toLowerCase());

export const companyNameSchema = z
  .string()
  .trim()
  .pipe(companySchema.shape.name)
  .refine((name) => !name.includes("\u0000") && !/[\uD800-\uDFFF]/u.test(name));

const membershipRows = z.array(
  z.strictObject({
    company_id: uuidSchema,
    user_id: uuidSchema,
    role: membershipSchema.shape.role,
    companies: z.strictObject({
      id: uuidSchema,
      name: companySchema.shape.name,
      created_by: uuidSchema.nullable(),
      created_at: companySchema.shape.createdAt,
    }),
  }),
);

export type CompanyMembership = { company: Company; membership: Membership };

async function requireUser(client: SupabaseClient) {
  const user = await getVerifiedUser(client);
  if (!user) throw new Error("company_auth_required");
  return user;
}

export async function listCompanies(
  client: SupabaseClient,
  companyId?: string,
): Promise<CompanyMembership[]> {
  const selected = uuidSchema.optional().safeParse(companyId);
  if (!selected.success) throw new Error("company_invalid_input");
  const user = await requireUser(client);
  const query = client
    .from("memberships")
    .select(
      "company_id,user_id,role,companies!inner(id,name,created_by,created_at)",
    )
    .eq("user_id", user.id)
    .order("created_at", { ascending: true })
    .order("company_id", { ascending: true });
  if (selected.data !== undefined) query.eq("company_id", selected.data);

  const { data, error } = await query;
  const rows = membershipRows.safeParse(data);
  if (error || !rows.success) throw new Error("company_unavailable");
  return rows.data.map(({ companies, company_id, user_id, role }) => {
    if (
      company_id !== companies.id ||
      user_id !== user.id ||
      (selected.data !== undefined && selected.data !== company_id)
    )
      throw new Error("company_unavailable");
    return {
      company: {
        id: companies.id,
        name: companies.name,
        createdBy: companies.created_by,
        createdAt: companies.created_at,
      },
      membership: { companyId: company_id, userId: user_id, role },
    };
  });
}

export async function createCompany(
  client: SupabaseClient,
  name: unknown,
): Promise<string> {
  const input = companyNameSchema.safeParse(name);
  if (!input.success) throw new Error("company_invalid_input");
  await requireUser(client);

  const { data, error } = await client.rpc("create_company", {
    name: input.data,
  });
  const id = uuidSchema.safeParse(data);
  if (error || !id.success) throw new Error("company_unavailable");
  return id.data;
}
