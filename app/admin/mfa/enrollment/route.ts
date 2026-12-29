import { NextResponse } from "next/server";
import { z } from "zod";
import { adminSameOrigin, authorized, staffAuthentication } from "@/server/admin/access";
import { startTotpEnrollment } from "@/server/admin/mfa";

const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" };
const requestSchema = z.object({ mode: z.enum(["initial", "backup"]) });

export async function POST(request: Request) {
  if (!await adminSameOrigin()) return NextResponse.json({ error: "Enrollment is unavailable." }, { headers, status: 403 });
  const proof = await staffAuthentication();
  if (!proof) return NextResponse.json({ error: "Sign in to enroll an authenticator." }, { headers, status: 401 });
  const input = requestSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "Choose an enrollment mode." }, { headers, status: 400 });
  const mode = input.data.mode;
  if (mode === "backup" ? !authorized(proof, "security.self", true) : !proof.initialSetup) {
    return NextResponse.json({ error: "Verify your staff sign-in before adding an authenticator." }, { headers, status: 403 });
  }
  try {
    const enrollment = await startTotpEnrollment(proof, mode);
    if (!enrollment) return NextResponse.json({ error: "Could not start enrollment. Wait a few seconds and try again." }, { headers, status: 409 });
    return new Response(new Uint8Array(enrollment.qr), { headers: {
      ...headers, "Content-Type": "image/png", "X-IRL-Enrollment": enrollment.factorId,
      "Content-Security-Policy": "default-src 'none'; sandbox",
    } });
  } catch {
    return NextResponse.json({ error: "Enrollment is temporarily unavailable." }, { headers, status: 503 });
  }
}
