import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/lib/db/prisma";
import {
  PENDING_GOOGLE_COOKIE,
  verifyPendingGoogleToken,
} from "@/lib/auth/pending-google";
import { CompleteGoogleForm } from "./CompleteGoogleForm";

export const dynamic = "force-dynamic";

export default async function CompleteGoogleRegistrationPage() {
  const cookieStore = await cookies();
  const pending = verifyPendingGoogleToken(
    cookieStore.get(PENDING_GOOGLE_COOKIE)?.value
  );

  if (!pending) {
    redirect("/register");
  }

  // If the account already has a password set (e.g. completed in another tab),
  // send the user to login rather than showing password setup again.
  const existingUser = await db.user.findFirst({
    where: { email: pending.email },
    select: { password_hash: true },
  });
  if (existingUser?.password_hash) {
    redirect("/login");
  }

  return (
    <CompleteGoogleForm
      email={pending.email}
      name={pending.name}
      callbackUrl={pending.callbackUrl}
    />
  );
}

