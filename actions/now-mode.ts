"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { chatIdPattern } from "@/lib/chat";
import { areaName, availabilityEnd, canFit, cityName, nowModes, nowSettings, overlap } from "@/lib/now-mode";
import { prisma } from "@/lib/prisma";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { lockChatSend, readChatSend, type ChatSend } from "@/server/chat-access";
import { nowChatWhere, nowGroupAudience } from "@/server/now-access";
import { nowWeather } from "@/server/now-context";
import { availabilityCatalog, hasNowMode, readInterestIds } from "@/server/now-interests";
import { groupSlot, loadNowPool, lockNowState, reconcileNow } from "@/server/now-match";
import { lockUserCommitment } from "@/server/now-commitments";

const unavailable = "This Smart Invite is unavailable.";
const preferences = z.object({ mode: z.enum(nowModes), city: z.string().max(90), area: z.string().max(80),
  travel: z.coerce.number().int().min(0).max(20), setting: z.enum(nowSettings) });

export async function getNowAvailabilityCatalog() {
  const viewer = await getCurrentUserOrRedirect();
  if (!viewer.profile?.full_name || !await hasNowMode()) return null;
  return (await availabilityCatalog(viewer.id)).catalog;
}

async function refreshNow(groupId?: string, rematch = true) {
  if (rematch) await reconcileNow(true).catch(() => 0);
  revalidatePath("/now");
  revalidatePath("/activity");
  revalidatePath("/chats");
  if (groupId) revalidatePath(`/chats/smart/${groupId}`);
}

export async function setNowAvailability(form: FormData): Promise<{ ok: boolean; message: string }> {
  const viewer = await getCurrentUserOrRedirect();
  const now = Date.now();
  const operation = form.get("operation");
  try {
    if (!viewer.profile?.full_name || !await hasNowMode()) return { ok: false, message: "Availability is unavailable for this account." };
    if (operation === "stop" || operation === "extend") {
      const updated = await prisma.$transaction(async (tx) => {
        await lockNowState(tx);
        const current = await tx.now_availability.findUnique({ where: { user_id: viewer.id }, select: { expires_at: true } });
        if (!current || current.expires_at.getTime() <= now) return false;
        if (operation === "stop") {
          await tx.now_availability.update({ where: { user_id: viewer.id }, data: { expires_at: new Date(now), updated_at: new Date(now) } });
          await tx.now_group_members.updateMany({ where: { user_id: viewer.id, state: "INVITED" }, data: { state: "EXPIRED" } });
        } else {
          const expires = Math.max(current.expires_at.getTime(), Math.min(current.expires_at.getTime() + 3600000, now + 21600000));
          if (expires === current.expires_at.getTime()) return "limit" as const;
          await tx.now_availability.update({ where: { user_id: viewer.id }, data: { expires_at: new Date(expires), evaluated_at: null } });
        }
        return true;
      });
      if (!updated) return { ok: false, message: "Your availability has already expired." };
      if (updated === "limit") return { ok: false, message: "Availability already extends past the six-hour extension limit." };
      await refreshNow();
      revalidatePath("/home");
      return { ok: true, message: operation === "stop" ? "Availability stopped. Accepted groups remain in your plans." : "Availability extended, up to six hours from now." };
    }
    if (operation !== "activate") return { ok: false, message: "Choose an availability action." };
    const parsed = preferences.safeParse(Object.fromEntries(form));
    const until = availabilityEnd(now, String(form.get("duration")), String(form.get("custom")));
    const interests = readInterestIds(form.getAll("now_interest"), 20);
    const all = form.get("use_profile") === "yes";
    if (!parsed.success || !until || until - now < 10 * 60_000 || !interests || (!all && !interests.length)) {
      return { ok: false, message: "Choose a duration and at least one interest, or use your profile interests." };
    }
    const { mode, city, area, travel, setting } = parsed.data;
    if (mode !== "ONLINE" && (!cityName(city) || (area && !areaName(city, area)))) {
      return { ok: false, message: "Choose a supported city and, optionally, an approximate area." };
    }
    if (interests.length && await prisma.interests.count({ where: { id: { in: interests } } }) !== interests.length) {
      return { ok: false, message: "Choose interests from the catalog." };
    }
    const data = { expires_at: new Date(until), updated_at: new Date(now), evaluated_at: null, mode,
      city: mode === "ONLINE" ? "" : city, area: mode === "ONLINE" ? "" : area || "center", setting, travel_km: travel,
      free_only: form.get("free_only") === "yes", use_profile: all, interest_ids: interests };
    await prisma.$transaction(async (tx) => {
      await lockNowState(tx);
      await tx.now_availability.upsert({ where: { user_id: viewer.id }, create: { ...data, user_id: viewer.id }, update: data });
      const [user] = await loadNowPool(tx, new Date(now), viewer.id);
      if (user) {
        const pending = await tx.now_group_members.findMany({ where: { user_id: viewer.id, state: "INVITED" }, select: { group_id: true, group: true } });
        const invalid = pending.filter(({ group }) => !canFit(user, groupSlot(group), now, null)).map(({ group_id }) => group_id);
        if (invalid.length) await tx.now_group_members.updateMany({ where: { user_id: viewer.id, group_id: { in: invalid }, state: "INVITED" }, data: { state: "EXPIRED" } });
      }
    });
    await refreshNow();
    revalidatePath("/home");
    return { ok: true, message: "You’re available. You can keep using the app while we look for matches." };
  } catch {
    return { ok: false, message: "Could not save your availability. Try again." };
  }
}

export async function respondToNowGroup(form: FormData): Promise<{ ok: boolean; message: string }> {
  const viewer = await getCurrentUserOrRedirect();
  const id = String(form.get("group") ?? "");
  const operation = form.get("operation");
  if (!viewer.profile?.full_name || !chatIdPattern.test(id)) return { ok: false, message: unavailable };
  try {
    if (!await hasNowMode()) return { ok: false, message: unavailable };
    const weather = operation === "accept" ? await nowWeather() : {};
    const result = await prisma.$transaction(async (tx) => {
      await lockNowState(tx);
      const now = new Date();
      const own = await tx.now_group_members.findUnique({ where: { group_id_user_id: { group_id: id, user_id: viewer.id } },
        select: { state: true, offered_until: true } });
      if (!own) return { ok: false, message: unavailable };
      const group = await tx.now_groups.findUnique({ where: { id }, select: {
        interest_id: true, interest_key: true, mode: true, city: true, area: true, setting: true, starts_at: true, ends_at: true, capacity: true,
        status: true, decision: true, chat_opened_at: true, interest: { select: { name: true } },
        members: { where: { state: "ACCEPTED" }, select: { user_id: true, user: { select: { status: true } } } },
      } });
      if (!group) return { ok: false, message: unavailable };
      const memberKey = { group_id_user_id: { group_id: id, user_id: viewer.id } };
      const accepted = group.members.filter((member) => member.user.status === "ACTIVE");
      if (operation === "skip" && own.state === "INVITED") {
        await tx.now_group_members.update({ where: memberKey, data: { state: "DECLINED" } });
        return { ok: true, message: "Invitation skipped. Your availability is still on." };
      }
      if (operation === "leave" && own.state === "ACCEPTED") {
        await tx.now_group_members.update({ where: memberKey, data: { state: "LEFT", catch_up: Prisma.DbNull } });
        if (accepted.length === 1 && (group.chat_opened_at || group.status === "CLOSED" || group.status === "STARTED")) {
          await tx.now_groups.update({ where: { id }, data: { status: "CANCELLED" } });
        }
        return { ok: true, message: "You left the group. If available, you can receive new matches." };
      }
      if (!await tx.now_groups.count({ where: { id, AND: [nowGroupAudience(viewer.id)] } })) return { ok: false, message: unavailable };
      if (operation === "accept") {
        if (own.state === "ACCEPTED") return { ok: true, message: "You already accepted this invitation." };
        if (own.state !== "INVITED" || own.offered_until <= now || group.starts_at <= now || group.status !== "RECRUITING") {
          return { ok: false, message: "This invitation has expired or recruitment has closed." };
        }
        if (accepted.length >= group.capacity) return { ok: false, message: "This group is full." };
        await lockUserCommitment(tx, viewer.id);
        const [user] = await loadNowPool(tx, now, viewer.id);
        const slot = groupSlot(group);
        if (!user) return { ok: false, message: "Go available to accept Smart Invites." };
        if (user.commitments.some((commitment) => overlap(commitment, slot))) return { ok: false, message: "This overlaps an accepted commitment. Leave it before accepting this invite." };
        if (!canFit(user, slot, now.getTime(), weather[slot.city] ?? null)) return { ok: false, message: "This plan no longer fits your availability or preferences." };
        const count = accepted.length + 1;
        const catchUp = { interest: group.interest.name, start: group.starts_at.toISOString(), setting: group.setting, decision: group.decision,
          mode: group.mode, area: group.mode === "ONLINE" ? null : areaName(group.city, group.area),
          accepted: count, remaining: group.capacity - count };
        await tx.now_group_members.update({ where: memberKey, data: { state: "ACCEPTED", accepted_at: now, last_read_at: now, catch_up: catchUp } });
        if (count >= 2 && !group.chat_opened_at) await tx.now_groups.update({ where: { id }, data: { chat_opened_at: now } });
        await tx.now_group_members.updateMany({ where: { user_id: viewer.id, state: "INVITED", group_id: { not: id }, group: { is: {
          starts_at: { lt: group.ends_at }, ends_at: { gt: group.starts_at },
        } } }, data: { state: "DECLINED" } });
        return { ok: true, message: count < 2 ? "Accepted. Chat opens when another person accepts." : "Accepted. The group chat is open." };
      }
      if (own.state !== "ACCEPTED" || group.ends_at <= now || group.status === "CANCELLED" || group.status === "ENDED") return { ok: false, message: unavailable };
      if (operation === "pin" && group.chat_opened_at) {
        const decision = String(form.get("decision") ?? "").trim();
        if (decision.length > 500) return { ok: false, message: "Keep the pinned decision under 500 characters." };
        await tx.now_groups.update({ where: { id }, data: { decision: decision || null } });
        return { ok: true, message: decision ? "Group decision pinned." : "Group decision cleared." };
      }
      if (form.get("confirmed") !== "yes") return { ok: false, message: "Confirm the group change." };
      if (operation === "start" || operation === "close") {
        if (accepted.length < 2 || !group.chat_opened_at || (group.status !== "RECRUITING" && !(operation === "start" && group.status === "CLOSED"))) {
          return { ok: false, message: "Two accepted members are needed to start or close recruitment." };
        }
        await tx.now_groups.update({ where: { id }, data: { status: operation === "start" ? "STARTED" : "CLOSED" } });
        await tx.now_group_members.updateMany({ where: { group_id: id, state: "INVITED" }, data: { state: "EXPIRED" } });
        return { ok: true, message: operation === "start" ? "Activity started. Recruitment is closed and chat stays open." : "Recruitment closed. Chat stays open." };
      }
      if (operation === "end" || operation === "cancel") {
        await tx.now_groups.update({ where: { id }, data: { status: operation === "end" ? "ENDED" : "CANCELLED" } });
        await tx.now_group_members.updateMany({ where: { group_id: id, state: "INVITED" }, data: { state: "EXPIRED" } });
        return { ok: true, message: operation === "end" ? "Activity ended." : "Group cancelled." };
      }
      return { ok: false, message: unavailable };
    }, { timeout: 15000 });
    if (result.ok) await refreshNow(id, operation !== "pin");
    return result;
  } catch {
    return { ok: false, message: "Could not update this group. Try again." };
  }
}

export async function sendNowGroupMessage(form: FormData): Promise<ChatSend> {
  const viewer = await getCurrentUserOrRedirect();
  const input = readChatSend(form, "smartId");
  if (!input || input.reply || !viewer.profile?.full_name) return { ok: false, message: "Enter a message for this group." };
  try {
    if (!await hasNowMode()) return { ok: false, message: unavailable };
    const result = await prisma.$transaction(async (tx): Promise<ChatSend> => {
      await lockNowState(tx);
      await lockChatSend(tx, input.id);
      const group = await tx.now_groups.findFirst({ where: { id: input.chatId, AND: [nowChatWhere(viewer.id)] }, select: { status: true, ends_at: true } });
      if (!group) return { ok: false, message: unavailable };
      const prior = await tx.now_group_messages.findUnique({ where: { id: input.id }, select: { group_id: true, sender_id: true } });
      if (prior) return prior.sender_id === viewer.id && prior.group_id === input.chatId ? { ok: true } : { ok: false, message: unavailable };
      if (group.ends_at <= new Date() || ["ENDED", "CANCELLED"].includes(group.status)) return { ok: false, message: "This group conversation is read-only." };
      await tx.now_group_messages.create({ data: { id: input.id, group_id: input.chatId, sender_id: viewer.id, body: input.message }, select: { id: true } });
      return { ok: true };
    });
    if (result.ok) await refreshNow(input.chatId, false);
    return result;
  } catch {
    return { ok: false, message: "Could not confirm delivery. Your draft is still here." };
  }
}

