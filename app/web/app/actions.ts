"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { WS_COOKIE } from "@/lib/session";

export async function signOutAction() {
  (await cookies()).delete(WS_COOKIE);
  await signOut({ redirectTo: "/login" });
}

export async function googleSignInAction(formData?: FormData) {
  const to = String(formData?.get("redirectTo") ?? "/");
  const redirectTo = to.startsWith("/") ? to : "/";
  try {
    await signIn("google", { redirectTo });
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?error=google");
    throw e;
  }
}

export async function devSignInAction(formData: FormData) {
  const email = String(formData.get("email") ?? "");
  try {
    await signIn("dev-email", { email, redirectTo: "/" });
  } catch (e) {
    if (e instanceof AuthError) redirect("/login?error=email");
    throw e;
  }
}
