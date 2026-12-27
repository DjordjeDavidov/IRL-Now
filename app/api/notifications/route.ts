import { NextResponse } from "next/server";
import { chatIdPattern } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { visibleNotificationWhere } from "@/server/content-access";

export async function POST(request: Request) {
  const viewer = await getSessionUserId();
  if (!viewer) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { action, notificationId } = await request.json().catch(() => null) ?? {};
  if (action !== "markAllRead" && ((action !== "markRead" && action !== "dismiss") ||
      typeof notificationId !== "string" || !chatIdPattern.test(notificationId))) {
    return NextResponse.json({ error: "Invalid notification request." }, { status: 400 });
  }
  const visible = visibleNotificationWhere(viewer);
  try {
    if (action === "markAllRead") {
      await prisma.notifications.updateMany({ where: { ...visible, read: false }, data: { read: true } });
    } else {
      const where = { ...visible, id: notificationId };
      const result = action === "dismiss" ? await prisma.notifications.deleteMany({ where })
        : await prisma.notifications.updateMany({ where, data: { read: true } });
      if (!result.count) return NextResponse.json({ error: "Notification unavailable." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Unable to update notifications." }, { status: 503 });
  }
}
