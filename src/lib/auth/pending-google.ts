import jwt from "jsonwebtoken";
import type { NextResponse } from "next/server";
import { safeLandingPath } from "@/lib/referral/cookie";

export const PENDING_GOOGLE_COOKIE = "pending_google_reg";
const PENDING_GOOGLE_TTL_SECONDS = 15 * 60; // 15 minutes
const IS_PROD = process.env.NODE_ENV === "production";

export interface PendingGooglePayload {
  email: string;
  name: string;
  avatar: string | null;
  callbackUrl: string;
}

interface PendingGoogleJwt extends PendingGooglePayload {
  purpose: "GOOGLE_PASSWORD_SETUP";
}

function getPendingGoogleSecret(): string {
  return (
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "zellora@2026"
  );
}

export function signPendingGoogleToken(payload: PendingGooglePayload): string {
  const tokenPayload: PendingGoogleJwt = {
    purpose: "GOOGLE_PASSWORD_SETUP",
    email: payload.email.toLowerCase().trim(),
    name: payload.name.trim(),
    avatar: payload.avatar,
    callbackUrl: safeLandingPath(payload.callbackUrl),
  };

  return jwt.sign(tokenPayload, getPendingGoogleSecret(), {
    expiresIn: PENDING_GOOGLE_TTL_SECONDS,
  });
}

export function verifyPendingGoogleToken(token: string | undefined): PendingGooglePayload | null {
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, getPendingGoogleSecret()) as jwt.JwtPayload &
      Partial<PendingGoogleJwt>;
    if (decoded.purpose !== "GOOGLE_PASSWORD_SETUP" || !decoded.email) {
      return null;
    }
    return {
      email: String(decoded.email).toLowerCase().trim(),
      name: String(decoded.name || decoded.email.split("@")[0]).trim(),
      avatar: typeof decoded.avatar === "string" ? decoded.avatar : null,
      callbackUrl: safeLandingPath(
        typeof decoded.callbackUrl === "string" ? decoded.callbackUrl : "/"
      ),
    };
  } catch {
    return null;
  }
}

export function pendingGoogleCookieOptions(maxAge = PENDING_GOOGLE_TTL_SECONDS) {
  return {
    httpOnly: true,
    secure: IS_PROD,
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}

export function clearPendingGoogleCookie<T>(response: NextResponse<T>): NextResponse<T> {
  response.cookies.set(PENDING_GOOGLE_COOKIE, "", {
    ...pendingGoogleCookieOptions(0),
    expires: new Date(0),
  });
  return response;
}
