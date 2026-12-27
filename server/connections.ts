import "server-only";

import type { Prisma } from "@prisma/client";
import { allowedConnectionState, connectionPair, connectionState, type ConnectionOperation } from "@/lib/connections";
import { prisma } from "@/lib/prisma";
import { availableUserWhere, visibleProfileWhere } from "@/server/content-access";
import { hasConnectionTables } from "@/server/sprint-five";
import { hasConnectionNotificationTypes } from "@/server/chat-access";

function eligibleConnections(viewerId: string): Prisma.connectionsWhereInput {
  const peer = { ...availableUserWhere(viewerId), profiles: { isNot: null } };
  return { OR: [{ user_low_id: viewerId, high: peer }, { user_high_id: viewerId, low: peer }] };
}

export async function connectionCount(viewerId: string) {
  if (!await hasConnectionTables()) return null;
  return prisma.connections.count({ where: { ...eligibleConnections(viewerId), accepted_at: { not: null } } });
}

export async function profileConnection(viewerId: string, targetId: string) {
  if (!await hasConnectionTables()) return null;
  const row = await prisma.connections.findFirst({
    where: { ...connectionPair(viewerId, targetId), ...eligibleConnections(viewerId) },
    select: { requester_id: true, accepted_at: true },
  });
  return connectionState(viewerId, row);
}

export async function getConnectionStates(viewerId: string, targetIds: string[]) {
  if (!targetIds.length || !await hasConnectionTables()) return new Map();
  const rows = await prisma.connections.findMany({
    where: { AND: [eligibleConnections(viewerId), { OR: [{ user_low_id: { in: targetIds } }, { user_high_id: { in: targetIds } }] }] },
    select: { user_low_id: true, user_high_id: true, requester_id: true, accepted_at: true },
  });
  return new Map(rows.map((row) => [
    row.user_low_id === viewerId ? row.user_high_id : row.user_low_id, connectionState(viewerId, row),
  ]));
}

export async function getConnectionHub(viewerId: string, query: string) {
  if (!await hasConnectionTables()) return null;
  const rows = await prisma.connections.findMany({
    where: eligibleConnections(viewerId),
    select: { user_low_id: true, user_high_id: true, requester_id: true, accepted_at: true },
    orderBy: [{ requested_at: "desc" }, { user_low_id: "asc" }, { user_high_id: "asc" }],
  });
  const states = new Map(rows.map((row) => [
    row.user_low_id === viewerId ? row.user_high_id : row.user_low_id, connectionState(viewerId, row),
  ]));
  const people = await prisma.users.findMany({
    where: {
      ...availableUserWhere(viewerId), id: { not: viewerId }, profiles: { isNot: null },
      OR: [
        { id: { in: [...states.keys()] } },
        ...(query ? [{ AND: [visibleProfileWhere(viewerId), { OR: [
          { username: { contains: query, mode: "insensitive" as const } },
          { profiles: { full_name: { contains: query, mode: "insensitive" as const } } },
        ] }] }] : []),
      ],
    },
    select: {
      id: true, username: true,
      profiles: { select: { full_name: true, city: true, avatar_url: true, profile_visibility: true } },
      follows_follows_follower_idTousers: { where: { following_id: viewerId }, select: { follower_id: true }, take: 1 },
    },
    orderBy: { username: "asc" },
  });
  return people.map((person) => {
    const visible = person.profiles?.profile_visibility === "PUBLIC" || person.follows_follows_follower_idTousers.length > 0;
    return {
      id: person.id, username: person.username, name: (visible && person.profiles?.full_name) || person.username,
      city: visible ? person.profiles?.city : null, avatar: visible ? person.profiles?.avatar_url : null,
      visible, state: states.get(person.id) ?? "none" as const,
    };
  });
}

export async function changeConnection(viewerId: string, targetId: string, operation: ConnectionOperation) {
  targetId = targetId.toLowerCase();
  if (viewerId === targetId || !await hasConnectionTables()) return false;
  const pair = connectionPair(viewerId, targetId);
  return prisma.$transaction(async (tx) => {
    const key = `connection:${pair.user_low_id}:${pair.user_high_id}`;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${key}))`;
    const target = await tx.users.findFirst({
      where: { id: targetId, profiles: { isNot: null }, AND: [operation === "request" ? visibleProfileWhere(viewerId) : availableUserWhere(viewerId)] },
      select: { id: true },
    });
    if (!target) return false;
    const row = await tx.connections.findUnique({ where: { user_low_id_user_high_id: pair } });
    if (connectionState(viewerId, row) !== allowedConnectionState[operation]) return false;
    if (operation === "request") {
      await tx.connections.create({ data: { ...pair, requester_id: viewerId } });
    } else if (operation === "accept") {
      await tx.connections.update({ where: { user_low_id_user_high_id: pair }, data: { accepted_at: new Date() } });
    } else {
      await tx.connections.delete({ where: { user_low_id_user_high_id: pair } });
    }
    if ((operation === "request" || operation === "accept") && await hasConnectionNotificationTypes(tx)) {
      await tx.notifications.create({ data: {
        user_id: targetId, actor_id: viewerId,
        type: operation === "request" ? "CONNECTION_REQUESTED" : "CONNECTION_ACCEPTED",
        title: operation === "request" ? "New connection request" : "Connection request accepted",
      }, select: { id: true } });
    }
    return true;
  });
}
