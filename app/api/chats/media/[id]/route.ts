import { chatIdPattern } from "@/lib/chat";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";
import { directChatWhere } from "@/server/chat-access";
import { chatPhotoHref, loadChatPhoto } from "@/server/chat-media";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const unavailable = () => new Response(null, { status: 404, headers });

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!chatIdPattern.test(id)) return unavailable();
  try {
    const viewer = await getSessionUserId();
    if (!viewer) return unavailable();
    const message = await prisma.direct_messages.findFirst({
      where: { id, is_deleted: false, image_url: chatPhotoHref(id), direct_message_threads: { is: directChatWhere(viewer) } },
      select: { image_path: true },
    });
    const media = message?.image_path ? await loadChatPhoto(id, message.image_path) : null;
    return media ? new Response(media.photo, { headers: { ...headers, "Content-Type": media.type } }) : unavailable();
  } catch {
    return unavailable();
  }
}
