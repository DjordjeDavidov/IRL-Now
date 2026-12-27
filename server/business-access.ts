import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { availableUserWhere } from "@/server/content-access";

export async function hasBusinessAccessTables() {
  const [row] = await prisma.$queryRaw<{ ready: boolean }[]>`
    SELECT to_regclass('public.business_access') IS NOT NULL
      AND to_regclass('public.business_notification_preferences') IS NOT NULL AS ready
  `;
  return row.ready;
}

export function managedBusinessWhere(userId: string, roles: boolean, id?: string): Prisma.business_profilesWhereInput {
  return {
    ...(id && { id }),
    owner: { is: availableUserWhere(userId) },
    OR: [
      { owner_id: userId },
      ...(roles ? [{ access: { some: { user_id: userId, role: "MANAGER", accepted_at: { not: null }, member: { is: { status: "ACTIVE" as const } } } } }] : []),
    ],
  };
}

export function businessInviterWhere(ownerId: string) {
  return { owner_id: ownerId, owner: { is: { status: "ACTIVE" as const } } };
}

export function withinBusiness<T>(businessId: string, operation: (tx: Prisma.TransactionClient) => Promise<T>) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM public.business_profiles WHERE id = ${businessId}::uuid FOR UPDATE`;
    return operation(tx);
  });
}

export async function getBusinessAccess(viewerId: string, businessId: string) {
  if (!await hasBusinessAccessTables()) return [];
  return prisma.business_access.findMany({
    where: { business_id: businessId, business: { is: businessInviterWhere(viewerId) } },
    select: { user_id: true, role: true, accepted_at: true, issued_at: true, member: { select: { username: true } } },
    orderBy: { issued_at: "desc" },
  });
}

export function getBusinessInvites(viewerId: string) {
  return prisma.business_access.findMany({
    where: {
      user_id: viewerId, accepted_at: null,
      business: { is: { owner: { is: availableUserWhere(viewerId) } } },
    },
    select: { business_id: true, role: true, business: { select: { name: true, owner_id: true } }, inviter_id: true },
    orderBy: { issued_at: "desc" },
  });
}

export async function sendBusinessInvite(ownerId: string, businessId: string, username: string, role: "MANAGER" | "OWNER") {
  return withinBusiness(businessId, async (tx) => {
    if (!await tx.business_profiles.count({ where: { id: businessId, ...businessInviterWhere(ownerId) } })) return false;
    const member = await tx.users.findFirst({
      where: { ...availableUserWhere(ownerId), username, id: { not: ownerId }, profiles: { isNot: null } },
      select: { id: true },
    });
    if (!member) return false;
    const inserted = await tx.business_access.createMany({
      data: { business_id: businessId, user_id: member.id, inviter_id: ownerId, role },
      skipDuplicates: true,
    });
    return inserted.count === 1;
  });
}

export async function respondToBusinessInvite(userId: string, businessId: string, accept: boolean) {
  return withinBusiness(businessId, async (tx) => {
    const invite = await tx.business_access.findFirst({
      where: { business_id: businessId, user_id: userId, accepted_at: null,
        member: { is: { status: "ACTIVE", profiles: { isNot: null } } } },
      select: { role: true, inviter_id: true },
    });
    if (!invite) return false;
    if (!accept) {
      await tx.business_access.delete({ where: { business_id_user_id: { business_id: businessId, user_id: userId } } });
      return true;
    }
    const currentOwner = await tx.business_profiles.findFirst({
      where: { id: businessId, owner_id: invite.inviter_id, owner: { is: availableUserWhere(userId) } },
      select: { id: true },
    });
    if (!currentOwner) return false;
    if (invite.role === "MANAGER") {
      await tx.business_access.update({
        where: { business_id_user_id: { business_id: businessId, user_id: userId } }, data: { accepted_at: new Date() },
      });
    } else if (invite.role === "OWNER" && userId !== invite.inviter_id) {
      await tx.business_profiles.update({
        where: { id: businessId, owner_id: invite.inviter_id },
        data: { owner: { connect: { id: userId, status: "ACTIVE", profiles: { isNot: null } } } },
        select: { id: true },
      });
      // Pending offers from the former owner no longer represent the current owner's consent.
      await tx.business_access.deleteMany({ where: { business_id: businessId, accepted_at: null } });
    } else {
      return false;
    }
    return true;
  });
}

export async function revokeBusinessAccess(ownerId: string, businessId: string, userId: string) {
  return withinBusiness(businessId, async (tx) => {
    const removed = await tx.business_access.deleteMany({
      where: { business_id: businessId, user_id: userId, business: { is: businessInviterWhere(ownerId) } },
    });
    return removed.count === 1;
  });
}
