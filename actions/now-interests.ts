"use server";

import { prisma } from "@/lib/prisma";
import { normalizeInterest } from "@/lib/now-mode";
import { getCurrentUserOrRedirect } from "@/server/auth";
import { hasNowMode, interestCatalog, interestSuggestion } from "@/server/now-interests";

export async function suggestNowInterest(raw: string): Promise<string> {
  const viewer = await getCurrentUserOrRedirect();
  const proposal = typeof raw === "string" && raw.length <= 160 ? interestSuggestion(raw) : null;
  if (!proposal) return "Enter a short interest name without links or contact details.";
  try {
    if (!await hasNowMode()) return "Interest suggestions are temporarily unavailable.";
    const catalog = await interestCatalog();
    if (catalog.some((interest) => [interest.name, interest.key, ...interest.aliases].some((value) => normalizeInterest(value) === proposal.normalized))) {
      return "This interest already exists in the catalog.";
    }
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`now-interest:${viewer.id}`}))`;
      if (await tx.now_interest_suggestions.count({ where: { proposed_by: viewer.id, proposed_at: { gte: new Date(Date.now() - 86400000) } } }) >= 4) {
        return "You can suggest more interests tomorrow.";
      }
      const { count } = await tx.now_interest_suggestions.createMany({ data: { ...proposal, proposed_by: viewer.id }, skipDuplicates: true });
      return count ? "Suggestion sent for review." : "That interest has already been suggested.";
    });
  } catch {
    return "Could not save the suggestion. Try again.";
  }
}
