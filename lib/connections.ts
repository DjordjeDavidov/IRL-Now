export const connectionOperations = ["request", "accept", "decline", "cancel", "remove"] as const;
export type ConnectionOperation = (typeof connectionOperations)[number];
export type ConnectionState = "none" | "received" | "sent" | "connected";

export function connectionPair(viewerId: string, targetId: string) {
  const [user_low_id, user_high_id] = [viewerId.toLowerCase(), targetId.toLowerCase()].sort();
  return { user_low_id, user_high_id };
}

export function connectionState(viewerId: string, row: { requester_id: string; accepted_at: Date | null } | null): ConnectionState {
  if (!row) return "none";
  if (row.accepted_at) return "connected";
  return row.requester_id === viewerId ? "sent" : "received";
}

export const allowedConnectionState: Record<ConnectionOperation, ConnectionState> = {
  request: "none", accept: "received", decline: "received", cancel: "sent", remove: "connected",
};
