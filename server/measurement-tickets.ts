import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const ticketSchema = z.object({
  subject: z.uuid(), target: z.uuid(), action: z.enum(["profile", "event", "update", "active", "offer", "viewport"]),
  id: z.uuid(), issued: z.number().int(),
});
type Ticket = z.infer<typeof ticketSchema>;

function secret() {
  const value = process.env.IRL_ANALYTICS_SECRET ?? "";
  return value.length >= 32 ? value : null;
}

function digest(namespace: string, data: string) {
  const key = secret();
  return key ? createHmac("sha256", key).update(namespace).update("\0").update(data).digest() : null;
}

export function viewerMeasurementKey(account: string, scope: string) {
  return digest("viewer:" + scope, account)?.toString("hex") ?? null;
}

export function issueMeasurement(subject: string, target: string, action: Ticket["action"], now = new Date(), id: string = randomUUID()) {
  const data = Buffer.from(JSON.stringify({ subject, target, action, id, issued: now.getTime() })).toString("base64url");
  const mac = digest("ticket:1", data);
  return mac ? data + "." + mac.toString("base64url") : null;
}

export function readMeasurement(raw: string, subject: string, now = new Date()) {
  if (raw.length > 600) return null;
  const [data, signature, extra] = raw.split(".");
  if (!data || !signature || extra !== undefined) return null;
  const mac = digest("ticket:1", data);
  const bytes = Buffer.from(signature, "base64url");
  if (!mac || bytes.length !== mac.length || !timingSafeEqual(bytes, mac)) return null;
  try {
    const result = ticketSchema.safeParse(JSON.parse(Buffer.from(data, "base64url").toString("utf8")));
    if (!result.success || result.data.subject !== subject || now.getTime() < result.data.issued ||
      now.getTime() - result.data.issued > (result.data.action === "viewport" ? 8000 : 20 * 60_000)) return null;
    return result.data;
  } catch { return null; }
}
