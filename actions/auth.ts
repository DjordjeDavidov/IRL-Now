"use server";

import bcrypt from "bcrypt";
import { redirect } from "next/navigation";
import { isSupabaseAuthEnabled } from "@/lib/auth/config";
import { prisma } from "@/lib/prisma";
import { createSession, requireSessionConfiguration } from "@/lib/session";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { signedInDestination } from "@/server/onboarding";
import { FormState, fromZodError, loginSchema, passwordChangeSchema, registerSchema } from "@/lib/validation";

// A synthetic bcrypt hash keeps the missing-account path on the same work factor.
const DUMMY_HASH = "$2b$10$xHMK783AQlnwGKjks3JhrObL831sAYEjIY7MMkp8GfZ7LM9F4PjTG";
const INVALID_CREDENTIALS = "Unable to sign in with those credentials.";

export async function registerAction(_: FormState, formData: FormData): Promise<FormState> {
  if (isSupabaseAuthEnabled()) return { message: "Use the current registration form." };
  const parsed = registerSchema.safeParse({
    email: formData.get("email"),
    username: formData.get("username"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { email, username, password } = parsed.data;

  try {
    requireSessionConfiguration();
    const password_hash = await bcrypt.hash(password, 10);
    const user = await prisma.users.create({
      select: { id: true },
      data: {
        email: email.toLowerCase(),
        username: username.toLowerCase(),
        password_hash,
      },
    });

    await createSession(user.id, password_hash);
  } catch {
    return {
      message: "Something went wrong while creating your account.",
    };
  }

  redirect("/onboarding");
}

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const { email, password } = parsed.data;
  if (isSupabaseAuthEnabled()) {
    const { supabaseLogin } = await import("@/lib/auth/login");
    return supabaseLogin(email, password);
  }
  let destination: string;
  try {
    requireSessionConfiguration();
    const user = await prisma.users.findUnique({
      where: { email: email.toLowerCase(), status: "ACTIVE" },
      select: {
        id: true,
        password_hash: true,
        profiles: { select: { full_name: true } },
      },
    });
    const valid = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !valid) return { message: INVALID_CREDENTIALS };

    await createSession(user.id, user.password_hash);
    destination = await signedInDestination(user.id, user.profiles?.full_name);
  } catch {
    return { message: "Sign-in is temporarily unavailable." };
  }

  redirect(destination);
}

export async function changePasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = passwordChangeSchema.safeParse({
    current_password: formData.get("current_password"),
    new_password: formData.get("new_password"),
  });

  if (!parsed.success) {
    return fromZodError(parsed.error);
  }

  const currentUser = await getCurrentUserOrRedirect();
  if (isSupabaseAuthEnabled()) {
    const { verifiedSupabaseUser, endSupabaseSession } = await import("@/lib/auth/supabase-server");
    const { rejectOldAppTokens } = await import("@/lib/auth/identity");
    try {
      const verified = await verifiedSupabaseUser();
      if (!verified) return { message: "Unable to update your password." };
      const bound = await prisma.users.findUnique({
        where: { id: currentUser.id, supabase_auth_id: verified.user.id, status: "ACTIVE" }, select: { id: true },
      });
      if (!bound) return { message: "Unable to update your password." };
      const { error } = await verified.client.auth.updateUser({
        current_password: parsed.data.current_password, password: parsed.data.new_password,
      });
      if (error) return { message: "Unable to update your password. Check your current password or use recovery." };
      await rejectOldAppTokens(verified.user.id);
      const signOut = await verified.client.auth.signOut({ scope: "global" });
      if (!signOut.error) await rejectOldAppTokens(verified.user.id);
      await endSupabaseSession().catch(() => undefined);
    } catch { return { message: "Unable to update your password." }; }
    redirect("/login?notice=reset");
  }
  try {
    requireSessionConfiguration();
    const user = await prisma.users.findUnique({
      where: { id: currentUser.id, status: "ACTIVE" },
      select: { password_hash: true },
    });
    if (!user) return { message: "Unable to update your password." };

    const valid = await bcrypt.compare(parsed.data.current_password, user.password_hash);
    if (!valid) {
      return {
        message: "Current password is incorrect.",
        errors: { current_password: ["Current password is incorrect."] },
        success: false,
      };
    }

    const password_hash = await bcrypt.hash(parsed.data.new_password, 10);
    const updated = await prisma.users.updateMany({
      where: { id: currentUser.id, status: "ACTIVE", password_hash: user.password_hash },
      data: { password_hash },
    });
    if (updated.count !== 1) return { message: "Unable to update your password." };

    try {
      await createSession(currentUser.id, password_hash);
    } catch {
      return { message: "Your password was updated. Please log in again.", success: true };
    }
  } catch {
    return { message: "Unable to update your password." };
  }

  return { message: "Your password has been updated successfully.", success: true };
}
