import { publicUserSelect, publicProfileSelect } from "@/lib/user-projections";
import { handleRank, peopleSearchTerm } from "@/lib/people-search";
import { NextResponse } from "next/server";
import { availableUserWhere, upcomingActivityWhere, visibleCommunityWhere } from "@/server/content-access";
import { prisma } from "@/lib/prisma";
import { getSessionUserId } from "@/lib/session";

export async function GET(request: Request) {
  const userId = await getSessionUserId();

  if (!userId) {
    return NextResponse.json({ results: [] }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const term = peopleSearchTerm(searchParams.get("q") ?? "");
  const { handle, name, literal } = term;

  if (name.length < 2) {
    return NextResponse.json({ results: [] });
  }

  try {
    const visible = { ...availableUserWhere(userId), id: { not: userId }, profiles: { is: { profile_visibility: "PUBLIC" as const } } };
    const select = { ...publicUserSelect, profiles: { select: publicProfileSelect } } as const;
    const match = { contains: literal, mode: "insensitive" as const };
    const [exact, prefixes, otherUsers, communities, activities] = await Promise.all([
      prisma.users.findFirst({ where: { ...visible, username: { equals: name, mode: "insensitive" } }, select,
        orderBy: { username: "asc" } }),
      prisma.users.findMany({ where: { ...visible, username: { startsWith: literal, mode: "insensitive" } }, select,
        take: 5, orderBy: { username: "asc" } }),
      handle ? [] : prisma.users.findMany({
        where: { ...visible, OR: [{ username: match }, { profiles: { is: { full_name: match } } }] },
        select, take: 8, orderBy: { username: "asc" },
      }),
      handle ? [] : prisma.communities.findMany({
        where: {
          AND: [visibleCommunityWhere(userId)],
          OR: [
            {
              name: {
                contains: literal,
                mode: "insensitive",
              },
            },
            {
              description: {
                contains: literal,
                mode: "insensitive",
              },
            },
            {
              category: {
                contains: literal,
                mode: "insensitive",
              },
            },
            {
              custom_category: {
                contains: literal,
                mode: "insensitive",
              },
            },
          ],
        },
        include: {
          _count: {
            select: {
              community_members: true,
            },
          },
        },
        take: 4,
        orderBy: { created_at: "desc" },
      }),
      handle ? [] : prisma.activities.findMany({
        where: {
          ...upcomingActivityWhere(userId, new Date()),
          OR: [
            {
              title: {
                contains: literal,
                mode: "insensitive",
              },
            },
            {
              description: {
                contains: literal,
                mode: "insensitive",
              },
            },
            {
              location_text: {
                contains: literal,
                mode: "insensitive",
              },
            },
          ],
        },
        include: {
          _count: {
            select: {
              activity_participants: true,
            },
          },
        },
        take: 4,
        orderBy: { start_time: "asc" },
      }),
    ]);

    const users = [...new Map([...(exact ? [exact] : []), ...prefixes, ...otherUsers].map((person) => [person.id, person])).values()]
      .sort((a, b) => handleRank(b.username, name) - handleRank(a.username, name)).slice(0, 8);
    return NextResponse.json({
      results: [
        ...users.map((user) => ({
          id: `user-${user.id}`,
          type: "user",
          title: user.profiles?.full_name ?? user.username,
          subtitle: `@${user.username}`,
          imageUrl: user.profiles?.avatar_url ?? null,
          href: `/profile/${user.username}`,
        })),
        ...communities.map((community) => ({
          id: `community-${community.id}`,
          type: "community",
          title: community.name,
          subtitle: `${community._count.community_members} members`,
          imageUrl: community.cover_url ?? null,
          href: `/communities/${community.slug}`,
        })),
        ...activities.map((activity) => ({
          id: `activity-${activity.id}`,
          type: "activity",
          title: activity.title,
          subtitle: `${activity._count.activity_participants} going`,
          imageUrl: activity.image_url ?? null,
          href: `/activity/${activity.id}`,
        })),
      ],
    });
  } catch {
    return NextResponse.json({ error: "Search is unavailable right now." }, { status: 500 });
  }
}
