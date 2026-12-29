import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { publicBusinessWhere } from "@/server/business";
import { activityIdPattern } from "@/server/plan-queries";
import { readSocialPhoto } from "@/server/social-media";
import { hasSocialFeed } from "@/server/social-schema";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const missing = () => new Response(null, { status: 404, headers });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!activityIdPattern.test(id)) return missing();
  try {
    const viewer = await getSessionUserId();
    if (!await hasSocialFeed()) return missing();
    const update = await prisma.business_updates.findFirst({ where: { id, business: { is: publicBusinessWhere(viewer ?? undefined) } },
      select: { image_path: true } });
    const image = update?.image_path && await readSocialPhoto("business-updates", id, update.image_path);
    return image ? new Response(image, { headers: { ...headers, "Content-Type": "image/webp" } }) : missing();
  } catch {
    return missing();
  }
}
