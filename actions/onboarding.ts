"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@/lib/prisma-generated";
import {
  businessBasics, businessContact, businessSteps, isEligibleBirthday, onboardingIntent, personalIdentity, personalInterests,
  personalLocation, personalSteps, personalVisibility, type OnboardingDraft, type OnboardingIntent,
} from "@/lib/onboarding";
import { prisma } from "@/lib/prisma";
import type { FormState } from "@/lib/validation";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { confirmedBusinessLocation } from "@/server/business-location";
import { uploadBusinessPhoto, uploadBusinessProfilePhotos } from "@/server/business-media";
import { invalidateDiscoverMap } from "@/server/discover-map-invalidation";
import { checkCityInput } from "@/server/location-service";
import { hasOnboardingStorage, readOnboarding } from "@/server/onboarding";
import { hasBusinessTables } from "@/server/sprint-five";

const formError = (message: string): FormState => ({ message });
const text = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
type Checkpoint = { error?: string; age?: Date; draft?: OnboardingDraft };

const unavailable = "Onboarding is temporarily unavailable. Please try again.";
const stale = "This step changed in another tab. Refresh to resume at your saved step.";

export async function chooseOnboardingAction(_: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUserOrRedirect();
  if (user.profile?.full_name) redirect("/home");
  const parsed = onboardingIntent.safeParse(form.get("intent"));
  if (!parsed.success) return formError("Choose Personal or Business.");
  const intent = parsed.data;
  let destination = "/onboarding";
  try {
    if (!await hasOnboardingStorage()) return formError(unavailable);
    const state = await readOnboarding(user.id);
    if (intent === "BUSINESS" && !state?.business_completed_at && !await hasBusinessTables()) {
      return formError("Business onboarding is waiting for the database update. Try again later.");
    }
    if (state && intent !== state.intent) {
      const changed = await prisma.onboarding_states.updateMany({
        where: { user_id: user.id, version: state.version },
        data: { intent, step: 1, draft: {}, age_confirmed_at: null, version: { increment: 1 } },
      });
      if (!changed.count) return formError(stale);
    } else if (!state) {
      await prisma.onboarding_states.create({ data: { user_id: user.id, intent } });
    }
    if (intent === "BUSINESS" && state?.business_completed_at) destination = "/business/manage";
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return formError(stale);
    return formError(unavailable);
  }
  redirect(destination);
}

async function personalCheckpoint(userId: string, step: number, form: FormData, draft: OnboardingDraft, savedAge: boolean): Promise<Checkpoint> {
  if (step === 1) {
    if (savedAge && !text(form, "birthday")) return {};
    if (!isEligibleBirthday(text(form, "birthday"))) return { error: "Enter a valid date of birth. Personal onboarding is for people aged 18 or older." };
    return { age: new Date() };
  }
  if (step === 2) {
    const parsed = personalIdentity.safeParse({ name: text(form, "name"), username: text(form, "username") });
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    const { username } = parsed.data;
    const taken = await prisma.users.count({ where: { username, id: { not: userId } } });
    if (taken) return { error: "That username is already in use." };
    const avatar = await uploadBusinessPhoto(form.get("avatar"), userId, "avatar");
    return { draft: { ...draft, identity: parsed.data, avatar: avatar ?? draft.avatar } };
  }
  if (step === 3) {
    const parsed = personalInterests.safeParse([...new Set(form.getAll("interests"))]);
    if (!parsed.success || await prisma.interests.count({ where: { id: { in: parsed.data } } }) !== parsed.data.length) {
      return { error: "Choose up to 50 interests from the list." };
    }
    const favorites = form.get("favorite_fields") === "yes"
      ? (await import("@/server/now-interests")).readInterestIds(form.getAll("favorite_interest"), 12)
      : draft.favorites?.filter((id) => parsed.data.includes(id));
    if (favorites === null || favorites?.some((id) => !parsed.data.includes(id))) return { error: "Choose up to 12 favorites from your selected interests." };
    return { draft: { ...draft, interests: parsed.data, favorites } };
  }
  if (step === 4) {
    const parsed = personalLocation.safeParse({ city: text(form, "city"), country: text(form, "country") });
    if (!parsed.success || !checkCityInput(userId, parsed.data.city, parsed.data.country, form.get("cityReceipt"), draft.city)) {
      return { error: "Choose a city from the suggestions or leave it blank." };
    }
    return { draft: { ...draft, city: parsed.data } };
  }
  return {};
}

async function businessCheckpoint(userId: string, step: number, form: FormData, draft: OnboardingDraft): Promise<Checkpoint> {
  if (step === 1) {
    const parsed = businessBasics.safeParse({ name: text(form, "name"), category: text(form, "category"), description: text(form, "description") });
    if (!parsed.success) return { error: "Enter a business name, category and description." };
    const mediaId = randomUUID();
    const { logo, cover } = await uploadBusinessProfilePhotos(form, mediaId);
    if (!logo && !draft.logo) return { error: "Choose a logo for your business." };
    return { draft: { ...draft, business: parsed.data, logo: logo ?? draft.logo, cover: cover ?? draft.cover } };
  }
  if (step === 2) {
    const address = text(form, "address");
    const receipt = form.get("venueReceipt");
    if (!receipt && draft.venue?.address === address) return { draft };
    const venue = confirmedBusinessLocation(userId, address, receipt);
    if (!venue) return { error: "Select a complete public business address from the suggestions." };
    return { draft: { ...draft, venue } };
  }
  return {};
}

async function completePersonal(userId: string, version: number, draft: OnboardingDraft, form: FormData) {
  const privacy = personalVisibility.safeParse(form.get("visibility"));
  const { identity, interests, city, avatar } = draft;
  if (!privacy.success) return formError("Choose who can see your profile.");
  if (!identity || !interests || !city) return formError("Complete the earlier steps before finishing.");
  const favoriteTools = draft.favorites ? await import("@/server/now-interests") : null;
  const saveFavoriteFields = favoriteTools && await favoriteTools.hasNowMode();
  try {
    await prisma.$transaction(async (tx) => {
      const locked = await tx.onboarding_states.updateMany({
        where: { user_id: userId, version, intent: "PERSONAL", step: 5, age_confirmed_at: { not: null } },
        data: { draft: {}, version: { increment: 1 } },
      });
      if (!locked.count) throw new Error("Checkpoint changed.");
      await tx.users.update({
        where: { id: userId, status: "ACTIVE", profiles: { is: null } },
        data: {
          username: identity.username,
          profiles: { create: {
            full_name: identity.name, profile_visibility: privacy.data, city: city.city || null, country: city.country || null,
            avatar_url: avatar?.url, avatar_path: avatar?.path,
          } },
        }, select: { id: true },
      });
      // Respect any pre-existing selections on an incomplete account until this explicit save.
      await tx.user_interests.deleteMany({ where: { user_id: userId, interest_id: { notIn: interests } } });
      await tx.user_interests.createMany({ data: interests.map((interest_id) => ({ user_id: userId, interest_id })), skipDuplicates: true });
      if (saveFavoriteFields) await favoriteTools.saveFavorites(tx, userId, draft.favorites!.filter((id) => interests.includes(id)));
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return formError("Your username was just taken. Go back to Make it yours and choose another one.");
    }
    return formError("Could not finish your profile. Your earlier steps are saved.");
  }
  revalidatePath("/profile");
  revalidatePath("/home");
  revalidatePath("/explore");
  redirect("/onboarding/ready");
}

async function completeBusiness(userId: string, version: number, draft: OnboardingDraft, form: FormData) {
  const parsed = businessContact.safeParse({
    publicEmail: text(form, "publicEmail"), website: text(form, "website"), emailUpdates: form.get("emailUpdates") === "yes",
  });
  if (!parsed.success) return formError(parsed.error.issues[0].message);
  const { business, venue, logo, cover } = draft;
  if (!business || !venue || !logo) return formError("Complete your business information and public address first.");
  try {
    await prisma.$transaction(async (tx) => {
      const locked = await tx.onboarding_states.updateMany({
        where: { user_id: userId, version, intent: "BUSINESS", step: 3, business_completed_at: null },
        data: { draft: {}, business_completed_at: new Date(), version: { increment: 1 } },
      });
      if (!locked.count) throw new Error("Checkpoint changed.");
      const result = await tx.business_profiles.create({
        data: {
          ...business, ...venue, logo_url: logo.url, cover_url: cover?.url,
          public_contact: parsed.data.publicEmail, website_url: parsed.data.website || null,
          owner: { connect: { id: userId, status: "ACTIVE" } },
        },
        select: { id: true },
      });
      await tx.business_notification_preferences.create({
        data: { business_id: result.id, user_id: userId, email_updates: parsed.data.emailUpdates },
      });
    });
  } catch {
    return formError("Could not finish your business profile. Your earlier steps are saved.");
  }
  await invalidateDiscoverMap();
  revalidatePath("/explore");
  revalidatePath("/business/manage");
  redirect("/business/manage");
}

export async function saveOnboardingAction(intent: OnboardingIntent, step: number, version: number, _: FormState, form: FormData): Promise<FormState> {
  const user = await getCurrentUserOrRedirect();
  if (user.profile?.full_name) redirect("/home");
  const last = intent === "PERSONAL" ? personalSteps.length : businessSteps.length;
  let state;
  try {
    if (!await hasOnboardingStorage()) return formError(unavailable);
    state = await readOnboarding(user.id);
    if (!state || state.intent !== intent || state.version !== version || !Number.isInteger(step)
      || step < 1 || step > state.step || step > last) return formError(stale);
    if (intent === "BUSINESS" && (state.business_completed_at || !await hasBusinessTables())) return formError(unavailable);
    if (step !== last) {
      const checkpoint = intent === "PERSONAL" ? await personalCheckpoint(user.id, step, form, state.draft, Boolean(state.age_confirmed_at))
        : await businessCheckpoint(user.id, step, form, state.draft);
      if (checkpoint.error) return formError(checkpoint.error);
      const changed = await prisma.onboarding_states.updateMany({
        where: { user_id: user.id, version, intent },
        data: {
          step: Math.max(state.step, step + 1), version: { increment: 1 },
          draft: checkpoint.draft, age_confirmed_at: checkpoint.age,
        },
      });
      if (!changed.count) return formError(stale);
    }
  } catch {
    return formError("Could not save this step. Check any selected image and try again.");
  }
  if (step === last) return intent === "PERSONAL" ? completePersonal(user.id, version, state.draft, form)
    : completeBusiness(user.id, version, state.draft, form);
  redirect(`/onboarding?step=${step + 1}`);
}
