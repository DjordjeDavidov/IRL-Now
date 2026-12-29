import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { visiblePostWhere } from "@/server/content-access";
import { activityIdPattern } from "@/server/plan-queries";
import { readPrivatePostPhoto } from "@/server/post-media";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const unavailable = () => new Response(null, { status: 404, headers });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!activityIdPattern.test(id)) return unavailable();

  try {
    const viewer = await getSessionUserId();
    if (!viewer) return unavailable();
    const post = await prisma.posts.findFirst({
      where: visiblePostWhere(viewer, { id, image_url: `/api/posts/${id}/image` }),
      select: { image_path: true, post_type: true },
    });
    if (!post?.image_path) return unavailable();
    if (post.post_type === "MOMENT_POST") {
      const { readSocialPhoto } = await import("@/server/social-media");
      const body = await readSocialPhoto("moments", id, post.image_path);
      return body ? new Response(body, { headers: { ...headers, "Content-Type": "image/webp" } }) : unavailable();
    }
    const photo = await readPrivatePostPhoto(id, post.image_path);
    if (!photo) return unavailable();
    return new Response(photo.body, { headers: { ...headers, "Content-Type": photo.contentType } });
  } catch {
    return unavailable();
  }
}
