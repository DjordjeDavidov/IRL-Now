export type ChatKind = "dm" | "community" | "plan" | "smart";
export const chatIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const maxChatMessageLength = 4000;
export const chatPhotoLimit = 4 * 1024 * 1024;
export const chatPhotoTypes = "image/jpeg,image/png,image/webp";

export function chatHref(type: ChatKind, id: string) {
  return type === "plan" || type === "smart" ? `/chats/${type}/${id}` : `/chats/${id}`;
}

export function sharedPlanId(text: string) {
  const id = text.trim().match(/^\/activity\/([^/?#]+)$/)?.[1];
  return id && chatIdPattern.test(id) ? id : null;
}

export function normalizeSharedPlanLink(text: string, origin: string) {
  if (!/^https?:\/\/[^\s]+$/i.test(text)) return text;
  try {
    const url = new URL(text);
    const id = url.origin === origin && !url.username && !url.password ? sharedPlanId(url.pathname) : null;
    return id ? `/activity/${id}` : text;
  } catch {
    return text;
  }
}

export type ChatItem = {
  id: string;
  type: ChatKind;
  title: string;
  avatar: string | null;
  lastMessage: string | null;
  lastMessageAt: Date | null;
  unreadCount: number;
  metadata?: { username?: string; memberCount?: number };
};
