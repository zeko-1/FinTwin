import { z } from "zod";

const emailField = z.tuple([z.email().max(254)]);
const signInPasswordField = z.tuple([z.string().min(1).max(1024)]);
const confirmationField = z.tuple([z.string().max(72)]);
const utf8 = new TextEncoder();
const signUpPasswordField = z.tuple([
  z
    .string()
    .max(72)
    .refine(
      (password) =>
        !/[\uD800-\uDFFF]/u.test(password) &&
        [...password].length >= 8 &&
        // Supabase Auth checks the bcrypt limit in UTF-8 bytes.
        utf8.encode(password).byteLength <= 72,
    ),
]);

type CredentialStatus =
  "invalid-email" | "invalid-password" | "password-mismatch";
type CredentialResult =
  | { success: true; email: string; password: string }
  | { success: false; status: CredentialStatus };

function parseCredentials(
  form: FormData,
  passwordField: z.ZodType<[string]>,
): CredentialResult {
  const email = emailField.safeParse(form.getAll("email"));
  if (!email.success) return { success: false, status: "invalid-email" };
  const password = passwordField.safeParse(form.getAll("password"));
  if (!password.success) return { success: false, status: "invalid-password" };
  return { success: true, email: email.data[0], password: password.data[0] };
}

export function parseSignInCredentials(form: FormData): CredentialResult {
  return parseCredentials(form, signInPasswordField);
}

export function parseSignUpCredentials(form: FormData): CredentialResult {
  const credentials = parseCredentials(form, signUpPasswordField);
  if (!credentials.success) return credentials;

  const confirmation = confirmationField.safeParse(
    form.getAll("confirmPassword"),
  );
  if (!confirmation.success || confirmation.data[0] !== credentials.password)
    return { success: false, status: "password-mismatch" };
  return credentials;
}
