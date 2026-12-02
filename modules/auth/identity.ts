import { z } from "zod";

type IdentityClient = {
  auth: {
    getUser: () => Promise<{ data: { user: unknown } | null; error: unknown }>;
  };
};

const userIdentity = z.object({
  id: z.guid().transform((id) => id.toLowerCase()),
});

export async function getVerifiedUser(client: IdentityClient) {
  try {
    const { data, error } = await client.auth.getUser();
    if (error !== null) return null;
    return userIdentity.safeParse(data?.user).data ?? null;
  } catch {
    return null;
  }
}
