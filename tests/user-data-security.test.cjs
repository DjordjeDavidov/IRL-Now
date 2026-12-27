const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const ts = require("typescript");

const root = path.resolve(__dirname, "..");
function load(file, mocks = {}) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {
    AbortSignal,
    exports,
    Buffer,
    Error,
    File,
    FormData,
    TextEncoder,
    URL,
    URLSearchParams,
    Response,
    fetch: mocks.fetch,
    process: mocks.process ?? { env: {} },
    require(name) {
      if (name in mocks) return mocks[name];
      if (name === "server-only") return {};
      if (name === "@/lib/auth/config") return { isSupabaseAuthEnabled: () => false };
      if (name === "@/server/onboarding") return { signedInDestination: async (_id, name) => name ? "/home" : "/onboarding" };
      throw new Error(`Unexpected dependency: ${name}`);
    },
  }, { filename: file });
  return exports;
}

const projections = load("lib/user-projections.ts");
const privateFields = {
  password_hash: "synthetic-credential-marker",
  session_token: "synthetic-session-marker",
  reset_token: "synthetic-reset-marker",
  role: "ADMIN", status: "SUSPENDED", email_verified: true,
  verification_status: "VERIFIED", future_security_field: "synthetic-future-marker",
};
const profile = {
  full_name: "Synthetic Person", bio: "Test biography", avatar_url: null,
  cover_url: null, city: "Test City", country: "Test Country",
  social_mode: "JUST_CHAT", profile_visibility: "PUBLIC",
  avatar_path: "private-storage-path", ...privateFields,
};
const rawUser = {
  id: "synthetic-user-id", username: "synthetic_person", email: "synthetic@example.invalid",
  created_at: new Date("2026-01-01"), ...privateFields, profiles: profile, profile,
  communities: [{ id: "community-id", name: "Test community" }],
  community_members: [], activities: [], activity_participants: [],
  user_languages: [{ language_id: "language-id", ...privateFields }],
  user_interests: [{ interest_id: "interest-id", ...privateFields }],
  user_vibe_tags: [{ vibe_tag_id: "vibe-id", ...privateFields }],
  user_activity_preferences: [{ category_id: "category-id", ...privateFields }],
};

// Emulate Prisma's select contract without connecting to any database.
function selectRecord(record, select) {
  if (record == null) return record;
  if (Array.isArray(record)) return record.map(item => selectRecord(item, select));
  return Object.fromEntries(Object.entries(select).map(([key, value]) => [
    key, value === true ? record[key] : selectRecord(record[key], value.select),
  ]));
}
function assertSafe(value, allowEmail = false) {
  if (!value || typeof value !== "object") return;
  for (const [key, child] of Object.entries(value)) {
    assert.ok(!(key in privateFields), `Forbidden field: ${key}`);
    assert.notEqual(key, "avatar_path");
    if (!allowEmail) assert.notEqual(key, "email");
    assertSafe(child, allowEmail);
  }
}

const nowMode = load("lib/now-mode.ts");
const league = { id: "lol", key: "league-of-legends", name: "League of Legends", categories: ["Gaming", "Esports"], aliases: ["LoL"], specific: true };
const valorant = { ...league, id: "valo", key: "valorant", name: "Valorant", aliases: [] };
const gaming = { id: "general", key: "gaming", name: "Gaming", categories: ["Gaming"], aliases: ["games"], specific: false };
const cocktails = { id: "drinks", key: "cocktails", name: "Cocktails", categories: ["Food & drink", "Nightlife"], aliases: ["mixology"], specific: true };
const time = Date.parse("2026-12-27T21:00:00Z");
const minute = 60000;
const userNow = (id, options = {}) => ({ id, until: time + 60 * minute, mode: "BOTH", city: "belgrade", area: "center", travel: 10,
  setting: "ANY", freeOnly: false, interests: [league], offers: [], commitments: [], ...options });
const allocate = (users, groups = [], blocks = new Set(), weather = {}) => nowMode.allocateNowGroups(users, groups, blocks, weather, time);

test("catalog aliases match stable IDs and soft categories cannot manufacture a shared game", () => {
  assert.equal(nowMode.findCatalogMatches([gaming, league, valorant], "LòL")[0].id, league.id);
  assert.equal(nowMode.findCatalogMatches([cocktails], "nightlife")[0].id, cocktails.id);
  assert.equal(allocate([userNow("a", { interests: [gaming, league] }), userNow("b", { interests: [gaming, valorant] })]).length, 0);
  const { calculateUserMatchScore } = load("lib/user-match.ts");
  const profile = (id, interestIds) => ({ id, interestIds, vibeTagIds: [], activityCategoryIds: [], languageIds: [], communityIds: [], communityCategoryKeys: [], followingIds: [], followerIds: [] });
  const catalog = new Map([gaming, league, valorant].map((item) => [item.id, item]));
  catalog.set("legacy-lol", league);
  const a = profile("a", [gaming.id, league.id]);
  const broad = calculateUserMatchScore(a, profile("b", [gaming.id, valorant.id]), catalog);
  const specific = calculateUserMatchScore(a, profile("b", [gaming.id, "legacy-lol", league.id]), catalog);
  assert.ok(specific.percentage > broad.percentage + 10);
});

test("100 compatible users are allocated to 20 shared offers with five seats each", () => {
  const groups = allocate(Array.from({ length: 100 }, (_, index) => userNow(String(index))));
  assert.equal(groups.length, 20);
  assert.equal(new Set(groups.flatMap((group) => group.invite)).size, 100);
  assert.ok(groups.every((group) => group.slot.capacity === 5 && group.invite.length === 5));
});

test("open groups fill first, preserve prior declines and departures, and remove conflicts", () => {
  const [first] = allocate([userNow("a"), userNow("b"), userNow("c")]);
  assert.equal(first.invite.length, 3);
  const existing = { ...first.slot, id: "opened", reserved: ["a", "b"], previous: ["a", "b", "c"] };
  const blocked = new Set([nowMode.blockKey("a", "f"), nowMode.blockKey("c", "f")]);
  const plan = allocate([userNow("c"), userNow("d"), userNow("e"), userNow("f"),
    userNow("g", { commitments: [first.slot] })], [existing], blocked);
  assert.equal(plan[0].groupId, "opened");
  assert.equal(plan[0].invite.join(","), "d,e");
  assert.ok(!plan[0].invite.includes("c"));
  assert.equal(allocate([userNow("c"), userNow("f")], [existing], blocked).length, 0);
});

test("alternatives are distinct and online offers ignore distance while short in-person offers respect it", () => {
  const close = [userNow("a", { interests: [league, cocktails] }), userNow("b", { interests: [league, cocktails] })];
  const keys = allocate(close).map((allocation) => allocation.slot.key).sort().join(",");
  assert.equal(keys, "cocktails,league-of-legends");
  const far = [userNow("a", { area: "karaburma", interests: [league, cocktails] }),
    userNow("b", { area: "zarkovo", interests: [league, cocktails] }),
    userNow("c", { city: "nis", interests: [league, cocktails] })];
  assert.equal(allocate(far).length, 1);
  assert.equal(allocate(far)[0].invite.length, 3);
  assert.equal(allocate(far)[0].slot.mode, "ONLINE");
  const flexible = ["karaburma", "novi-beograd"].map((area, index) => userNow(String(index), { area, travel: 20, until: time + 180 * minute, interests: [cocktails] }));
  assert.equal(allocate(flexible).length, 0);
  const adjacent = ["center", "vracar"].map((area, index) => userNow(String(index), { area, until: time + 180 * minute, interests: [cocktails] }));
  assert.equal(allocate(adjacent).length, 1);
});

test("late night, adverse weather, winter formats and duration settings use deterministic rules", () => {
  const basketball = { ...cocktails, id: "basketball", key: "basketball", categories: ["Sports"] };
  const skiing = { ...basketball, id: "ski", key: "skiing" };
  const late = nowMode.formatOptions(basketball, "belgrade", time, null);
  assert.ok(late.find((item) => item.setting === "INDOOR").score > late.find((item) => item.setting === "OUTDOOR").score);
  assert.equal(nowMode.formatOptions(basketball, "belgrade", time, "rain").map((item) => item.setting).join(","), "INDOOR");
  assert.equal(nowMode.formatOptions(skiing, "belgrade", time, "snow")[0].setting, "OUTDOOR");
  assert.equal(nowMode.formatOptions(skiing, "belgrade", time, "severe").length, 0);
  assert.equal(nowMode.availabilityEnd(time, "60", ""), time + 60 * minute);
  assert.equal(nowMode.availabilityEnd(time, "180", ""), time + 180 * minute);
  assert.equal(nowMode.availabilityEnd(time, "custom", "20"), null);
  assert.equal(nowMode.availabilityEnd(time, "custom", "120"), time + 120 * minute);
  assert.ok(Math.abs(nowMode.availabilityEnd(time, "today", "") - Date.parse("2026-12-27T23:00:00Z")) < 1000);
});

test("weather uses deterministic fallback without opted-in context and on provider error", async () => {
  const mocks = { "@/lib/now-mode": nowMode, fetch: async () => { throw new Error("synthetic outage"); } };
  assert.equal(Object.keys(await load("server/now-context.ts", mocks).nowWeather()).length, 0);
  const fallback = await load("server/now-context.ts", { ...mocks, process: { env: { IRL_NOW_WEATHER: "open-meteo" } } }).nowWeather();
  assert.ok(Object.values(fallback).every((value) => value === null));
});

test("optional Gemini uses only the civil hour, deduplicates calls and rejects unsupported ranks", async () => {
  let calls = 0;
  let prompt;
  let failure = false;
  const mocks = { "@/lib/now-mode": nowMode, process: { env: { IRL_NOW_GEMINI: "true", GEMINI_API_KEY: "synthetic" } },
    "@google/genai": { GoogleGenAI: class { models = { generateContent: async (request) => {
      calls++;
      prompt = request.contents;
      if (failure) throw new Error("synthetic outage");
      return { text: '{"online":2,"indoors":9,"outdoors":"unknown","venue":"invented"}' };
    } }; } },
  };
  const { nowFormatPreference } = load("server/now-context.ts", mocks);
  const pair = await Promise.all([nowFormatPreference(), nowFormatPreference()]);
  assert.equal(calls, 1);
  assert.match(prompt, /civil hour \d+/);
  assert.equal(pair[0].online, 2);
  assert.equal(Object.keys(pair[0]).join(","), "online");
  failure = true;
  assert.equal(Object.keys(await load("server/now-context.ts", mocks).nowFormatPreference()).length, 0);
});

test("availability requires all eight migration tables and stays unavailable on a partial rollout", async () => {
  const tables = ["now_interest_catalog", "now_interest_favorites", "now_interest_suggestions", "now_plan_interests",
    "now_availability", "now_groups", "now_group_members", "now_group_messages"];
  function schemaWith(tablesMissing) {
    return load("server/now-interests.ts", {
      "@/lib/chat": {},
      "@/lib/now-mode": nowMode,
      "@/lib/prisma": { prisma: { $queryRaw: async (query) => {
        for (const name of tables) assert.ok(query.join("").includes(`'${name}'`));
        return tablesMissing.map((name) => ({ name }));
      } } },
    });
  }
  assert.equal(await schemaWith(["now_availability"]).hasNowMode(), false);
  assert.equal(await schemaWith(tables).hasNowMode(), false);
  assert.equal(await schemaWith([]).hasNowMode(), true);
});

test("Smart Invite lifecycle, concurrency and privacy on disposable PostgreSQL", { skip: !process.env.IRL_NOW_TEST_DATABASE_URL, timeout: 60000 }, async () => {
  const url = new URL(process.env.IRL_NOW_TEST_DATABASE_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.match(url.pathname, /^\/irl_sprint7(?:_[a-z0-9_]+)?$/);
  const { AsyncLocalStorage } = require("node:async_hooks");
  const { randomUUID } = require("node:crypto");
  const prismaPackage = require("@prisma/client");
  const prisma = new prismaPackage.PrismaClient({ datasourceUrl: url.href });
  const requester = new AsyncLocalStorage();
  const prefix = `test_now_${randomUUID().slice(0, 8)}`;
  const users = [];
  const groups = new Set();
  let categoryId;
  const mocks = {
    "@/lib/prisma": { prisma }, "@/lib/now-mode": nowMode, "@/lib/chat": chat,
    "@/server/content-access": access, "@/server/now-context": { nowWeather: async () => ({}), nowFormatPreference: async () => ({}) },
    "@/server/auth": { getCurrentUserOrRedirect: async () => requester.getStore() },
    "next/cache": { revalidatePath() {} }, "@prisma/client": prismaPackage, zod: require("zod"),
  };
  mocks["@/server/now-interests"] = load("server/now-interests.ts", mocks);
  mocks["@/server/now-commitments"] = load("server/now-commitments.ts", mocks);
  const match = mocks["@/server/now-match"] = load("server/now-match.ts", mocks);
  const groupAccess = mocks["@/server/now-access"] = load("server/now-access.ts", mocks);
  mocks["@/server/chat-access"] = load("server/chat-access.ts", mocks);
  const nowActions = load("actions/now-mode.ts", mocks);
  const participation = load("server/activity-participation.ts", mocks);
  const discover = load("server/now-view.ts", { ...mocks,
    "@/lib/business": { businessEventHref: (businessId, eventId) => `/business/${businessId}/events/${eventId}` },
    "@/lib/discover": { cityForVenue: () => ({ aliases: ["Belgrade", "Beograd"] }) },
    "@/server/sprint-five": { hasBusinessTables: async () => true },
    "@/server/business": load("server/business.ts", { ...mocks, "@/server/business-access": {}, "@/server/sprint-five": {} }),
  });
  async function person(name, profile = true) {
    const username = `${prefix}_${name}`;
    const created = await prisma.users.create({ data: { username, email: `${username}@example.invalid`, password_hash: "fixture-disabled",
      ...(profile && { profiles: { create: { full_name: name, city: "Belgrade" } } }) }, select: { id: true } });
    users.push(created.id);
    return { id: created.id, profile: profile ? { full_name: name } : null };
  }
  async function respond(user, group, operation, extras = {}) {
    const form = new FormData();
    Object.entries({ group, operation, ...extras }).forEach(([key, value]) => form.set(key, value));
    return requester.run(user, () => nowActions.respondToNowGroup(form));
  }
  async function available(user, values = {}) {
    const form = new FormData();
    Object.entries({ operation: "activate", duration: "60", mode: "ONLINE", city: "", area: "", travel: "0",
      setting: "ANY", use_profile: "yes", ...values }).forEach(([key, value]) => form.set(key, value));
    return requester.run(user, () => nowActions.setNowAvailability(form));
  }
  assert.equal(await prisma.users.count(), 0, "Use an empty disposable database");
  try {
    assert.equal(await mocks["@/server/now-interests"].hasNowMode(), true);
    const interest = await prisma.now_interest_catalog.findFirstOrThrow({ where: { key: "league-of-legends" }, select: { interest_id: true } });
    const [a, b, c, d, e, f, g, stranger, business, suspended] = await Promise.all(
      ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "stranger", "business", "suspended"].map((name) => person(name, name !== "business")));
    await prisma.user_interests.createMany({ data: [a, b, c, d, e, f, g, business, suspended].map((user) => ({ user_id: user.id, ...interest })) });
    await prisma.users.update({ where: { id: suspended.id }, data: { status: "SUSPENDED" } });
    await prisma.now_availability.create({ data: { user_id: suspended.id, expires_at: new Date(Date.now() + 60 * minute),
      mode: "ONLINE", city: "", area: "", travel_km: 0, setting: "ANY", free_only: false, use_profile: true, interest_ids: [] } });
    assert.equal((await available(business)).ok, false);
    assert.equal((await available(a)).ok, true);
    assert.equal((await available(b)).ok, true);
    assert.equal((await available(c)).ok, true);
    await match.reconcileNow(true);
    const [invite] = await discover.pendingNowInvites(a.id);
    assert.ok(invite);
    const first = invite.group.id;
    groups.add(first);
    assert.deepEqual((await prisma.now_group_members.findMany({ where: { group_id: first }, select: { user_id: true } })).map((row) => row.user_id).sort(), [a.id, b.id, c.id].sort());
    assert.equal((await respond(stranger, first, "accept")).ok, false);
    assert.equal((await respond(a, first, "accept")).ok, true);
    assert.equal(await groupAccess.nowChatDetail(a.id, first), null);
    assert.equal((await respond(b, first, "accept")).ok, true);
    const open = await prisma.now_groups.findUniqueOrThrow({ where: { id: first } });
    assert.ok(open.chat_opened_at);
    assert.equal((await groupAccess.nowInbox(a.id)).length, 1);
    const pin = "Co-op game mode, ranks undecided";
    assert.equal((await respond(a, first, "pin", { decision: pin })).ok, true);
    assert.equal((await respond(c, first, "accept")).ok, true);
    const joined = await groupAccess.nowChatDetail(c.id, first);
    const snapshot = joined.catchUp;
    assert.equal(snapshot.decision, pin);
    assert.equal(snapshot.remaining, 2);
    assert.equal(snapshot.accepted, 3);
    assert.equal(joined.participants.sort().join(","), "alpha,bravo,charlie");
    assert.equal(await groupAccess.nowChatDetail(stranger.id, first), null);
    const message = new FormData();
    const messageId = randomUUID();
    Object.entries({ smartId: first, message: "Confirm the co-op queue", messageId }).forEach(([key, value]) => message.set(key, value));
    assert.equal((await requester.run(a, () => nowActions.sendNowGroupMessage(message))).ok, true);
    assert.equal((await requester.run(a, () => nowActions.sendNowGroupMessage(message))).ok, true);
    assert.equal(await prisma.now_group_messages.count({ where: { group_id: first } }), 1);
    assert.equal((await groupAccess.nowInbox(b.id))[0].unreadCount, 1);
    assert.equal(await prisma.$transaction((tx) => groupAccess.markNowRead(tx, b.id, first, messageId)), true);
    assert.equal((await groupAccess.nowInbox(b.id))[0].unreadCount, 0);
    assert.equal((await respond(c, first, "leave")).ok, true);
    assert.equal(await groupAccess.nowChatDetail(c.id, first), null);
    assert.equal((await respond(a, first, "close")).ok, false);
    assert.equal((await respond(a, first, "close", { confirmed: "yes" })).ok, true);
    assert.equal((await respond(b, first, "start", { confirmed: "yes" })).ok, true);
    message.set("messageId", randomUUID());
    assert.equal((await requester.run(b, () => nowActions.sendNowGroupMessage(message))).ok, true);
    await available(d);
    await available(e);
    await available(f);
    await available(g);
    await match.reconcileNow(true);
    const [replacement] = await discover.pendingNowInvites(c.id);
    assert.ok(replacement);
    const second = replacement.group.id;
    groups.add(second);
    assert.notEqual(second, first);
    assert.equal(await prisma.now_group_members.count({ where: { group_id: second, user_id: { in: [c.id, d.id, e.id, f.id, g.id] } } }), 5);
    assert.equal(await prisma.now_group_members.count({ where: { group_id: first, user_id: d.id } }), 0);
    const competing = await Promise.all([c, d, e, f, g, c].map((user) => respond(user, second, "accept")));
    assert.ok(competing.every((result) => result.ok));
    assert.equal(await prisma.now_group_members.count({ where: { group_id: second, state: "ACCEPTED" } }), 5);
    assert.equal((await groupAccess.nowInbox(c.id)).length, 1);

    const validPlan = await prisma.activities.create({ data: { creator_id: stranger.id, title: "Synthetic upcoming board games",
      city: "Beograd", start_time: open.starts_at }, select: { id: true } });
    const community = await prisma.communities.create({ data: { owner_id: stranger.id, name: "Synthetic private club", slug: prefix, visibility: "PRIVATE",
      community_members: { create: { user_id: a.id } } }, select: { id: true } });
    const communityPlan = await prisma.activities.create({ data: { creator_id: stranger.id, community_id: community.id, title: "Synthetic club session",
      city: "Belgrade", start_time: open.starts_at }, select: { id: true } });
    const cancelledPlan = await prisma.activities.create({ data: { creator_id: stranger.id, title: "Cancelled synthetic session",
      city: "Belgrade", start_time: open.starts_at, status: "CANCELLED" }, select: { id: true } });
    await prisma.activities.create({ data: { creator_id: stranger.id, title: "Restricted upcoming activity",
      city: "Belgrade", invite_visibility: "FOLLOWERS_FRIENDS", start_time: open.starts_at } });
    categoryId = (await prisma.activity_categories.create({ data: { name: prefix, slug: prefix }, select: { id: true } })).id;
    const venue = await prisma.business_profiles.create({ data: { owner_id: business.id, name: "Synthetic venue", category: "culture",
      description: "", address: "Synthetic address", city: "Belgrade", country: "Serbia", latitude: 44.81, longitude: 20.45,
    }, select: { id: true } });
    const event = await prisma.business_events.create({ data: { business_id: venue.id, category_id: categoryId, title: "Synthetic business event",
      description: "", start_time: open.starts_at, timezone: "Europe/Belgrade" }, select: { id: true } });
    assert.equal((await participation.changeActivityParticipation(a.id, validPlan.id, "join")).status, "error");
    const result = await discover.loadNowPage(a.id, "Belgrade");
    for (const plan of [validPlan, communityPlan, event]) assert.ok(result.suggested.some(({ id }) => plan.id === id));
    assert.ok(!result.suggested.some(({ id }) => cancelledPlan.id === id));
    assert.ok(result.suggested.every(({ title }) => title !== "Restricted upcoming activity"));
    assert.ok(!(await discover.loadNowPage(c.id, "Belgrade")).soon.some(({ id }) => communityPlan.id === id));
    await prisma.blocks.create({ data: { blocker_id: a.id, blocked_id: b.id } });
    assert.equal(await groupAccess.nowChatDetail(a.id, first), null);
    assert.equal(await groupAccess.nowChatDetail(b.id, first), null);
    await match.reconcileNow(true);
    assert.equal((await prisma.now_group_members.findUnique({ where: { group_id_user_id: { group_id: first, user_id: b.id } } })).state, "LEFT");
    assert.equal((await respond(a, first, "end", { confirmed: "yes" })).ok, true);
    message.set("messageId", randomUUID());
    assert.equal((await requester.run(a, () => nowActions.sendNowGroupMessage(message))).ok, false);
    assert.equal((await available(stranger, { operation: "stop" })).ok, false);
    await prisma.now_availability.update({ where: { user_id: e.id }, data: { expires_at: new Date(Date.now() - minute) } });
    assert.equal((await available(e, { operation: "extend" })).ok, false);
    assert.equal((await available(e, { operation: "stop" })).ok, false);
    assert.equal(await prisma.now_group_members.count({ where: { user_id: { in: [business.id, suspended.id] } } }), 0);
    assert.equal(await prisma.now_groups.count({ where: { id: { in: [...groups] }, chat_opened_at: { not: null } } }), 2);
    const policy = await prisma.$queryRaw`SELECT count(*)::int AS protected FROM pg_class WHERE relname LIKE 'now_%' AND relrowsecurity`;
    assert.equal(policy[0].protected, 8);
  } finally {
    const memberGroups = await prisma.now_group_members.findMany({ where: { user_id: { in: users } }, select: { group_id: true } });
    memberGroups.forEach(({ group_id }) => groups.add(group_id));
    await prisma.now_groups.deleteMany({ where: { id: { in: [...groups] } } });
    await prisma.users.deleteMany({ where: { id: { in: users } } });
    if (categoryId) await prisma.activity_categories.delete({ where: { id: categoryId } });
    await prisma.$disconnect();
  }
});

test("public and current-user query allowlists exclude security fields recursively", () => {
  const publicUser = selectRecord(rawUser, { ...projections.publicUserSelect, profiles: { select: projections.publicProfileSelect } });
  assertSafe(publicUser);
  assert.deepEqual(Object.keys(publicUser).sort(), ["created_at", "id", "profiles", "username"]);
  const current = selectRecord(rawUser, projections.currentUserSelect);
  assertSafe(current, true);
  assert.equal(current.id, rawUser.id);
  assert.equal(current.email, rawUser.email);
  assert.equal(current.communities[0].id, "community-id");
});

test("client DTOs drop unexpected fields even when given an overfetched synthetic user", () => {
  for (const name of ["toNavbarUser", "toProfileSetupUser", "toEditProfileUser", "toActivityViewer", "toPostComposerUser"]) {
    const dto = projections[name](rawUser);
    assertSafe(dto);
    assertSafe(JSON.parse(JSON.stringify(dto)));
    assert.equal(dto.username, rawUser.username);
  }
  const navbar = projections.toNavbarUser(rawUser);
  assert.deepEqual(Object.keys(navbar).sort(), ["id", "profile", "username"]);
  assert.deepEqual(Object.keys(navbar.profile).sort(), ["avatar_url", "full_name"]);
  const settings = projections.toSettingsUser(rawUser);
  assertSafe(settings, true);
  assert.equal(settings.email, rawUser.email);
  assert.equal(settings.user_interests[0].interest_id, "interest-id");
  assert.equal(settings.profile.profile_visibility, "PUBLIC");
});

test("incomplete profiles remain null in every client projection", () => {
  for (const name of ["toNavbarUser", "toProfileSetupUser", "toSettingsUser", "toEditProfileUser", "toActivityViewer"]) {
    assert.equal(projections[name]({ ...rawUser, profiles: null, profile: null }).profile, null);
  }
});

function authModule(sessionId, record) {
  let queried = false;
  const auth = load("server/auth.ts", {
    "@/lib/user-projections": projections,
    "@/lib/session": { getSessionUserId: async () => sessionId },
    "next/navigation": { redirect: destination => { throw new Error(`redirect:${destination}`); } },
    "@/lib/prisma": { prisma: { users: { findUnique: async args => {
      queried = true;
      assert.equal(args.where.id, sessionId);
      assert.equal(args.where.status, "ACTIVE");
      assert.equal(args.select, projections.currentUserSelect);
      assert.equal(args.include, undefined);
      return selectRecord(record, args.select);
    } } } },
  });
  return { auth, queried: () => queried };
}

test("auth helpers return safe users and preserve authenticated identity/profile alias", async () => {
  const { auth } = authModule(rawUser.id, rawUser);
  const user = await auth.getCurrentUserOrRedirect();
  assertSafe(user, true);
  assert.equal(user.id, rawUser.id);
  assert.equal(user.profile.full_name, profile.full_name);
  const incomplete = await authModule(rawUser.id, { ...rawUser, profiles: null }).auth.getCurrentUserOrRedirect();
  assert.equal(incomplete.profile, null);
});

test("missing sessions and deleted users retain login redirects", async () => {
  const missing = authModule(null, rawUser);
  assert.equal(await missing.auth.getCurrentUser(), null);
  assert.equal(missing.queried(), false);
  await assert.rejects(missing.auth.getCurrentUserOrRedirect(), /redirect:\/login/);
  const deleted = authModule(rawUser.id, null);
  await assert.rejects(deleted.auth.getCurrentUserOrRedirect(), /redirect:\/login/);
});

function credentialActions({ complete = true, valid = true, unavailable = false, unconfigured = false, concurrent = false, failQuery = false } = {}) {
  const sessions = [];
  let writes = 0;
  const actions = load("actions/auth.ts", {
    bcrypt: {
      compare: async (input, stored) => {
        assert.equal(input, "synthetic-input");
        if (unavailable) assert.ok(stored.startsWith("$2b$10$"));
        else assert.equal(stored, privateFields.password_hash);
        return valid;
      },
      hash: async (input, cost) => {
        assert.equal(input, "synthetic-input");
        assert.equal(cost, 10);
        return privateFields.password_hash;
      },
    },
    "@/lib/prisma-generated": { Prisma: { PrismaClientKnownRequestError: class extends Error {} } },
    "next/navigation": { redirect: destination => { throw new Error(`redirect:${destination}`); } },
    "@/lib/session": {
      requireSessionConfiguration: () => { if (unconfigured) throw new Error("internal config detail"); },
      createSession: async (id, hash) => {
        assert.equal(hash, privateFields.password_hash);
        sessions.push(id);
      },
    },
    "@/server/auth": { getCurrentUserOrRedirect: async () => ({ id: rawUser.id }) },
    "@/lib/validation": Object.fromEntries(["registerSchema", "loginSchema", "passwordChangeSchema"].map(name => [
      name, { safeParse: data => ({ success: true, data }) },
    ])),
    "@/lib/prisma": { prisma: { users: {
      findUnique: async args => {
        assert.ok(args.select);
        assert.equal(args.include, undefined);
        assert.equal(args.where.status, "ACTIVE");
        if (failQuery) throw new Error("internal database detail");
        if (unavailable) return null;
        return selectRecord({ ...rawUser, profiles: complete ? profile : null }, args.select);
      },
      create: async args => {
        assert.equal(args.data.email, "synthetic@example.invalid");
        assert.equal(args.data.username, "synthetic_person");
        assert.equal(args.data.password_hash, privateFields.password_hash);
        writes++;
        return selectRecord(rawUser, args.select);
      },
      updateMany: async args => {
        assert.equal(args.where.id, rawUser.id);
        assert.equal(args.where.status, "ACTIVE");
        assert.equal(args.where.password_hash, privateFields.password_hash);
        assert.equal(args.data.password_hash, privateFields.password_hash);
        if (concurrent) return { count: 0 };
        writes++;
        return { count: 1 };
      },
    } } },
  });
  const form = { get: name => ({
    email: "Synthetic@example.invalid", username: "Synthetic_Person",
    password: "synthetic-input", current_password: "synthetic-input", new_password: "synthetic-input",
  })[name] };
  return { actions, form, sessions, writes: () => writes };
}

test("credential verification preserves login/onboarding destinations without returning credentials", async () => {
  for (const complete of [true, false]) {
    const { actions, form, sessions } = credentialActions({ complete });
    await assert.rejects(actions.loginAction({}, form), new RegExp(`redirect:/${complete ? "home" : "onboarding"}`));
    assert.deepEqual(sessions, [rawUser.id]);
  }
  const failed = credentialActions({ valid: false });
  const result = await failed.actions.loginAction({}, failed.form);
  assertSafe(result);
  assert.equal(result.message, "Unable to sign in with those credentials.");
  assert.equal(failed.sessions.length, 0);
});

test("registration preserves normalization, session identity and onboarding redirect", async () => {
  const { actions, form, sessions, writes } = credentialActions();
  await assert.rejects(actions.registerAction({}, form), /redirect:\/onboarding/);
  assert.deepEqual(sessions, [rawUser.id]);
  assert.equal(writes(), 1);
});

test("password changes require server verification and return only form status", async () => {
  for (const valid of [true, false]) {
    const { actions, form, writes } = credentialActions({ valid });
    const result = await actions.changePasswordAction({}, form);
    assertSafe(result);
    assert.equal(result.success, valid);
    assert.equal(writes(), valid ? 1 : 0);
  }
});

function sourceFiles() {
  return ["app", "actions", "server", "lib", "components"].flatMap(directory =>
    fs.readdirSync(path.join(root, directory), { recursive: true })
      .filter(file => /\.tsx?$/.test(file))
      .map(file => `${directory}/${file.replaceAll("\\", "/")}`));
}

test("all user reads and nested user relations use explicit selections", () => {
  for (const file of sourceFiles()) {
    const source = fs.readFileSync(path.join(root, file), "utf8");
    const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    function checkSelection(object) {
      assert.ok(ts.isObjectLiteralExpression(object), `Nonliteral user read in ${file}`);
      const fields = object.properties.map(p => p.name?.getText(tree));
      assert.ok(fields.includes("select"), `Missing user select in ${file}`);
      assert.ok(!fields.includes("include"), `Broad user include in ${file}`);
    }
    function visit(node) {
      if (ts.isCallExpression(node) && /(?:prisma|tx)\.users\.find(?:Unique|First|Many)(?:OrThrow)?$/.test(node.expression.getText(tree))) {
        checkSelection(node.arguments[0]);
      }
      if (ts.isPropertyAssignment(node) && /^users(?:_|$)/.test(node.name.getText(tree))) {
        if (node.initializer.kind === ts.SyntaxKind.TrueKeyword) assert.fail(`Unbounded user relation in ${file}`);
        if (ts.isObjectLiteralExpression(node.initializer) && node.initializer.properties.some(p => p.name?.getText(tree) === "include")) {
          assert.fail(`Unbounded nested user read in ${file}`);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(tree);
    if (!["actions/auth.ts", "lib/session.ts", "lib/auth/identity.ts"].includes(file)) {
      assert.ok(!source.includes("password_hash"), `Credential access outside server auth modules: ${file}`);
    }
    if (source.startsWith('"use client"')) {
      assert.ok(!/from ["'](?:bcrypt|@\/lib\/(?:prisma|session)|@\/server\/auth)["']/.test(source), `Server dependency in ${file}`);
    }
    if (file.startsWith("app/")) assert.ok(!/\b(?:user|currentUser)=\{currentUser\}/.test(source), `Unprojected account prop: ${file}`);
  }
  for (const file of ["server/auth.ts", "lib/prisma.ts", "lib/session.ts"]) {
    assert.match(fs.readFileSync(path.join(root, file), "utf8"), /import "server-only"/);
  }
});
const { randomBytes, createHmac } = require('node:crypto');
const sessionAccountId = '9cf61290-b2b3-46f8-830f-3ab62805f732';

function sessionFixture() {
  const env = { SESSION_SECRET: randomBytes(32).toString('hex'), NODE_ENV: 'production' };
  const state = { token: undefined, options: undefined, status: 'ACTIVE', hash: 'synthetic-original', reads: 0 };
  const session = load('lib/session.ts', {
    'node:crypto': require('node:crypto'),
    process: { env },
    'next/headers': { cookies: async () => ({
      get: () => state.token === undefined ? undefined : { value: state.token },
      set: (name, value, options) => {
        assert.equal(name, 'syncup_session');
        state.token = value;
        state.options = options;
      },
      delete: name => {
        assert.equal(name, 'syncup_session');
        state.token = undefined;
      },
    }) },
    '@/lib/prisma': { prisma: { users: { findUnique: async ({ where, select }) => {
      state.reads++;
      assert.equal(where.id, sessionAccountId);
      assert.equal(where.status, 'ACTIVE');
      assert.deepEqual(Object.keys(select), ['password_hash']);
      return state.status === where.status ? { password_hash: state.hash } : null;
    } } } },
  });
  function signed(text) {
    const value = Buffer.from(text).toString('base64url');
    const digest = createHmac('sha256', Buffer.from(env.SESSION_SECRET, 'hex'))
      .update(JSON.stringify(['session-v2', value])).digest('base64url');
    return `${value}.${digest}`;
  }
  return { session, state, env, signed };
}

test('session issuance requires a dedicated key and verification fails closed without it', async () => {
  const { session, state, env } = sessionFixture();
  await session.createSession(sessionAccountId, state.hash);
  assert.equal(await session.getSessionUserId(), sessionAccountId);
  for (const badSecret of [undefined, 'short', 'z'.repeat(64), env.SESSION_SECRET + '\n']) {
    env.SESSION_SECRET = badSecret;
    env.SUPABASE_SERVICE_ROLE_KEY = randomBytes(32).toString('hex');
    await assert.rejects(session.createSession(sessionAccountId, state.hash), /dedicated/);
    assert.equal(await session.getSessionUserId(), null);
  }
  env.SESSION_SECRET = env.SUPABASE_SERVICE_ROLE_KEY;
  await assert.rejects(session.createSession(sessionAccountId, state.hash), /dedicated/);
});

test('malformed, tampered, expired and old-format cookies fail before account lookup', async () => {
  const { session, state, signed } = sessionFixture();
  await session.createSession(sessionAccountId, state.hash);
  const valid = state.token;
  const payload = JSON.parse(Buffer.from(valid.split('.')[0], 'base64url').toString());
  for (const invalid of [
    '', 'invalid', valid + '.extra', valid + '\n', 'x' + valid.slice(1), signed('{'), signed('null'),
    signed(JSON.stringify({ userId: sessionAccountId, exp: payload.exp })),
    ...[
      { exp: Date.now() - 1000 }, { exp: Date.now() + 8 * 86400000 }, { exp: 'never' },
      { userId: 'bad-id' }, { credential: 42 },
    ].map(patch => signed(JSON.stringify({ ...payload, ...patch }))),
  ]) {
    state.token = invalid;
    assert.equal(await session.getSessionUserId(), null);
  }
  assert.equal(state.reads, 0);
});

test('sessions reject missing and suspended accounts and revoke on credential change', async () => {
  const { session, state } = sessionFixture();
  await session.createSession(sessionAccountId, state.hash);
  const previous = state.token;
  for (const status of ['SUSPENDED', undefined]) {
    state.status = status;
    assert.equal(await session.getSessionUserId(), null);
  }
  state.status = 'ACTIVE';
  state.hash = 'synthetic-replacement';
  assert.equal(await session.getSessionUserId(), null);
  await session.createSession(sessionAccountId, state.hash);
  assert.notEqual(state.token, previous);
  assert.equal(await session.getSessionUserId(), sessionAccountId);
  assert.deepEqual({ ...state.options }, { httpOnly: true, sameSite: 'lax', secure: true, path: '/', maxAge: 604800 });
  await session.destroySession();
  assert.equal(state.token, undefined);
  assert.equal(await session.getSessionUserId(), null);
});

test('login errors hide account existence and internal failures', async () => {
  const rejected = credentialActions({ valid: false });
  const missing = credentialActions({ unavailable: true });
  const failed = credentialActions({ failQuery: true });
  const result = await rejected.actions.loginAction({}, rejected.form);
  assert.equal((await missing.actions.loginAction({}, missing.form)).message, result.message);
  assert.equal((await failed.actions.loginAction({}, failed.form)).message, 'Sign-in is temporarily unavailable.');
  assert.equal(missing.sessions.length, 0);
  const unconfigured = credentialActions({ unconfigured: true });
  await unconfigured.actions.registerAction({}, unconfigured.form);
  assert.equal(unconfigured.writes(), 0);
});

test('a concurrent password update cannot overwrite newer credentials or issue a session', async () => {
  const attempt = credentialActions({ concurrent: true });
  const result = await attempt.actions.changePasswordAction({}, attempt.form);
  assert.equal(result.message, 'Unable to update your password.');
  assert.equal(attempt.writes(), 0);
  assert.equal(attempt.sessions.length, 0);
});

test('protected API handlers reject requests before accessing data when the session is rejected', async () => {
  const { session, state } = sessionFixture();
  await session.createSession(sessionAccountId, state.hash);
  const unexpected = () => { throw new Error('Unauthorized API accessed application data'); };
  const mocks = {
    'next/server': { NextResponse: { json: (_body, options) => ({ status: options?.status ?? 200 }) } },
    'zod': { z: require('zod').z },
    '@/lib/session': session,
    '@/lib/chat': load('lib/chat.ts'),
    '@/server/chat-read': { markChatRead: unexpected },
    '@/lib/prisma': { prisma: new Proxy({}, { get: unexpected }) },
    '@/lib/prisma-generated': {},
    '@/lib/user-projections': projections,
    '@/server/content-access': load('server/content-access.ts'),
    '@/lib/ai/services/ai-search': { runAiSearch: unexpected },
    '@/server/direct-messages': {
      searchDirectMessageUsers: unexpected, markCommunityChatAsRead: unexpected, markDirectThreadAsRead: unexpected,
    },
    '@/server/queries': { getUnreadNavCounts: unexpected },
  };
  for (const [path, method] of [
    ['search', 'GET'], ['ai-search', 'POST'], ['chats/read', 'POST'],
    ['chats/users', 'GET'], ['nav-counts', 'GET'], ['notifications', 'POST'],
  ]) {
    const route = load('app/api/' + path + '/route.ts', mocks);
    for (const status of ['SUSPENDED', undefined]) {
      state.status = status;
      assert.equal((await route[method]({ json: unexpected })).status, 401, path);
    }
  }
});

const access = load('server/content-access.ts');
const viewer = 'viewer';
const activeUser = (overrides = {}) => ({
  id: 'host', status: 'ACTIVE', profiles: { profile_visibility: 'PUBLIC' },
  blocks_blocks_blocked_idTousers: [], blocks_blocks_blocker_idTousers: [],
  follows_follows_follower_idTousers: [], follows_follows_following_idTousers: [], ...overrides,
});

// Evaluate the small subset of Prisma predicates used by these fixtures.
function matchesWhere(row, where) {
  if (!row) return false;
  return Object.entries(where).every(([key, expected]) => {
    if (key === 'AND') return expected.every(condition => matchesWhere(row, condition));
    if (key === 'OR') return expected.some(condition => matchesWhere(row, condition));
    const actual = row[key];
    if (expected === null || typeof expected !== 'object') return actual === expected;
    if ('isNot' in expected) return expected.isNot === null ? actual != null : !matchesWhere(actual, expected.isNot);
    if ('is' in expected) return expected.is === null ? actual == null : matchesWhere(actual, expected.is);
    if ('some' in expected) return actual.some(value => matchesWhere(value, expected.some));
    if ('every' in expected) return actual.every(value => matchesWhere(value, expected.every));
    if ('none' in expected) return !actual.some(value => matchesWhere(value, expected.none));
    if ('in' in expected) return expected.mode === 'insensitive'
      ? expected.in.some(value => value.toLowerCase() === actual?.toLowerCase()) : expected.in.includes(actual);
    if ('gte' in expected || 'gt' in expected || 'lte' in expected || 'lt' in expected) return (
      (expected.gte === undefined || actual >= expected.gte)
      && (expected.gt === undefined || actual > expected.gt)
      && (expected.lte === undefined || actual <= expected.lte)
      && (expected.lt === undefined || actual < expected.lt));
    if ('not' in expected) return actual !== expected.not;
    throw new Error(`Unsupported filter for ${key}`);
  });
}

function activityFixture(overrides = {}) {
  return {
    id: '9cf61290-b2b3-46f8-830f-3ab62805f732', creator_id: 'host', community_id: null,
    users: activeUser(), communities: null, invite_visibility: 'PUBLIC', status: 'OPEN',
    start_time: new Date('2099-01-02T12:00:00Z'), max_participants: 8, ...overrides,
  };
}

test('access predicates defend private profiles, both block directions, and restricted activity audiences', () => {
  const privateProfile = activeUser({ profiles: { profile_visibility: 'PRIVATE' } });
  assert.equal(matchesWhere(privateProfile, access.visibleProfileWhere(viewer)), false);
  assert.equal(matchesWhere({ ...privateProfile, id: viewer }, access.visibleProfileWhere(viewer)), true);
  const allowedHost = activeUser({ follows_follows_follower_idTousers: [{ following_id: viewer }] });
  assert.equal(matchesWhere({ ...allowedHost, profiles: privateProfile.profiles }, access.visibleProfileWhere(viewer)), true);
  const condition = access.visibleActivityWhere(viewer);
  const privateCommunity = {
    owner_id: 'host', users: activeUser(), visibility: 'PRIVATE', community_members: [],
  };
  assert.equal(matchesWhere(activityFixture(), condition), true);
  assert.equal(matchesWhere(activityFixture({ invite_visibility: 'FOLLOWERS_FRIENDS' }), condition), false);
  assert.equal(matchesWhere(activityFixture({ invite_visibility: 'FOLLOWERS_FRIENDS', users: allowedHost }), condition), true);
  assert.equal(matchesWhere(activityFixture({ community_id: 'private', communities: privateCommunity }), condition), false);
  const memberCommunity = { ...privateCommunity, community_members: [{ user_id: viewer }] };
  assert.equal(matchesWhere(activityFixture({ community_id: 'private', communities: memberCommunity }), condition), true);
  assert.equal(matchesWhere(activityFixture({ community_id: 'private', communities: memberCommunity, invite_visibility: 'FOLLOWERS_FRIENDS' }), condition), false);
  assert.equal(matchesWhere(privateCommunity, access.publicCommunityWhere(viewer)), false);
  for (const badHost of [
    activeUser({ status: 'SUSPENDED' }),
    activeUser({ blocks_blocks_blocked_idTousers: [{ blocker_id: viewer }] }),
    activeUser({ blocks_blocks_blocker_idTousers: [{ blocked_id: viewer }] }),
  ]) assert.equal(matchesWhere(activityFixture({ users: badHost }), condition), false);
  const post = { author_id: 'host', users: activeUser(), community_id: null, activity_id: 'linked', invite_visibility: 'PUBLIC' };
  assert.equal(matchesWhere({ ...post, activities: activityFixture() }, access.visiblePostWhere(viewer)), true);
  assert.equal(matchesWhere({ ...post, activities: activityFixture({ invite_visibility: 'FOLLOWERS_FRIENDS' }) }, access.visiblePostWhere(viewer)), false);
});

test('community Upcoming count shares the authorized preview filter and includes future full plans', async () => {
  const plans = Array.from({ length: 8 }, (_, i) => activityFixture({ id: `a${i}`, start_time: new Date(2099, 0, 11 - i), status: i ? 'OPEN' : 'FULL' }));
  plans.push(activityFixture({ status: 'CANCELLED' }), activityFixture({ start_time: new Date(2000, 0, 1) }), activityFixture({ invite_visibility: 'FOLLOWERS_FRIENDS' }));
  const emptyModules = Object.fromEntries([
    'prisma-generated', 'community-categories', 'utils', 'user-match', 'trust-safety', 'meetup-feedback-store',
  ].map(name => [`@/lib/${name}`, {}]));
  for (const name of ['chat-read-state','direct-messages','message-interaction-schema']) emptyModules[`@/server/${name}`] = {};
  const queries = load('server/queries.ts', {
    ...emptyModules, '@/lib/user-projections': projections, '@/server/content-access': access,
    '@/server/home-filters': homeFilters, '@/lib/home-feed': homeFeed,
    '@/lib/prisma-generated': { community_visibility: { PUBLIC: 'PUBLIC' } },
    '@/lib/prisma': { prisma: {
      communities: { findUnique: async ({ include }) => {
        assert.equal(include.activities.where, include._count.select.activities.where);
        assert.equal(include.activities.orderBy[0].start_time, 'asc');
        const eligible = plans.filter(plan => matchesWhere(plan, include.activities.where)).sort((a, b) => a.start_time - b.start_time);
        return { id: 'group', visibility: 'PUBLIC', community_members: [], activities: eligible.slice(0, include.activities.take), _count: { activities: eligible.length } };
      } },
      posts: { findMany: async () => [] },
    } },
  });
  const before = await queries.getCommunityPageData(viewer, 'group');
  assert.equal(before.community._count.activities, 8);
  assert.equal(before.community.activities.length, 6);
  assert.equal(before.community.activities[0].id, 'a7');
  plans[7].status = 'CANCELLED';
  assert.equal((await queries.getCommunityPageData(viewer, 'group')).community._count.activities, 7);
  plans.splice(0);
  assert.equal((await queries.getCommunityPageData(viewer, 'group')).community._count.activities, 0);
});

function participationFixture(activity = activityFixture()) {
  const members = new Set([activity.creator_id]);
  let queue = Promise.resolve();
  const model = load('server/activity-participation.ts', {
    '@/server/content-access': access,
    '@/server/now-commitments': { conflictsWithNowGroup: async () => false },
    '@/lib/prisma': { prisma: { $transaction: async (run, options) => {
      assert.equal(options.isolationLevel, 'ReadCommitted');
      let unlock;
      let locked = false;
      const tx = {
        $queryRaw: async (sql, id) => {
          assert.match(sql.join('?'), /FOR UPDATE/);
          assert.equal(id, activity.id);
          const previous = queue;
          queue = new Promise(resolve => { unlock = resolve; });
          await previous;
          locked = true;
        },
        activities: {
          findFirst: async ({ where, select }) => {
            assert.ok(locked);
            const id = select.activity_participants.where.user_id;
            return matchesWhere(activity, where) ? {
              ...activity, activity_participants: members.has(id) ? [{ user_id: id }] : [],
              _count: { activity_participants: members.size },
            } : null;
          },
          update: async ({ data }) => { assert.ok(locked); activity.status = data.status; },
        },
        activity_participants: {
          create: async ({ data }) => { assert.ok(locked); assert.equal(members.has(data.user_id), false); members.add(data.user_id); },
          delete: async ({ where }) => { assert.ok(locked); members.delete(where.activity_id_user_id.user_id); },
        },
      };
      try { return await run(tx); } finally { unlock?.(); }
    } } },
  });
  return { activity, members, change: (id, intent) => model.changeActivityParticipation(id, activity.id, intent) };
}

test('join/leave counts confirmed rows, rejects duplicates and serializes contenders for the final place', async () => {
  const { activity, members, change } = participationFixture();
  assert.equal(members.size, 1);
  assert.equal((await change('person-1', 'join')).status, 'success');
  assert.equal(members.size, 2);
  assert.equal((await change('person-1', 'join')).status, 'error');
  assert.equal(members.size, 2);
  const outcomes = await Promise.all(Array.from({ length: 12 }, (_, index) => change(`contender-${index}`, 'join')));
  assert.equal(outcomes.filter(outcome => outcome.status === 'success').length, 6);
  assert.equal(members.size, 8);
  assert.equal(activity.status, 'FULL');
  assert.equal((await change('person-1', 'leave')).status, 'success');
  assert.equal(members.size, 7);
  assert.equal(activity.status, 'OPEN');
  assert.equal((await change(activity.creator_id, 'leave')).status, 'error');
  activity.status = 'CANCELLED';
  assert.equal((await change('late', 'join')).status, 'error');
});

test('direct participation service denies restricted and blocked plans before any participant write', async () => {
  for (const plan of [
    activityFixture({ invite_visibility: 'FOLLOWERS_FRIENDS' }),
    activityFixture({ users: activeUser({ status: 'SUSPENDED' }) }),
    activityFixture({ community_id: 'hidden', communities: { users: activeUser(), owner_id: 'host', community_members: [], visibility: 'PRIVATE' } }),
    activityFixture({ users: activeUser({ blocks_blocks_blocker_idTousers: [{ blocked_id: viewer }] }) }),
  ]) {
    const fixture = participationFixture(plan);
    assert.equal((await fixture.change(viewer, 'join')).status, 'error');
    assert.equal(fixture.members.size, 1);
  }
});

test('activity and invitation feed cards use the supplied confirmed count without adding the organizer', () => {
  const { mapPostRecordToPost } = load('lib/post-mappers.ts');
  for (const count of [1, 2, 8]) {
    const post = {
      users: { id: 'host', username: 'host' }, post_likes: [], post_saves: [], post_comments: [],
      activities: { ...activityFixture(), _count: { activity_participants: count } },
    };
    assert.equal(mapPostRecordToPost({ ...post, post_type: 'ACTIVITY_POST' }, viewer).activityPost.goingCount, count);
    assert.equal(mapPostRecordToPost({ ...post, post_type: 'INVITE_POST' }, viewer).invite.joinedCount, count);
  }
});

test('AI search sends public candidates without viewer context or raw post previews', async () => {
  let prompt;
  const privateViewer = {
    id: viewer, profiles: { profile_visibility: 'PRIVATE', bio: 'viewer-private-marker', city: 'viewer-city-marker' },
    user_interests: [{ interest_id: 'private', interests: { name: 'viewer-interest-marker' } }],
  };
  const candidates = [activityFixture({ title: 'Public plan', location_text: 'exact-free-form-location-marker' }), activityFixture({ title: 'restricted-plan-marker', invite_visibility: 'FOLLOWERS_FRIENDS' })];
  const query = load('lib/ai/services/ai-search.ts', {
    process: { env: { GEMINI_API_KEY: 'synthetic-provider-key' } },
    'zod': { z: require('zod').z },
    '@google/genai': {
      GoogleGenAI: class {
        models = { generateContent: async input => { prompt = input.contents; return { text: '{"results":[]}' }; } };
      },
      Type: { OBJECT: 'OBJECT', ARRAY: 'ARRAY', STRING: 'STRING', NUMBER: 'NUMBER' },
    },
    '@/lib/prisma-generated': { activity_status: { OPEN: 'OPEN' }, community_visibility: { PUBLIC: 'PUBLIC' }, invite_visibility: { PUBLIC: 'PUBLIC' }, profile_visibility: { PUBLIC: 'PUBLIC' } },
    '@/lib/community-categories': {}, '@/lib/user-match': {},
    '@/lib/user-projections': projections, '@/server/content-access': access,
    '@/lib/prisma': { prisma: {
      users: { findUnique: async () => privateViewer, findMany: async () => [] },
      communities: { findMany: async () => [] },
      activities: { findMany: async ({ where }) => candidates.filter(activity => matchesWhere(activity, where)).map(activity => ({
        ...activity, _count: { activity_participants: 1 },
      })) },
    } },
  });
  await query.runAiSearch(viewer, 'Any upcoming plans?');
  assert.match(prompt, /Public plan/);
  assert.doesNotMatch(prompt, /viewer-private-marker|viewer-city-marker|viewer-interest-marker|restricted-plan-marker|recentPublicPosts|exact-free-form-location-marker/);
});

test('AI search API returns a generic error when its provider fails', async () => {
  const { POST } = load('app/api/ai-search/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options?.status }) } },
    'zod': { z: require('zod').z },
    '@/lib/session': { getSessionUserId: async () => viewer },
    '@/lib/ai/services/ai-search': { runAiSearch: async () => { throw new Error('synthetic provider detail'); } },
  });
  const response = await POST({ json: async () => ({ query: 'Any upcoming plans?' }) });
  assert.equal(response.status, 500);
  assert.equal(response.body.error, 'AI Search is unavailable right now.');
});

const syntheticIdentity = { id: "synthetic-auth-id", email: "Person@Example.invalid", email_confirmed_at: "2026-01-01" };
const syntheticAppUser = { id: "retained-app-id", status: "ACTIVE", profiles: { full_name: "Synthetic Person" } };
const providerConfig = { origin: "https://irl.example.invalid", url: "https://provider.example.invalid", key: "synthetic" };
const mockRedirect = url => { throw new Error(`redirect:${url}`); };

function identityModule(users, verified, compare = async () => false) {
  return load("lib/auth/identity.ts", {
    bcrypt: { compare },
    "node:crypto": { randomUUID: () => "00000000-0000-4000-8000-000000000001" },
    "@/lib/prisma": { prisma: { users } },
    "./supabase-server": { verifiedSupabaseUser: async () => verified },
  });
}

test("confirmed identities keep the linked app ID and route by account status and onboarding", async () => {
  let account = syntheticAppUser;
  const identity = identityModule({ findUnique: async ({ where }) => {
    assert.equal(where.supabase_auth_id, syntheticIdentity.id);
    return account;
  } });
  assert.equal(await identity.resolveVerifiedIdentity({ ...syntheticIdentity, email_confirmed_at: undefined }), "/login?notice=unavailable");
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/home");
  account = { ...account, profiles: null };
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/onboarding");
  account = { ...account, status: "SUSPENDED" };
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/login?notice=unavailable");
});

test("matching email never links automatically or duplicates an already-linked account", async () => {
  let match = { status: "ACTIVE", supabase_auth_id: null };
  const identity = identityModule({ findUnique: async ({ where }) => {
    if (where.supabase_auth_id) return null;
    assert.equal(where.email, syntheticIdentity.email.toLowerCase());
    return match;
  } });
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/auth/link");
  match = { ...match, supabase_auth_id: "other-provider-id" };
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/login?notice=unavailable");
  match = { status: "SUSPENDED", supabase_auth_id: null };
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/login?notice=unavailable");
});

test("new verified identities provision a single app user and concurrent provisioning rereads the match", async () => {
  let creates = 0;
  let reads = 0;
  const identity = identityModule({
    findUnique: async ({ where }) => where.supabase_auth_id && ++reads === 3 ? syntheticAppUser : null,
    create: async ({ data, select }) => {
      assert.equal(data.supabase_auth_id, syntheticIdentity.id);
      assert.equal(data.email, syntheticIdentity.email.toLowerCase());
      assert.equal(data.password_hash, "supabase-managed");
      assert.match(data.username, /^member_/);
      assert.equal(data.id, undefined);
      assert.equal(select.id, true);
      if (++creates === 2) throw Object.assign(new Error("synthetic uniqueness conflict"), { code: "P2002" });
      return { id: "provisioned-id" };
    },
  });
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/onboarding");
  assert.equal(await identity.resolveVerifiedIdentity(syntheticIdentity), "/home");
});

test("legacy claims require the existing password and a conditional link preserving the app ID", async () => {
  let changes = 0;
  let writeCount = 0;
  const identity = identityModule({
    findUnique: async ({ where }) => {
      assert.equal(where.email, syntheticIdentity.email.toLowerCase());
      assert.equal(where.status, "ACTIVE");
      assert.equal(where.AND[0].supabase_auth_id, null);
      return { ...syntheticAppUser, password_hash: "synthetic-marker" };
    },
    updateMany: async ({ where, data }) => {
      changes++;
      assert.equal(where.id, syntheticAppUser.id);
      assert.equal(where.status, "ACTIVE");
      assert.equal(where.supabase_auth_id, null);
      assert.equal(where.password_hash, "synthetic-marker");
      assert.equal(data.id, undefined);
      assert.equal(data.supabase_auth_id, syntheticIdentity.id);
      assert.equal(data.password_hash, undefined);
      return { count: writeCount };
    },
  }, null, async (password, stored) => password === "synthetic-proof" && stored === "synthetic-marker");
  assert.equal(await identity.linkLegacyAccount({ ...syntheticIdentity, email_confirmed_at: undefined }, "synthetic-proof"), null);
  assert.equal(await identity.linkLegacyAccount(syntheticIdentity, "wrong"), null);
  assert.equal(changes, 0);
  assert.equal(await identity.linkLegacyAccount(syntheticIdentity, "synthetic-proof"), null);
  writeCount = 1;
  assert.equal(await identity.linkLegacyAccount(syntheticIdentity, "synthetic-proof"), "/home");
  assert.equal(changes, 2);
});

test("protected identity requires an active link and rejects missing, wrong-subject and stale claims", async () => {
  let claims;
  let record = null;
  const verified = { user: syntheticIdentity, client: { auth: { getClaims: async () => ({ data: claims && { claims } }) } } };
  const users = { findUnique: async ({ where }) => {
    assert.equal(where.status, "ACTIVE");
    assert.equal(where.supabase_auth_id, syntheticIdentity.id);
    return record;
  } };
  assert.equal(await identityModule({}, null).getSupabaseApplicationUserId(), null);
  const identity = identityModule(users, verified);
  assert.equal(await identity.getSupabaseApplicationUserId(), null);
  record = { id: syntheticAppUser.id, auth_tokens_valid_after: new Date(2000) };
  assert.equal(await identity.getSupabaseApplicationUserId(), null);
  claims = { sub: syntheticIdentity.id, iat: 1 };
  assert.equal(await identity.getSupabaseApplicationUserId(), null);
  claims = { sub: "wrong-id", iat: 2 };
  assert.equal(await identity.getSupabaseApplicationUserId(), null);
  claims = { sub: syntheticIdentity.id, iat: 2 };
  assert.equal(await identity.getSupabaseApplicationUserId(), syntheticAppUser.id);
});

function authRoute(file, server, identity = {}) {
  return load(file, {
    "next/server": { NextResponse: { redirect: (url, options) => ({ url, options, cookies: { set(...args) { this.entry = args; } } }) } },
    "@/lib/auth/config": { authConfig: () => providerConfig, RECOVERY_COOKIE: "test-recovery-cookie" },
    "@/lib/auth/supabase-server": server,
    "@/lib/auth/identity": identity,
  });
}

test("OAuth cancellation and malformed exchanges use fixed destinations without provider diagnostics", async () => {
  let calls = 0;
  const route = authRoute("app/auth/callback/route.ts", {
    serverAuthClient: async () => ({ auth: { exchangeCodeForSession: async () => {
      calls++;
      return { error: { message: "synthetic private diagnostic" }, data: { session: null } };
    } } }),
  });
  const request = query => ({ nextUrl: new URL(`https://wrong-host.invalid/auth/callback${query}`) });
  const cancelled = await route.GET(request("?from=register&error=access_denied&next=https://wrong-host.invalid/"));
  assert.equal(cancelled.url.href, providerConfig.origin + "/register?notice=cancelled");
  assert.equal(cancelled.options.headers["Cache-Control"], "private, no-store");
  assert.equal(calls, 0);
  assert.equal((await route.GET(request("?from=register"))).url.pathname, "/register");
  const failed = await route.GET(request("?from=/external&code=synthetic"));
  assert.equal(failed.url.href, providerConfig.origin + "/login?notice=oauth");
  assert.equal(calls, 1);
});

test("SSR refresh forwards refreshed cookies to the request and browser without cache reuse", async () => {
  const current = new Map([["synthetic-auth-cookie", "old"]]);
  const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax" };
  const route = load("proxy.ts", {
    "@/lib/auth/config": { authConfig: () => providerConfig, AUTH_COOKIE: "synthetic-auth-cookie", isAuthCookie: name => name === "synthetic-auth-cookie" },
    "@supabase/ssr": { createServerClient: (_url, _key, { cookies, cookieOptions: options }) => {
      assert.equal(options.httpOnly, true);
      assert.equal(options.secure, true);
      assert.equal(cookies.getAll()[0].value, "old");
      return { auth: { getClaims: async () => cookies.setAll([
        { name: "synthetic-auth-cookie", value: "refreshed", options: cookieOptions },
      ], { "Cache-Control": "no-store" }) } };
    } },
    "next/server": { NextResponse: { next: () => ({ headers: new Map(), cookies: new Map() }) } },
  });
  const response = await route.proxy({ cookies: {
    getAll: () => Array.from(current, ([name, value]) => ({ name, value })),
    set: (name, value) => current.set(name, value),
  } });
  assert.equal(current.get("synthetic-auth-cookie"), "refreshed");
  assert.equal(response.cookies.get("synthetic-auth-cookie"), "refreshed");
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
});

test("recovery confirmation stages an HTTP-only token for POST without verifying on GET", async () => {
  const route = authRoute("app/auth/confirm/route.ts", {});
  const request = query => ({ nextUrl: new URL(`${providerConfig.origin}/auth/confirm${query}`) });
  const invalid = await route.GET(request("?type=recovery&token_hash=wrong"));
  assert.equal(invalid.url.href, providerConfig.origin + "/reset-password?notice=expired");
  const staged = await route.GET(request("?type=recovery&token_hash=synthetic-token-marker-123456"));
  assert.equal(staged.url.href, providerConfig.origin + "/reset-password");
  assert.equal(staged.options.headers["Referrer-Policy"], "no-referrer");
  const [name, , options] = staged.cookies.entry;
  assert.equal(name, "test-recovery-cookie");
  assert.equal(options.httpOnly, true);
  assert.equal(options.secure, true);
  assert.equal(options.maxAge, 900);
});

test("email verification requires a confirmed identity and leaves an existing browser session alone", async () => {
  let signedIn = true;
  const route = authRoute("app/auth/confirm/route.ts", {
    verifiedSupabaseUser: async () => signedIn ? { user: syntheticIdentity } : null,
    serverAuthClient: async () => ({ auth: { verifyOtp: async ({ type }) => {
      assert.equal(type, "email");
      signedIn = true;
      return { data: { session: {} } };
    } } }),
  }, { resolveVerifiedIdentity: async user => {
    assert.equal(user, syntheticIdentity);
    return "/onboarding";
  } });
  const request = { nextUrl: new URL(providerConfig.origin + "/auth/confirm?type=email&token_hash=synthetic-token-marker-123456") };
  assert.equal((await route.GET(request)).url.href, providerConfig.origin + "/login?notice=signout-first");
  signedIn = false;
  assert.equal((await route.GET(request)).url.pathname, "/onboarding");
});

test("Supabase password login sanitizes errors and only routes after a verified identity", async () => {
  let allowed = false;
  const login = load("lib/auth/login.ts", {
    "next/navigation": { redirect: mockRedirect },
    "./identity": { resolveVerifiedIdentity: async user => {
      assert.equal(user, syntheticIdentity);
      return "/home";
    } },
    "./supabase-server": {
      serverAuthClient: async () => ({ auth: { signInWithPassword: async ({ email }) => {
        assert.equal(email, syntheticIdentity.email.toLowerCase());
        return allowed ? { error: null } : { error: { message: "synthetic private diagnostic" } };
      } } }),
      verifiedSupabaseUser: async () => ({ user: syntheticIdentity }),
    },
  });
  const invalid = await login.supabaseLogin(syntheticIdentity.email, "synthetic");
  assert.equal(invalid.message, "Unable to log in. Check your details and confirm your email.");
  allowed = true;
  await assert.rejects(login.supabaseLogin(syntheticIdentity.email, "synthetic"), /redirect:\/home/);
});

test("recovery POST consumes the staged token once and revokes older application sessions", async () => {
  let staged = true;
  let valid = false;
  const operations = [];
  const zod = require("zod");
  const validation = load("lib/validation.ts", {
    zod,
    "@/lib/prisma-generated": require("@prisma/client"),
    "@/lib/post-types": load("lib/post-types.ts"),
  });
  const action = load("actions/supabase-auth.ts", {
    zod,
    "@/lib/validation": validation,
    "@/lib/auth/config": { RECOVERY_COOKIE: "synthetic-recovery-cookie" },
    "@/lib/auth/providers": {},
    "next/navigation": { redirect: mockRedirect },
    "next/headers": { cookies: async () => ({
      get: () => staged ? { value: "synthetic-recovery-marker" } : undefined,
      delete: () => { staged = false; },
    }) },
    "@/lib/auth/identity": { rejectOldAppTokens: async id => {
      assert.equal(id, syntheticIdentity.id);
      operations.push("cutoff");
    } },
    "@/lib/auth/supabase-server": {
      recoveryAuthClient: () => ({ auth: {
        verifyOtp: async ({ type }) => {
          assert.equal(staged, false);
          assert.equal(type, "recovery");
          return valid ? { data: { session: {}, user: syntheticIdentity } } : { error: new Error("synthetic expired diagnostic") };
        },
        updateUser: async () => { operations.push("update"); return {}; },
        signOut: async ({ scope }) => { operations.push(scope); return {}; },
      } }),
      endSupabaseSession: async () => { operations.push("cleanup"); },
    },
  });
  const form = { get: () => "Synthetic1!" };
  await assert.rejects(action.resetPasswordAction({}, form), /redirect:\/reset-password\?notice=expired/);
  assert.deepEqual(operations, []);
  valid = true;
  staged = true;
  await assert.rejects(action.resetPasswordAction({}, form), /redirect:\/login\?notice=reset/);
  assert.deepEqual(operations, ["cutoff", "update", "global", "cutoff", "cleanup"]);
  await assert.rejects(action.resetPasswordAction({}, form), /redirect:\/reset-password\?notice=expired/);
});

test("configured Supabase discovers Google and Apple without redundant opt-in flags", async () => {
  const env = {
    NEXT_PUBLIC_SUPABASE_URL: "https://auth.example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "synthetic-publishable-key",
    IRL_AUTH_SITE_URL: "http://localhost:3000",
  };
  const config = load("lib/auth/config.ts", { process: { env } });
  let requests = 0;
  let external = { google: true, apple: false };
  const providers = load("lib/auth/providers.ts", {
    "./config": config,
    fetch: async (url, options) => {
      requests++;
      assert.equal(url.href, "https://auth.example.invalid/auth/v1/settings");
      assert.equal(options.headers.apikey, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
      return { ok: true, json: async () => ({ external }) };
    },
  });
  const read = async () => ({ ...await providers.socialProviderAvailability() });
  assert.deepEqual(await read(), { google: false, apple: false });
  assert.equal(requests, 0);
  env.IRL_AUTH_MODE = "supabase";
  assert.deepEqual(await read(), { google: true, apple: false });
  external = { google: true, apple: true };
  env.IRL_AUTH_GOOGLE = "false";
  assert.deepEqual(await read(), { google: false, apple: true });
});

test("unreachable provider settings and unsafe callback origins keep social sign-in unavailable", async () => {
  const env = {
    IRL_AUTH_MODE: "supabase",
    NEXT_PUBLIC_SUPABASE_URL: "https://auth.example.invalid",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "synthetic-publishable-key",
    IRL_AUTH_SITE_URL: "http://localhost:3000",
  };
  const config = load("lib/auth/config.ts", { process: { env } });
  let requests = 0;
  const providers = load("lib/auth/providers.ts", {
    "./config": config,
    fetch: async () => {
      requests++;
      throw new Error("synthetic service outage");
    },
  });
  assert.deepEqual({ ...await providers.socialProviderAvailability() }, { google: false, apple: false });
  assert.equal(requests, 1);
  env.IRL_AUTH_SITE_URL = "http://remote.example.invalid";
  assert.deepEqual({ ...await providers.socialProviderAvailability() }, { google: false, apple: false });
  assert.equal(requests, 1);
});

test("theme preference is limited to light, dark and system", () => {
  const { parseThemePreference } = load("lib/theme.ts");
  assert.equal(parseThemePreference("light"), "light");
  assert.equal(parseThemePreference("dark"), "dark");
  for (const value of [undefined, null, "system", "DARK", "dark; Path=/"]) {
    assert.equal(parseThemePreference(value), "system");
  }
});


const homeFeed = load("lib/home-feed.ts");
const homeAccess = load("server/content-access.ts");
const homeFilters = load("server/home-filters.ts", { "@/server/content-access": homeAccess });

test("Home Following adds the outgoing follow condition inside the post privacy policy", () => {
  const viewer = "synthetic-viewer";
  const extra = homeFilters.followingFeedFilter(viewer, homeFeed.parseHomeFeedTab("following"));
  const where = homeAccess.visiblePostWhere(viewer, extra);
  assert.equal(where.AND[0].users.is.follows_follows_following_idTousers.some.follower_id, viewer);
  assert.equal(where.users.is.status, "ACTIVE");
  assert.equal(where.users.is.blocks_blocks_blocked_idTousers.none.blocker_id, viewer);
  assert.equal(where.users.is.blocks_blocks_blocker_idTousers.none.blocked_id, viewer);
  assert.equal(where.AND[1].OR[1].communities.is.OR[0].visibility, "PUBLIC");
  assert.equal(where.AND[2].OR[1].activities.is.AND.length, 2);
  assert.deepEqual(Object.keys(homeFilters.followingFeedFilter(viewer, homeFeed.parseHomeFeedTab("invalid"))), []);
});

test("Home nearby uses the authorized future activity predicate and the viewer's city", () => {
  const now = new Date("2026-12-26T12:30:00Z");
  const viewer = "synthetic-viewer";
  assert.equal(homeFilters.homeNearbyWhere(viewer, " ", "Serbia", now), null);
  const nearby = homeFilters.homeNearbyWhere(viewer, " Belgrade ", "Serbia", now);
  const allowed = homeAccess.upcomingActivityWhere(viewer, now);
  for (const key of Object.keys(allowed)) {
    assert.equal(JSON.stringify(nearby[key]), JSON.stringify(allowed[key]));
  }
  assert.equal(nearby.city.equals, "Belgrade");
  assert.equal(nearby.city.mode, "insensitive");
  assert.equal(nearby.creator_id.not, viewer);
  assert.equal(nearby.activity_participants.none.user_id, viewer);
  assert.equal(nearby.OR[1].country.equals, "Serbia");
});

test("Home plans use hosting and confirmed participation with the same authorization rules", () => {
  const viewer = "synthetic-viewer";
  const now = new Date("2026-12-26T12:30:00Z");
  const plans = homeFilters.homePlansWhere(viewer, now);
  const { OR, ...eligibility } = plans;
  assert.equal(OR[0].creator_id, viewer);
  assert.equal(OR[1].activity_participants.some.user_id, viewer);
  assert.equal(JSON.stringify(eligibility), JSON.stringify(homeAccess.upcomingActivityWhere(viewer, now)));
});

test("Home activity dates bucket local today and tomorrow through a daylight saving transition", () => {
  const now = new Date("2026-03-28T22:30:00Z");
  const today = new Date("2026-03-28T22:45:00Z");
  const tomorrow = new Date("2026-03-29T14:00:00Z");
  const later = new Date("2026-03-30T14:00:00Z");
  assert.deepEqual([today, tomorrow, later].map(start => homeFeed.homeActivityPriority(start, now)), [0, 1, 2]);
  assert.equal(homeFeed.formatHomeActivityTime(tomorrow, now), "Tomorrow · 16:00");
});

test("Home match colors change at 70 and 85 percent", () => {
  assert.deepEqual([0, 69, 70, 84, 85, 100].map(homeFeed.homeMatchTone), [
    "low", "low", "medium", "medium", "high", "high",
  ]);
});

test("Home plan previews project the viewer's actual participation and omit private fields", () => {
  const { mapPostRecordToPost } = load("lib/post-mappers.ts");
  const record = {
    id: "post",
    post_type: "ACTIVITY_POST",
    content: "Synthetic post",
    location_text: "Synthetic location",
    created_at: new Date(),
    users: { id: "host", username: "synthetic", profiles: null, ...privateFields },
    activities: {
      ...privateFields, id: "plan", creator_id: "host", title: "Plan", status: "OPEN",
      start_time: new Date(Date.now() + 3600_000),
      activity_participants: [{ user_id: "host" }, { user_id: "attendee" }],
      _count: { activity_participants: 2 },
    },
    communities: { id: "community", name: "Synthetic community", slug: "synthetic", ...privateFields },
    post_likes: [], post_saves: [], post_comments: [], poll_options: [], poll_votes: [],
  };
  const host = mapPostRecordToPost(record, "host");
  const attendee = mapPostRecordToPost(record, "attendee");
  const visitor = mapPostRecordToPost(record, "visitor");
  assert.equal(host.activity.viewerStatus, "hosting");
  assert.equal(attendee.activity.viewerStatus, "joined");
  assert.equal(visitor.activity.viewerStatus, null);
  assert.equal(attendee.activityPost.goingCount, 2);
  assert.equal(attendee.locationText, "Synthetic location");
  for (const { activityPost, ...post } of [host, attendee, visitor]) {
    const { status, ...plan } = activityPost;
    assert.equal(status, "open");
    assertSafe({ ...post, activityPost: plan });
  }
});

const planRules = load("lib/plans.ts", {
  zod: require("zod"),
  "@/lib/image-upload": load("lib/image-upload.ts"),
});

test("the plan form validates required fields, audiences and Belgrade wall times", () => {
  const valid = {
    title: "Synthetic plan", description: "", categoryId: "6f1a4d0f-12ad-40f1-b869-484d871457b9",
    day: "2099-06-05", time: "18:30", venue: "Fixture venue", city: "Belgrade", country: "Serbia",
    capacity: "8", audience: "public", communityId: "",
  };
  const now = new Date("2026-12-26T10:00:00Z");
  const parsed = planRules.validatePlanForm(valid, now);
  assert.equal(parsed.startsAt.toISOString(), "2099-06-05T16:30:00.000Z");
  assert.equal(Object.keys(parsed.errors).length, 0);
  const invalid = planRules.validatePlanForm({ ...valid, venue: "", capacity: "0", audience: "community" }, now);
  assert.ok(invalid.errors.venue);
  assert.ok(invalid.errors.capacity);
  assert.ok(invalid.errors.communityId);
  assert.equal(planRules.planDateTime("2026-03-29", "02:30"), null);
  assert.equal(planRules.planDateTime("2026-02-31", "14:00"), null);
  assert.ok(planRules.validatePlanForm({ ...valid, day: "2026-12-25" }, now).errors.time);
});

test("restricted plan covers reject public uploads and public covers validate file type and size", () => {
  const image = { size: 1024, type: "image/png" };
  assert.equal(planRules.planCoverError(image, true), null);
  assert.match(planRules.planCoverError(image, false), /restricted plans/i);
  assert.match(planRules.planCoverError({ ...image, type: "image/svg+xml" }, true), /Choose a JPG/);
  assert.match(planRules.planCoverError({ ...image, size: 6 * 1024 * 1024 }, true), /5MB/);
});

test("expired and cancelled plans preserve confirmed membership when a leave is requested", async () => {
  for (const ended of [
    { status: "CANCELLED" },
    { status: "COMPLETED" },
    { start_time: new Date("2000-01-01") },
  ]) {
    const fixture = participationFixture(activityFixture(ended));
    fixture.members.add("person-1");
    assert.equal((await fixture.change("person-1", "leave")).status, "error");
    assert.equal(fixture.members.size, 2);
  }
});

const planReads = load("server/plan-queries.ts", {
  "@/lib/prisma": { prisma: {} },
  "@/server/content-access": access,
});

test("My Plans combines the existing visibility policy with ownership or confirmed participation and history", () => {
  const now = new Date("2026-12-26T10:00:00Z");
  const upcoming = planReads.myPlansWhere(viewer, now, false);
  const past = planReads.myPlansWhere(viewer, now, true);
  assert.equal(JSON.stringify(upcoming.AND[0]), JSON.stringify(access.visibleActivityWhere(viewer)));
  assert.equal(upcoming.AND[1].OR[0].creator_id, viewer);
  assert.equal(upcoming.AND[1].OR[1].activity_participants.some.user_id, viewer);
  assert.equal(upcoming.AND[2].start_time.gt, now);
  assert.equal(past.AND[2].OR[0].status.in[0], "CANCELLED");
  assert.equal(past.AND[2].OR[1].start_time.lte, now);
});

function planMutationFixture(overrides = {}) {
  const writes = [];
  const activity = {
    id: "dfa4e56a-84c4-4557-813d-fa24e73402d3",
    creator_id: "host", status: "OPEN", start_time: new Date("2099-01-01"),
    max_participants: 8, location_text: null, city: null, country: null, _count: { activity_participants: 4 },
    ...overrides,
  };
  const tx = {
    activities: {
      findFirst: async ({ where }) => {
        assert.equal(where.id, activity.id);
        assert.equal(where.users.is.status, "ACTIVE");
        return where.creator_id === activity.creator_id ? activity : null;
      },
      update: async ({ data }) => writes.push(data),
    },
    posts: { updateMany: async ({ where, data }) => {
      assert.equal(where.activity_id, activity.id);
      assert.equal(where.author_id, activity.creator_id);
      writes.push(data);
    } },
    activity_public_locations: {
      upsert: async ({ create }) => writes.push(create),
      deleteMany: async ({ where }) => writes.push({ removePin: where.activity_id }),
    },
  };
  const actions = load("server/plan-mutations.ts", {
    "@/lib/prisma": { prisma: { activities: { create: async (query) => { writes.push(query.data); return { id: activity.id }; } } } },
    "@/lib/plans": planRules,
    "@/server/plan-queries": planReads,
    "@/server/activity-map-config": { hasPublicPlanLocations: async () => true, hasPublicLocationDetails: async () => true },
    "@/server/discover-map-invalidation": { invalidateDiscoverMap: async () => {} },
    "@/server/activity-participation": { inLockedActivity: async (id, run) => {
      assert.equal(id, activity.id);
      return await run(tx);
    } },
    "next/cache": {},
  });
  return { activity, actions, writes };
}

test("publication creates the organizer row and announcement in one nested write", async () => {
  const { actions, writes } = planMutationFixture();
  await actions.publishPlan({ creator_id: "host", title: "Synthetic plan", max_participants: 1, start_time: new Date("2099-01-01") });
  assert.equal(writes.length, 1);
  assert.equal(writes[0].status, "FULL");
  assert.equal(writes[0].activity_participants.create.user_id, "host");
  assert.equal(writes[0].posts.create.author_id, "host");
});

const discoverRules = load("lib/discover.ts");

test("Discover uses Belgrade calendar days, including DST and a strict seven-day cutoff", () => {
  const now = new Date("2026-03-28T22:20:00Z");
  const zone = "Europe/Belgrade";
  const window = time => discoverRules.discoverDayWindow(now, zone, time);
  assert.equal(window("today").end.toISOString(), "2026-03-28T23:00:00.000Z");
  assert.equal(window("tomorrow").start.toISOString(), "2026-03-28T23:00:00.000Z");
  assert.equal(window("tomorrow").end.toISOString(), "2026-03-29T22:00:00.000Z");
  assert.equal(window("two").start.toISOString(), now.toISOString());
  assert.equal(window("two").end.toISOString(), "2026-03-29T22:00:00.000Z");
  assert.equal(window("seven").end.toISOString(), "2026-04-03T22:00:00.000Z");
});

test("Discover preserves shared URL filters and bounds coordinates within the selected city", () => {
  const filters = discoverRules.readDiscoverFilters(new URLSearchParams("tab=plans&q=photo&city=belgrade&category=outdoors&time=today"));
  const back = discoverRules.discoverHref({ ...filters, view: "map" });
  assert.equal(back, "/explore?view=map&tab=events&q=photo&city=belgrade&category=outdoors&time=today");
  const bounds = discoverRules.discoverCities[0].bounds;
  assert.equal(discoverRules.parseViewport("NaN,44,21,45", bounds), null);
  assert.equal(discoverRules.parseViewport("19,44,20,45", bounds), null);
  assert.deepEqual(JSON.stringify(discoverRules.parseViewport("18,41,22,48", bounds)), JSON.stringify(bounds));
  for (const value of ["0,0", "Infinity,44.8", "20.4,", "20.4,44.8,99"]) {
    assert.ok(discoverRules.parsePublicPin(value, "Public square", "Beograd", "", true).error);
  }
  assert.ok(discoverRules.parsePublicPin("20.45,44.81", "Public square", "Belgrade", "", false).error);
  assert.ok(discoverRules.parsePublicPin("20.45,44.81", "Public square", "Belgrade", "United States", true).error);
  assert.equal(discoverRules.parsePublicPin("20.45,44.81", "Public square", "Beograd", "Serbia", true).point.latitude, 44.81);
});

test("Map queries accept eligible full plans but exclude restricted, past, cancelled and seven-day-boundary plans", () => {
  const { discoverPlanWhere } = load("server/discover.ts", {
    "@/lib/discover": discoverRules, "@/lib/community-categories": {}, "@/lib/plans": planRules,
    "@/lib/prisma": {}, "@/lib/user-match": {}, "@/server/content-access": access, "@/server/queries": {},
    "@/server/business": {}, "@/server/connections": {}, "@/server/sprint-five": {},
    "@/lib/now-mode": nowMode, "@/server/now-interests": {},
  });
  const now = new Date("2026-12-26T10:00:00Z");
  const filters = discoverRules.readDiscoverFilters(new URLSearchParams("time=seven&city=belgrade"));
  const window = discoverRules.discoverDayWindow(now, "Europe/Belgrade", "seven");
  const map = discoverPlanWhere(viewer, filters, now, true);
  const future = { city: "Beograd", location_text: "Public square", start_time: new Date("2026-12-27T12:00:00Z") };
  assert.equal(matchesWhere(activityFixture({ ...future, status: "FULL" }), map), true);
  for (const overrides of [
    { status: "CANCELLED" }, { status: "COMPLETED" }, { start_time: now }, { start_time: window.end },
    { invite_visibility: "FOLLOWERS_FRIENDS", users: activeUser({ follows_follows_follower_idTousers: [{ following_id: viewer }] }) },
    { community_id: "private", communities: { users: activeUser(), owner_id: viewer, visibility: "PRIVATE", community_members: [] } },
    { users: activeUser({ status: "SUSPENDED" }) },
    { users: activeUser({ blocks_blocks_blocker_idTousers: [{ blocked_id: viewer }] }) },
  ]) assert.equal(matchesWhere(activityFixture({ ...future, ...overrides }), map), false);
  const list = discoverPlanWhere(viewer, { ...filters, time: "" }, now);
  assert.equal(matchesWhere(activityFixture({ ...future, start_time: window.end, location_text: null }), list), true);
});

test("Map groups nearby pins for the same venue and preserves its different plans", () => {
  const row = (id, venue, longitude) => ({ id, venue, point: { longitude, latitude: 44.81 } });
  const grouped = discoverRules.groupMapVenues([
    row("1", "Public Square", 20.45), row("2", " public  square ", 20.4502),
    row("3", "Public Square", 20.48), row("4", "Museum", 20.4501), row("5", null, 20.45),
  ]);
  assert.equal(grouped.length, 3);
  assert.equal(grouped[0].plans.map(({ id }) => id).join(","), "1,2");
});

test("Map endpoint authenticates before querying and hides database details", async () => {
  let queries = 0;
  const route = userId => load("app/api/discover/map/route.ts", {
    "next/server": { NextResponse: { json: (body, opts) => ({ body, ...opts }) } },
    "@/lib/discover": discoverRules, "@/lib/session": { getSessionUserId: async () => userId },
    "@/server/activity-map-config": { hasPublicPlanLocations: async () => true },
    "@/server/discover": { getDiscoverMap: async () => { queries++; throw new Error("synthetic DB credential marker"); } },
  });
  assert.equal((await route(null).GET({ url: "http://localhost/" })).status, 401);
  assert.equal((await route(viewer).GET({ url: "http://localhost/?bounds=broken" })).status, 400);
  assert.equal(queries, 0);
  const failure = await route(viewer).GET({ url: "http://localhost/?bounds=20,44,21,45" });
  assert.equal(failure.status, 503);
  assert.equal(failure.headers["Cache-Control"], "private, no-store");
  assert.doesNotMatch(JSON.stringify(failure), /credential marker/);
});

test("Creating a pin is atomic with publication and only a public host can edit it", async () => {
  const pin = { latitude: 44.812, longitude: 20.456 };
  const plan = { creator_id: "host", title: "Pinned plan", start_time: new Date("2099-01-01"), max_participants: 8 };
  const changes = { title: plan.title, description: "", location_text: "Public square", start_time: plan.start_time, publicPin: pin };
  const { actions, activity, writes } = planMutationFixture({ invite_visibility: "PUBLIC" });
  await actions.publishPlan(plan, pin);
  assert.deepEqual({ ...writes[0].activity_public_locations.create }, pin);
  assert.equal((await actions.managePlan("guest", activity.id, changes)).status, "error");
  assert.equal(writes.length, 1);
  assert.equal((await actions.managePlan("host", activity.id, changes)).status, "success");
  assert.ok(writes.some(write => write.latitude === pin.latitude && write.activity_id === activity.id));
  assert.equal((await actions.managePlan("host", activity.id, { ...changes, publicPin: null })).status, "success");
  assert.ok(writes.some(write => write.removePin === activity.id));
  const restricted = planMutationFixture({ invite_visibility: "FOLLOWERS_FRIENDS" });
  assert.equal((await restricted.actions.managePlan("host", restricted.activity.id, changes)).status, "error");
  assert.equal(restricted.writes.length, 0);
});

test("host writes enforce ownership and the confirmed capacity floor under the activity lock", async () => {
  const { activity, actions, writes } = planMutationFixture();
  const changes = { title: "Fixture", description: "", start_time: new Date("2099-01-02"), location_text: "New venue" };
  assert.equal((await actions.managePlan("visitor", activity.id, changes)).status, "error");
  assert.equal((await actions.managePlan("visitor", activity.id, null)).status, "error");
  assert.equal((await actions.managePlan("host", activity.id, { ...changes, max_participants: 3 })).status, "error");
  assert.equal(writes.length, 0);
  assert.equal((await actions.managePlan("host", activity.id, { ...changes, max_participants: 4 })).status, "success");
  assert.equal(writes[0].status, "FULL");
  const announcement = writes.find(write => write.starts_at);
  assert.equal(announcement.max_participants, 4);
  assert.equal(announcement.location_text, "New venue");
  assert.ok(writes.some(write => write.removePin === activity.id));
});

test("host cancellation preserves history and historical plans reject editing", async () => {
  const { activity, actions, writes } = planMutationFixture();
  assert.equal((await actions.managePlan("host", activity.id, null)).status, "success");
  assert.equal(writes.length, 1);
  assert.deepEqual(Object.keys(writes[0]), ["status"]);
  assert.equal(writes[0].status, "CANCELLED");
  activity.status = "CANCELLED";
  assert.equal((await actions.managePlan("host", activity.id, null)).status, "error");
  const expired = planMutationFixture({ start_time: new Date("2000-01-01") });
  assert.equal((await expired.actions.managePlan("guest", expired.activity.id, "end")).status, "error");
  assert.equal((await expired.actions.managePlan("host", expired.activity.id, "end")).status, "success");
  assert.equal(expired.writes[0].status, "COMPLETED");
  const afterStart = planMutationFixture({ start_time: new Date("2000-01-01") });
  assert.equal((await afterStart.actions.managePlan("host", afterStart.activity.id, null)).status, "success");
  assert.equal(afterStart.writes[0].status, "CANCELLED");
});

const unifiedCreate = load("lib/create-content.ts", { "@/lib/plans": planRules });
const createQueryMocks = { "@/lib/prisma": { prisma: {} }, "@/server/content-access": access };
const createReads = load("server/create-queries.ts", createQueryMocks);

test("Create defaults to Plan and return paths accept only known application destinations", () => {
  assert.equal(unifiedCreate.readCreateType("plan"), "plan");
  assert.equal(unifiedCreate.readCreateType("post"), "post");
  assert.equal(unifiedCreate.readCreateType(["alert"]), "plan");
  assert.equal(unifiedCreate.readCreateType("community"), "plan");
  assert.equal(unifiedCreate.myPlansBack("profile"), "/profile");
  assert.equal(unifiedCreate.myPlansBack("//example.invalid"), "/home");
  assert.equal(unifiedCreate.createBack("my-plans-profile"), "/my-plans?from=profile");
  assert.equal(unifiedCreate.createBack("https://example.invalid"), "/home");
  assert.equal(unifiedCreate.createBack("profile", { slug: "hikers" }), "/communities/hikers");
});

test("Post dates use the plan calendar, while alert times and deadlines validate actual local times", () => {
  assert.equal(unifiedCreate.composerTime("post", "2026-12-23").toISOString(), "2026-12-23T11:00:00.000Z");
  assert.equal(unifiedCreate.composerTime("post", "2026-02-31"), null);
  assert.equal(unifiedCreate.composerTime("alert", "2026-03-29T02:30"), null);
  assert.equal(unifiedCreate.composerTime("poll", "2026-12-27T19:00").toISOString(), "2026-12-27T18:00:00.000Z");
  assert.equal(unifiedCreate.composerTime("poll", ""), null);
});

test("linked plans apply activity visibility and keep ownership and the exact community scope", () => {
  const filter = createReads.linkablePlanWhere("synthetic-host", "community-id");
  assert.equal(JSON.stringify(filter.AND[0]), JSON.stringify(access.visibleActivityWhere("synthetic-host")));
  assert.equal(filter.AND[1].creator_id, "synthetic-host");
  assert.equal(filter.AND[1].community_id, "community-id");
  assert.equal(createReads.linkablePlanWhere("synthetic-host", null).AND[1].community_id, null);
});

test("restricted photo delivery checks post visibility before fetching bytes and forbids caching", async () => {
  const id = "dfa4e56a-84c4-4557-813d-fa24e73402d3";
  let authenticated = false;
  let visible = false;
  let reads = 0;
  const { GET } = load("app/api/posts/[id]/image/route.ts", {
    "@/lib/session": { getSessionUserId: async () => authenticated ? viewer : null },
    "@/server/plan-queries": planReads,
    "@/server/content-access": access,
    "@/lib/prisma": { prisma: { posts: { findFirst: async ({ where }) => {
      assert.equal(where.AND[0].id, id);
      assert.equal(where.AND[0].image_url, `/api/posts/${id}/image`);
      assert.equal(where.users.is.status, "ACTIVE");
      assert.ok(where.AND.some((rule) => rule.OR?.some((item) => item.invite_visibility === "PUBLIC")));
      return visible ? { image_path: `private-posts/${id}.jpg` } : null;
    } } } },
    "@/server/post-media": { readPrivatePostPhoto: async () => {
      reads++;
      return { body: "synthetic photo bytes", contentType: "image/jpeg" };
    } },
  });
  const request = () => GET(null, { params: Promise.resolve({ id }) });
  assert.equal((await request()).status, 404);
  authenticated = true;
  assert.equal((await request()).status, 404);
  assert.equal(reads, 0);
  visible = true;
  const response = await request();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("content-type"), "image/jpeg");
  assert.equal(reads, 1);
});

test("private photo uploads refuse public buckets and use a private same-origin delivery route", async () => {
  let publicBucket = true;
  let uploaded = null;
  const { uploadPrivatePostPhoto, readPrivatePostPhoto } = load("server/post-media.ts", {
    process: { env: { IRL_PRIVATE_POST_MEDIA_BUCKET: "fixture-bucket" } },
    "@/server/plan-queries": planReads,
    "@/lib/supabase": { createAdminSupabaseClient: () => ({ storage: {
      getBucket: async () => ({ data: { public: publicBucket } }),
      from: () => ({
        upload: async (path, _, options) => { uploaded = { path, options }; return {}; },
        download: async (path) => ({ data: path }),
      }),
    } }) },
  });
  const id = "dfa4e56a-84c4-4557-813d-fa24e73402d3";
  const image = { type: "image/webp", arrayBuffer: async () => new ArrayBuffer(1) };
  assert.equal(await uploadPrivatePostPhoto(id, image), null);
  assert.equal(uploaded, null);
  publicBucket = false;
  const photo = await uploadPrivatePostPhoto(id, image);
  assert.equal(photo.url, `/api/posts/${id}/image`);
  assert.equal(uploaded.path, `private-posts/${id}.webp`);
  assert.equal(uploaded.options.upsert, false);
  assert.equal(await readPrivatePostPhoto(id, "../avatar.jpg"), null);
  assert.equal((await readPrivatePostPhoto(id, uploaded.path)).contentType, "image/webp");
});

const locationRules = load("lib/location.ts", { "@/lib/discover": discoverRules });
function locationService(env = {}, fetch = undefined) {
  return load("server/location-service.ts", {
    "@/lib/discover": discoverRules, "@/lib/location": locationRules,
    "node:crypto": require("node:crypto"), process: { env }, fetch,
  });
}
const fixtureAddress = {
  result_type: "amenity", name: "Public Library", formatted: "Public Library, Belgrade, Serbia",
  city: "Београд", country: "Serbia", country_code: "rs", lat: 44.812, lon: 20.456,
  place_id: "synthetic-provider-id", datasource: { attribution: "© OpenStreetMap contributors" },
};

test("location provider projects city-level suggestions without precise personal points", () => {
  const service = locationService();
  const city = service.projectGeoapifyResult({ ...fixtureAddress, result_type: "city" }, "city");
  assert.equal(city.city, "Belgrade");
  assert.equal(city.point, undefined);
  assert.equal(service.projectGeoapifyResult(fixtureAddress, "city"), null);
  assert.equal(service.projectGeoapifyResult({ ...fixtureAddress, lon: 999 }, "place"), null);
  const venue = service.projectGeoapifyResult(fixtureAddress, "place");
  assert.equal(venue.address, fixtureAddress.formatted);
  assert.equal(venue.point.latitude, 44.812);
  const street = service.projectGeoapifyResult({ ...fixtureAddress, result_type: "street" }, "place");
  assert.equal(street.point, undefined);
});

test("Geoapify adapter protects the key, supports Cyrillic and binds selected venues to the authenticated viewer", async () => {
  let request;
  const service = locationService({ LOCATION_SELECTION_SECRET: "11".repeat(32), GEOAPIFY_API_KEY: "synthetic-provider-key" },
    async (url, options) => { request = { url, options }; return Response.json({ results: [fixtureAddress] }); });
  const signal = AbortSignal.timeout(500);
  const result = await service.suggestLocations("host", { mode: "place", query: "Библиотека", city: "Belgrade", countryCode: "rs" }, signal);
  assert.equal(request.url.pathname, "/v1/geocode/autocomplete");
  assert.equal(request.url.searchParams.get("text"), "Библиотека");
  assert.match(request.url.searchParams.get("bias"), /countrycode:rs/);
  assert.equal(request.options.cache, "no-store");
  assert.doesNotMatch(JSON.stringify(result), /synthetic-provider-key/);
  const receipt = result.suggestions[0].receipt;
  assert.equal(service.verifiedLocation(receipt, "host", "place").providerId, "synthetic-provider-id");
  assert.equal(service.verifiedLocation(receipt, "guest", "place"), null);
  assert.equal(service.verifiedLocation(receipt, "host", "city"), null);
  assert.equal(service.verifiedLocation(receipt + "x", "host", "place"), null);
  const { resolvePlanLocation } = load("server/plan-location.ts", { "@/lib/discover": discoverRules, "./location-service": service });
  const values = { city: "Belgrade", country: "Serbia", venue: fixtureAddress.formatted, venueReceipt: receipt, shareProviderPoint: "yes" };
  assert.equal(resolvePlanLocation("host", values, true).details.source, "geoapify");
  assert.ok(resolvePlanLocation("host", { ...values, venue: "Changed address" }, true).error);
  assert.ok(resolvePlanLocation("host", values, false).error);
  assert.equal(resolvePlanLocation("host", { ...values, shareProviderPoint: "" }, true).point, null);
  await service.suggestLocations("host", { mode: "place", query: "Public Library, Belgrade", exact: true }, signal);
  assert.equal(request.url.pathname, "/v1/geocode/search");
});

test("location suggestion quota, failure and missing key yield local city fallback without upstream diagnostics", async () => {
  const input = { mode: "city", query: "Бео" };
  const signal = AbortSignal.timeout(500);
  const absent = await locationService().suggestLocations(viewer, input, signal);
  assert.equal(absent.issue, "unavailable");
  assert.equal(absent.suggestions[0].city, "Belgrade");
  const environment = { LOCATION_SELECTION_SECRET: "ce".repeat(32), GEOAPIFY_API_KEY: "synthetic" };
  let count = 0;
  const limited = locationService(environment, async () => { count++; return new Response(null, { status: 429 }); });
  assert.equal((await limited.suggestLocations(viewer, input, signal)).issue, "quota");
  assert.equal((await limited.suggestLocations(viewer, input, signal)).issue, "quota");
  assert.equal(count, 1);
  const failed = locationService(environment, async () => { throw new Error("internal upstream fixture"); });
  const result = await failed.suggestLocations(viewer, input, signal);
  assert.equal(result.issue, "unavailable");
  assert.doesNotMatch(JSON.stringify(result), /internal upstream fixture/);
  assert.equal(failed.checkCityInput(viewer, "Old town", "", "", { city: "Old town", country: null }), true);
  assert.equal(failed.checkCityInput(viewer, "Anything new", "", "", null), false);
});

test("location API rejects short and nonauthenticated requests and scopes suggestions to the current user", async () => {
  const requests = [];
  const route = (id) => load("app/api/locations/route.ts", {
    "next/server": { NextResponse: { json: (body, opts) => ({ body, ...opts }) } },
    "@/lib/session": { getSessionUserId: async () => id },
    "@/server/location-service": { suggestLocations: async (...args) => { requests.push(args); return { suggestions: [] }; } },
  }).POST;
  const request = (body) => ({ json: async () => body, signal: AbortSignal.timeout(1000) });
  assert.equal((await route(null)(request({ mode: "city", query: "Belgrade" }))).status, 401);
  assert.equal((await route(viewer)(request({ mode: "city", query: "Be" }))).status, 400);
  assert.equal(requests.length, 0);
  await route(viewer)(request({ mode: "city", query: " Београд " }));
  assert.equal(requests[0][0], viewer);
  assert.equal(requests[0][1].query, "Београд");
});

test("navigation URLs use the authorized destination, encode text and never include an origin", () => {
  const point = { latitude: 44.812, longitude: 20.456 };
  const direct = locationRules.locationLinks("Public library", point);
  assert.equal(new URL(direct.google).searchParams.get("destination"), "44.812,20.456");
  assert.equal(new URL(direct.google).searchParams.get("origin"), null);
  assert.equal(new URL(direct.apple).searchParams.get("daddr"), "44.812,20.456");
  assert.equal(new URL(direct.waze).searchParams.get("ll"), "44.812,20.456");
  const address = "Café & Museum, Belgrade";
  assert.equal(new URL(locationRules.locationLinks(address).map).searchParams.get("query"), address);
});

test("public heat is empty for no plans and contributes once per plan rather than per venue or participant", () => {
  assert.equal(discoverRules.publicPlanHeatFeatures([]).features.length, 0);
  const plans = [
    { id: "one", type: "plan", point: { longitude: 20.45, latitude: 44.81 }, count: 8 },
    { id: "two", type: "plan", point: { longitude: 20.45, latitude: 44.81 }, count: 2 },
    { id: "event", type: "business-event", point: { longitude: 20.45, latitude: 44.81 } },
  ];
  const result = discoverRules.publicPlanHeatFeatures([{ id: "one", plans }]);
  assert.equal(result.features.length, 2);
  assert.equal(JSON.stringify(result.features[0].geometry.coordinates), "[20.45,44.81]");
  assert.doesNotMatch(JSON.stringify(result), /count|private/);
  assert.equal(discoverRules.readDiscoverFilters(new URLSearchParams("view=map&city=place:London|United Kingdom")).view, "list");
});

const connections = load("lib/connections.ts");
const businesses = load("lib/business.ts", { zod: require("zod") });
const onboarding = load("lib/onboarding.ts", { zod: require("zod"), "@/lib/business": businesses });
const management = load("server/business-access.ts", { "@/lib/prisma": {}, "@/server/content-access": access });

test("connection requests serialize the sorted pair and only the recipient can accept", async () => {
  let row = null;
  let previous = Promise.resolve();
  const activeIds = new Set(["alice", "bob"]);
  const notifications = [];
  const tx = {
    $executeRaw: async () => {},
    users: { findFirst: async ({ where }) => activeIds.has(where.id) && { id: where.id } },
    notifications: { create: async ({ data }) => { notifications.push({ ...data }); } },
    connections: {
      findUnique: async () => row,
      create: async ({ data }) => { row = { ...data, accepted_at: null }; },
      update: async ({ data }) => { row = { ...row, ...data }; },
      delete: async () => { row = null; },
    },
  };
  const { changeConnection } = load("server/connections.ts", {
    "@/lib/connections": connections, "@/server/content-access": access,
    "@/server/chat-access": { hasConnectionNotificationTypes: async () => true },
    "@/server/sprint-five": { hasConnectionTables: async () => true },
    "@/lib/prisma": { prisma: { $transaction: (run) => {
      const next = previous.then(() => run(tx));
      previous = next.catch(() => {});
      return next;
    } } },
  });
  assert.equal(JSON.stringify(connections.connectionPair("Bob", "Alice")), '{"user_low_id":"alice","user_high_id":"bob"}');
  assert.equal(await changeConnection("alice", "ALICE", "request"), false);
  assert.equal(await changeConnection("alice", "suspended", "request"), false);
  assert.deepEqual(await Promise.all([
    changeConnection("alice", "bob", "request"), changeConnection("bob", "alice", "request"),
  ]), [true, false]);
  assert.equal(await changeConnection("alice", "bob", "accept"), false);
  assert.equal(await changeConnection("bob", "alice", "cancel"), false);
  assert.equal(await changeConnection("bob", "alice", "accept"), true);
  assert.equal(connections.connectionState("alice", row), "connected");
  assert.deepEqual(notifications.map(({ actor_id, user_id, type }) => [actor_id, user_id, type]), [
    ["alice", "bob", "CONNECTION_REQUESTED"], ["bob", "alice", "CONNECTION_ACCEPTED"],
  ]);
  assert.equal(await changeConnection("bob", "alice", "remove"), true);
  assert.equal(row, null);
});

test("connection counts exclude pending rows and unavailable users on both sides of the pair", async () => {
  let predicate;
  const { connectionCount } = load("server/connections.ts", {
    "@/lib/connections": connections, "@/server/content-access": access,
    "@/server/chat-access": {},
    "@/server/sprint-five": { hasConnectionTables: async () => true },
    "@/lib/prisma": { prisma: { connections: { count: async ({ where }) => { predicate = where; return 1; } } } },
  });
  assert.equal(await connectionCount("alice"), 1);
  assert.equal(predicate.accepted_at.not, null);
  assert.equal(predicate.OR[0].user_low_id, "alice");
  assert.equal(predicate.OR[1].user_high_id, "alice");
  for (const user of [predicate.OR[0].high, predicate.OR[1].low]) {
    assert.equal(user.status, "ACTIVE");
    assert.equal(user.blocks_blocks_blocked_idTousers.none.blocker_id, "alice");
    assert.equal(user.blocks_blocks_blocker_idTousers.none.blocked_id, "alice");
  }
});

test("business published links reject unsafe protocols and event dates reject invalid and ambiguous wall times", () => {
  const profile = { name: "Avala Studio", category: "culture", description: "", address: "Belgrade", website: "https://example.org", contact: "" };
  assert.equal(businesses.businessFields.safeParse(profile).success, true);
  for (const website of ["javascript:alert(1)", "https://user:secret@example.org", "//example.org"]) {
    assert.equal(businesses.businessFields.safeParse({ ...profile, website }).success, false);
  }
  assert.equal(businesses.businessEventInstant("2027-01-02", "17:30", "Europe/Belgrade").toISOString(), "2027-01-02T16:30:00.000Z");
  assert.equal(businesses.businessEventInstant("2027-01-02", "17:30", "Asia/Kathmandu").toISOString(), "2027-01-02T11:45:00.000Z");
  assert.equal(businesses.businessEventInstant("2027-03-28", "02:30", "Europe/Belgrade"), null);
  assert.equal(businesses.businessEventInstant("2027-10-31", "02:30", "Europe/Belgrade"), null);
  assert.equal(businesses.businessEventInstant("2027-01-02", "17:30", "Invalid/Zone"), null);
});

test("business ownership queries require the active owner, and public views apply reciprocal blocks", async () => {
  let managed;
  const { findManagedBusiness, publicBusinessWhere } = load("server/business.ts", {
    "@/lib/prisma": { prisma: { business_profiles: { findFirst: async ({ where }) => { managed = where; return null; } } } },
    "@/server/sprint-five": { hasBusinessTables: async () => true }, "@/server/content-access": access,
    "@/server/business-access": { ...management, hasBusinessAccessTables: async () => false },
  });
  await findManagedBusiness("owner-id", "business-id");
  assert.equal(managed.id, "business-id");
  assert.equal(managed.OR[0].owner_id, "owner-id");
  assert.equal(managed.owner.is.status, "ACTIVE");
  const publicWhere = publicBusinessWhere("viewer-id").owner.is;
  assert.equal(publicWhere.blocks_blocks_blocked_idTousers.none.blocker_id, "viewer-id");
  assert.equal(publicWhere.blocks_blocks_blocker_idTousers.none.blocked_id, "viewer-id");
  assert.equal(publicBusinessWhere().owner.is.status, "ACTIVE");
});

test("a non-owner cannot publish or delete a business event through the server actions", async () => {
  const businessId = "a1821ea2-af29-4608-89ed-ba70b928cd87";
  const eventId = "91038a7c-4cd1-489d-b15a-7aec4074c37a";
  let deletes = 0;
  const { saveBusinessEventAction, deleteBusinessEventAction } = load("actions/business.ts", {
    "node:crypto": require("node:crypto"), "next/cache": {}, "next/navigation": {},
    "@/lib/business": businesses,
    "@/server/auth": { getCurrentUserOrRedirect: async () => ({ id: "unrelated-viewer" }) },
    "@/server/discover-map-invalidation": {}, "@/server/business-location": {},
    "@/server/plan-queries": { activityIdPattern: /^[a-f0-9-]{36}$/ },
    "@/server/sprint-five": { hasBusinessTables: async () => true },
    "@/server/business-media": { uploadBusinessPhoto: () => assert.fail("Unauthorized upload") },
    "@/server/business-access": {
      managedBusinessWhere: management.managedBusinessWhere, hasBusinessAccessTables: async () => true,
      withinBusiness: (_id, operation) => operation({ business_events: {
        deleteMany: async ({ where }) => {
          assert.equal(where.id, eventId);
          assert.equal(where.business.is.id, businessId);
          assert.equal(where.business.is.OR[0].owner_id, "unrelated-viewer");
          assert.equal(where.business.is.OR[1].access.some.accepted_at.not, null);
          deletes++;
          return { count: 0 };
        },
      } }),
    },
    "@/lib/prisma": { prisma: {
      business_profiles: { findFirst: async ({ where }) => {
        assert.equal(where.id, businessId);
        assert.equal(where.OR[0].owner_id, "unrelated-viewer");
        return null;
      } },
    } },
  });
  const form = new FormData();
  for (const [key, value] of Object.entries({ title: "Photo workshop", description: "", categoryId: eventId,
    date: "2099-01-20", time: "18:00", timezone: "Europe/Belgrade", price: "", booking: "" })) form.set(key, value);
  assert.equal((await saveBusinessEventAction(businessId, null, {}, form)).status, "error");
  form.set("activityId", eventId);
  form.set("businessId", businessId);
  assert.equal((await deleteBusinessEventAction({}, form)).status, "error");
  assert.equal(deletes, 1);
});

test("personal eligibility rejects invalid dates and verifies the birthday boundary without retaining a date", () => {
  const now = new Date("2027-03-12T18:00:00Z");
  assert.equal(onboarding.isEligibleBirthday("2009-03-12", now), true);
  for (const input of ["2009-03-13", "2000-02-30", "2029-01-01", "0001-01-01", "2027-3-12", ""]) {
    assert.equal(onboarding.isEligibleBirthday(input, now), false);
  }
  const parsed = onboarding.onboardingDraft.parse({ birthday: "2000-01-01", age_confirmed_at: true, city: { city: "Belgrade", country: "Serbia" } });
  assert.equal("birthday" in parsed, false);
  assert.equal(parsed.city.city, "Belgrade");
});

test("business-only accounts remain outside personal discovery even with a historical follow", () => {
  const business = activeUser({ profiles: null, follows_follows_follower_idTousers: [{ following_id: viewer }] });
  assert.equal(matchesWhere(business, access.visibleProfileWhere(viewer)), false);
  assert.equal(matchesWhere(business, access.availableUserWhere(viewer)), true);
});

test("onboarding destinations keep existing personal users on Home and resume only incomplete paths", async () => {
  let reads = 0;
  let state = null;
  const { signedInDestination } = load("server/onboarding.ts", {
    "@/lib/onboarding": onboarding,
    "@/lib/prisma": { prisma: {
      $queryRaw: async () => [{ ready: true }],
      onboarding_states: { findUnique: async ({ where, select }) => {
        reads++;
        assert.equal(where.user_id, "viewer");
        assert.equal(select.draft, undefined);
        return state;
      } },
    } },
  });
  assert.equal(await signedInDestination("viewer", "Existing Person"), "/home");
  assert.equal(reads, 0);
  assert.equal(await signedInDestination("viewer", null), "/onboarding");
  state = { intent: "BUSINESS", business_completed_at: new Date() };
  assert.equal(await signedInDestination("viewer", null), "/business/manage");
  state.intent = "PERSONAL";
  assert.equal(await signedInDestination("viewer", null), "/onboarding");
});

test("a pending, blocked or inactive manager cannot make an authorized business write", () => {
  const member = activeUser();
  const business = {
    id: "venue", owner_id: "owner", owner: activeUser(),
    access: [{ user_id: "manager", role: "MANAGER", accepted_at: null, member }],
  };
  const predicate = management.managedBusinessWhere("manager", true, "venue");
  assert.equal(matchesWhere(business, predicate), false);
  business.access[0].accepted_at = new Date();
  assert.equal(matchesWhere(business, predicate), true);
  member.status = "SUSPENDED";
  assert.equal(matchesWhere(business, predicate), false);
  member.status = "ACTIVE";
  business.owner.blocks_blocks_blocker_idTousers = [{ blocked_id: "manager" }];
  assert.equal(matchesWhere(business, predicate), false);
  assert.equal(matchesWhere(business, management.managedBusinessWhere("owner", false, "venue")), true);
});

test("business invitation acceptance is bound to the authenticated recipient and current owner", async () => {
  const businessId = "999a79d8-40ad-4952-8d22-a6d8b5608e60";
  let ownerId = "owner";
  let invite = { user_id: "recipient", inviter_id: "owner", role: "OWNER", accepted_at: null };
  let transfers = 0;
  const tx = {
    $queryRaw: async () => [{ id: businessId }],
    business_access: {
      findFirst: async ({ where }) => where.user_id === invite?.user_id && invite.accepted_at == null ? invite : null,
      deleteMany: async () => { invite = null; },
    },
    business_profiles: {
      findFirst: async ({ where }) => where.owner_id === ownerId ? { id: businessId } : null,
      update: async ({ where, data }) => { assert.equal(where.owner_id, ownerId); ownerId = data.owner.connect.id; transfers++; },
    },
  };
  const { respondToBusinessInvite } = load("server/business-access.ts", {
    "@/lib/prisma": { prisma: { $transaction: (run) => run(tx) } }, "@/server/content-access": access,
  });
  assert.equal(await respondToBusinessInvite("bystander", businessId, true), false);
  ownerId = "subsequent-owner";
  assert.equal(await respondToBusinessInvite("recipient", businessId, true), false);
  ownerId = "owner";
  assert.equal(await respondToBusinessInvite("recipient", businessId, true), true);
  assert.equal(ownerId, "recipient");
  assert.equal(await respondToBusinessInvite("recipient", businessId, true), false);
  assert.equal(transfers, 1);
});

test("team autocomplete requires an active owner and returns an exact visible username first", async () => {
  const visible = activeUser({ id: "person", profiles: { profile_visibility: "PUBLIC" } });
  let allowOwner = false;
  let searches = 0;
  const exact = { username: "alex", profiles: { full_name: "Alex Exact", avatar_url: null } };
  const rest = { username: "alexandria", profiles: { full_name: "Alexandria", avatar_url: null } };
  const { searchBusinessInviteCandidates } = load("server/business-access.ts", {
    "@/server/content-access": access,
    "@/lib/prisma": { prisma: {
      $queryRaw: async () => [{ ready: true }],
      business_profiles: { count: async ({ where }) => {
        assert.equal(where.id, "venue");
        assert.equal(where.owner_id, "owner");
        assert.equal(where.owner.is.status, "ACTIVE");
        return Number(allowOwner);
      } },
      users: {
        findFirst: async ({ where, select }) => {
          searches++;
          assert.equal(matchesWhere({ ...visible, username: "alex" }, where), true);
          assert.equal(matchesWhere({ ...visible, username: "alex", profiles: { profile_visibility: "PRIVATE" } }, where), false);
          assert.equal(matchesWhere({ ...visible, username: "alex", blocks_blocks_blocked_idTousers: [{ blocker_id: "owner" }] }, where), false);
          assert.equal(matchesWhere({ ...visible, username: "alex", status: "SUSPENDED" }, where), false);
          return selectRecord({ ...privateFields, ...exact }, select);
        },
        findMany: async ({ where, take, select }) => {
          assert.equal(take, 6);
          assert.equal(where.AND[0].OR.length, 1);
          assert.equal(where.AND[1].username.not, "alex");
          return [selectRecord({ ...privateFields, ...rest }, select)];
        },
      },
    } },
  });
  assert.equal((await searchBusinessInviteCandidates("owner", "venue", "@Alex")).length, 0);
  assert.equal(searches, 0);
  allowOwner = true;
  const result = await searchBusinessInviteCandidates("owner", "venue", "@Alex");
  assert.deepEqual(Array.from(result, ({ username }) => username), ["alex", "alexandria"]);
  assert.deepEqual(Object.keys(result[0]).sort(), ["avatarUrl", "name", "username"]);
});

test("pending business notifications are scoped to the active recipient and current owner", async () => {
  const { getBusinessInvites } = load("server/business-access.ts", {
    "@/server/content-access": access,
    "@/lib/prisma": { prisma: {
      $queryRaw: async () => [{ ready: true }],
      business_access: { findMany: async ({ where }) => {
        assert.equal(where.user_id, "recipient");
        assert.equal(where.accepted_at, null);
        assert.equal(where.member.is.status, "ACTIVE");
        assert.equal(matchesWhere(activeUser({ blocks_blocks_blocker_idTousers: [{ blocked_id: "recipient" }] }), where.business.is.owner.is), false);
        return [
          { inviter_id: "owner", business_id: "manager-offer", role: "MANAGER", business: { owner_id: "owner", name: "Synthetic venue" } },
          { inviter_id: "owner", business_id: "transfer-offer", role: "OWNER", business: { owner_id: "owner", name: "Synthetic venue 2" } },
          { inviter_id: "former-owner", business_id: "stale", role: "OWNER", business: { owner_id: "owner", name: "Synthetic venue 3" } },
        ];
      } },
    } },
  });
  const invitations = await getBusinessInvites("recipient");
  assert.deepEqual(Array.from(invitations, ({ businessId }) => businessId), ["manager-offer", "transfer-offer"]);
  assert.deepEqual(Object.keys(invitations[0]).sort(), ["businessId", "name", "role"]);
});

test("business media uses only suitable public buckets and immutable object paths", async () => {
  const buckets = [
    { name: "avatars", public: false }, { name: "covers", public: true }, { name: "media", public: true },
  ];
  const uploads = [];
  let id = 0;
  const { uploadImage } = load("server/storage.ts", {
    "node:crypto": { randomUUID: () => `upload-${++id}` },
    "@/lib/supabase": { createAdminSupabaseClient: () => ({ storage: {
      listBuckets: async () => ({ data: buckets }),
      from: (bucket) => ({
        upload: async (path, _, options) => { uploads.push({ bucket, path, options }); return {}; },
        getPublicUrl: (path) => ({ data: { publicUrl: `https://example.invalid/${bucket}/${path}` } }),
      }),
    } }) },
  });
  const file = new File(["synthetic-image"], "Example.png", { type: "image/png" });
  const logo = await uploadImage({ file, kind: "avatar", userId: "venue", publicOnly: true });
  const banner = await uploadImage({ file, kind: "cover", userId: "venue", publicOnly: true });
  assert.match(logo.url, /\/media\/avatar\/venue\/upload-1-example.png$/);
  assert.match(banner.url, /\/covers\/cover\/venue\/upload-2-example.png$/);
  assert.ok(uploads.every(({ options }) => !options.upsert));
  buckets[1].public = false;
  buckets[2].public = false;
  await assert.rejects(uploadImage({ file, kind: "cover", userId: "venue", publicOnly: true }), /public Storage bucket/);
  assert.equal(uploads.length, 2);
});

test("business profile images validate both uploads before writing either object", async () => {
  const uploads = [];
  const { uploadBusinessProfilePhotos } = load("server/business-media.ts", {
    "@/lib/business-profile-media": load("lib/business-profile-media.ts"),
    "@/lib/image-upload": load("lib/image-upload.ts"),
    "@/server/storage": { uploadImage: async ({ kind, publicOnly }) => { uploads.push({ kind, publicOnly }); return { url: kind, path: kind }; } },
  });
  const form = new FormData();
  form.set("logo", new File(["logo"], "logo.png", { type: "image/png" }));
  form.set("cover", new File([Buffer.alloc(2 * 1024 * 1024 + 1)], "large.png", { type: "image/png" }));
  await assert.rejects(uploadBusinessProfilePhotos(form, "venue"), /Invalid business profile image/);
  form.set("cover", new File(["svg"], "banner.svg", { type: "image/svg+xml" }));
  await assert.rejects(uploadBusinessProfilePhotos(form, "venue"), /Invalid business profile image/);
  assert.equal(uploads.length, 0);
  form.set("cover", new File(["cover"], "cover.webp", { type: "image/webp" }));
  const result = await uploadBusinessProfilePhotos(form, "venue");
  assert.equal(result.logo.url, "avatar");
  assert.equal(result.cover.url, "cover");
  assert.equal(uploads.length, 2);
  assert.ok(uploads.every(({ publicOnly }) => publicOnly));
  const textOnly = await uploadBusinessProfilePhotos(new FormData(), "venue");
  assert.equal(textOnly.logo, undefined);
  assert.equal(textOnly.cover, undefined);
  assert.equal(uploads.length, 2);
});

const chat = load("lib/chat.ts");
const chatId = "e8557f01-71ac-4e42-8ecf-bbda850af919";
const messageId = "3dbe14a4-d482-4f40-9020-6aee0a1f0674";
const chatPolicy = load("server/chat-access.ts", { "@/lib/chat": chat, "@/lib/prisma": {}, "@/server/content-access": access });

test("chat access requires membership, honors both block directions and retains the plan audience check", () => {
  const viewerId = "viewer";
  const member = { user_id: viewerId, hidden_at: null, users: activeUser() };
  const peer = { user_id: "peer", hidden_at: null, users: activeUser() };
  const thread = { participants: [member, peer] };
  assert.equal(matchesWhere(thread, chatPolicy.directChatWhere(viewerId)), true);
  assert.equal(matchesWhere(thread, chatPolicy.directChatWhere("outsider")), false);
  member.hidden_at = new Date();
  assert.equal(matchesWhere(thread, chatPolicy.directChatWhere(viewerId)), false);
  member.hidden_at = null;
  for (const [relation, block] of [["blocks_blocks_blocker_idTousers", { blocked_id: viewerId }], ["blocks_blocks_blocked_idTousers", { blocker_id: viewerId }]]) {
    peer.users = activeUser({ [relation]: [block] });
    assert.equal(matchesWhere(thread, chatPolicy.directChatWhere(viewerId)), false);
  }
  peer.users = activeUser({ status: "SUSPENDED" });
  assert.equal(matchesWhere(thread, chatPolicy.directChatWhere(viewerId)), false);

  const activity = activityFixture({ activity_participants: [member] });
  assert.equal(matchesWhere(activity, chatPolicy.planChatWhere(viewerId)), true);
  assert.equal(matchesWhere(activity, chatPolicy.planChatWhere("outsider")), false);
  assert.equal(matchesWhere({ ...activity, invite_visibility: "FOLLOWERS_FRIENDS" }, chatPolicy.planChatWhere(viewerId)), false);
  const group = { users: activeUser(), visibility: "PRIVATE", owner_id: "owner", community_members: [member] };
  assert.equal(matchesWhere(group, chatPolicy.communityChatWhere(viewerId)), true);
  assert.equal(matchesWhere(group, chatPolicy.communityChatWhere("outsider")), false);
});

test("chat retries write exactly once and reject an unauthorized image before Storage", async () => {
  let authorized = false;
  let delivered = null;
  let writes = 0;
  let uploads = 0;
  let queue = Promise.resolve();
  const tx = {
    $executeRaw: async () => {},
    direct_message_threads: { findFirst: async () => authorized ? { _count: { participants: 2 } } : null, updateMany: async () => ({ count: 1 }) },
    direct_messages: { findUnique: async () => delivered, create: async ({ data }) => { delivered = data; writes++; } },
    direct_message_thread_participants: { updateMany: async () => ({ count: 0 }) },
  };
  const { sendDirectMessageAction } = load("actions/messages.ts", {
    "next/cache": { revalidatePath: () => {} }, "@/lib/chat": chat, "@/server/chat-access": chatPolicy,
    "@/server/content-access": access, "@/server/discover-map-invalidation": {}, "@/server/direct-messages": {},
    "@/server/auth": { getCurrentUserOrRedirect: async () => ({ id: "viewer" }) },
    "@/server/chat-media": { storeChatPhoto: async () => { uploads++; return { path: "image-path", url: "image-route" }; } },
    "@/lib/prisma": { prisma: { $transaction: (run) => {
      const result = queue.then(() => run(tx));
      queue = result.catch(() => {});
      return result;
    } } },
  });
  const form = new FormData();
  form.set("threadId", chatId);
  form.set("messageId", messageId);
  form.set("message", "Synthetic message");
  form.set("image", new File(["photo"], "photo.png", { type: "image/png" }));
  assert.equal((await sendDirectMessageAction(form)).ok, false);
  assert.equal(uploads, 0);
  authorized = true;
  const result = await Promise.all([sendDirectMessageAction(form), sendDirectMessageAction(form)]);
  assert.equal(result.every(({ ok }) => ok), true);
  assert.equal(writes, 1);
  assert.equal(uploads, 1);
  assert.equal(delivered.sender_id, "viewer");
});

test("ordinary plan chat stays writable after its scheduled start and closes when the host ends or cancels it", async () => {
  assert.equal(chatPolicy.planChatOpen("FULL"), true);
  assert.equal(chatPolicy.planChatOpen("CANCELLED"), false);
  assert.equal(chatPolicy.planChatOpen("COMPLETED"), false);
  const form = new FormData();
  form.set("planId", chatId);
  form.set("messageId", messageId);
  form.set("message", "Synthetic plan coordination");
  let ready = false;
  let eligible = false;
  let status = "OPEN";
  let writes = 0;
  const tx = {
    $executeRaw: async () => {}, $queryRaw: async () => [],
    activities: { findFirst: async () => eligible ? { status, start_time: new Date("2000-01-01") } : null },
    plan_chat_messages: { findUnique: async () => null, create: async () => { writes++; } },
  };
  const { sendPlanChatMessageAction } = load("actions/messages.ts", {
    "next/cache": { revalidatePath: () => {} }, "@/lib/chat": chat,
    "@/server/chat-access": { ...chatPolicy, hasPlanChat: async () => ready },
    "@/server/content-access": access, "@/server/discover-map-invalidation": {}, "@/server/direct-messages": {}, "@/server/chat-media": {},
    "@/server/auth": { getCurrentUserOrRedirect: async () => ({ id: "viewer" }) },
    "@/lib/prisma": { prisma: { $transaction: (run) => run(tx) } },
  });
  assert.equal((await sendPlanChatMessageAction(form)).ok, false);
  ready = true;
  assert.equal((await sendPlanChatMessageAction(form)).ok, false);
  eligible = true;
  status = "CANCELLED";
  assert.equal((await sendPlanChatMessageAction(form)).ok, false);
  status = "FULL";
  assert.equal((await sendPlanChatMessageAction(form)).ok, true);
  status = "COMPLETED";
  assert.equal((await sendPlanChatMessageAction(form)).ok, false);
  assert.equal(writes, 1);
});

test("read-state writes are scoped to an authorized message and advance monotonically", async () => {
  let matching = false;
  let query;
  const tx = {
    direct_messages: { count: async ({ where }) => {
      assert.equal(where.id, messageId);
      assert.equal(where.thread_id, chatId);
      assert.equal(where.direct_message_threads.is.AND[0].participants.some.hidden_at, null);
      return Number(matching);
    } },
    $executeRaw: async (strings, ...parameters) => { query = { strings: strings.join("?"), parameters }; },
  };
  const { markChatRead } = load("server/chat-read.ts", { "@/lib/prisma": { prisma: { $transaction: (run) => run(tx) } },
    "@/server/chat-access": chatPolicy, "@/server/content-access": access });
  assert.equal(await markChatRead("viewer", "dm", chatId, messageId), false);
  assert.equal(query, undefined);
  matching = true;
  assert.equal(await markChatRead("viewer", "dm", chatId, messageId), true);
  assert.match(query.strings, /GREATEST\(p.last_read_at, m.created_at\)/);
  assert.deepEqual(query.parameters, [chatId, "viewer", messageId]);
  assert.equal(chat.normalizeSharedPlanLink(`https://irl.example/activity/${chatId}?from=home`, "https://irl.example"), `/activity/${chatId}`);
  assert.equal(chat.sharedPlanId(`https://elsewhere.example/activity/${chatId}`), null);
});

const signupUser = { id: "provider-user", email: "test@example.invalid", email_confirmed_at: "2026-12-27" };
const loopbackSignup = { environment: "development", origin: "http://localhost:3000" };

async function signup({ environment, origin, verified = signupUser, decision = "/onboarding", session = true, providerError = null }) {
  const form = new FormData();
  form.set("email", signupUser.email);
  form.set("password", "Synthetic123!");
  let revoked = 0;
  let routed = 0;
  const { signUpAction } = load("actions/supabase-auth.ts", {
    process: { env: { NODE_ENV: environment } }, zod: require("zod"), "next/navigation": { redirect: mockRedirect },
    "next/headers": {}, "@/lib/auth/config": { authConfig: () => ({ origin }) },
    "@/lib/auth/providers": {}, "@/lib/validation": { newPasswordSchema: require("zod").z.string() },
    "@/lib/auth/identity": { resolveVerifiedIdentity: async () => { routed++; return decision; } },
    "@/lib/auth/supabase-server": {
      serverAuthClient: async () => ({ auth: { signUp: async () => ({
        error: providerError, data: { user: providerError ? null : signupUser, session: session && !providerError ? {} : null },
      }) } }),
      verifiedSupabaseUser: async () => verified ? { user: verified } : null,
      endSupabaseSession: async () => { revoked++; },
    },
  });
  const result = await signUpAction({}, form).catch((error) => error.message);
  return { result, revoked, routed };
}

test("only verified loopback development signups can use a provider's immediate session", async () => {
  const local = loopbackSignup;
  assert.deepEqual(await signup(local), { result: "redirect:/onboarding", revoked: 0, routed: 1 });
  assert.equal((await signup({ ...local, session: false })).result, "redirect:/check-email");
  assert.equal((await signup({ ...local, decision: "/auth/link" })).revoked, 1);
  assert.equal((await signup({ ...local, verified: { ...signupUser, id: "different" } })).routed, 0);
  assert.equal((await signup({ ...local, environment: "production" })).revoked, 1);
  assert.equal((await signup({ ...local, origin: "https://example.invalid" })).routed, 0);
});

test("signup explains safe provider rejections and conceals submitted data and existing accounts", async () => {
  const rejected = (code) => signup({ ...loopbackSignup, providerError: { code, message: "internal provider details for test@example.invalid" } });
  const invalid = await rejected("email_address_invalid");
  assert.match(invalid.result.errors.email[0], /supported domain/);
  assert.equal(invalid.routed, 0);
  assert.match((await rejected("email_address_not_authorized")).result.message, /confirmation/);
  assert.match((await rejected("signup_disabled")).result.message, /disabled/);
  assert.match((await rejected("over_email_send_rate_limit")).result.message, /Wait/);
  assert.equal((await rejected("email_exists")).result, "redirect:/check-email");
  const unknown = await rejected("unexpected_error");
  assert.equal(unknown.result.message, "Could not create an account. Try again later.");
  assert.doesNotMatch(JSON.stringify(unknown), /internal provider details|test@example.invalid/);
});

const cacheRules = load("lib/discover-map-cache.ts", { "@/lib/discover": discoverRules });
const cacheCity = { west: 20, south: 44, east: 21, north: 45 };
const cacheWest = { west: 20.08, south: 44.08, east: 20.22, north: 44.23 };
const cacheEast = { west: 20.78, south: 44.08, east: 20.92, north: 44.23 };
const cacheTtl = 45000;
const cacheRoot = { id: "city", bounds: cacheCity };
const mapEntry = (area, at, venues = [], limited = false) => ({ ...area, fetchedAt: at, data: { venues, limited } });

test("complete city coverage serves fresh viewports without requests and refreshes before expiry", () => {
  const initial = cacheRules.mapCoverage(cacheCity, cacheWest, new Map(), 1000, cacheTtl);
  assert.equal(initial.requested[0].id, "city");
  const entries = new Map([["city", mapEntry(cacheRoot, 1000)]]);
  for (const area of [cacheWest, cacheEast]) {
    const next = cacheRules.mapCoverage(cacheCity, area, entries, 2000, cacheTtl);
    assert.equal(next.requested.length, 0);
    assert.equal(next.covered, true);
  }
  const refresh = cacheRules.mapCoverage(cacheCity, cacheEast, entries, 42000, cacheTtl);
  assert.equal(refresh.covered, true);
  assert.equal(refresh.requested[0].id, "city");
  assert.equal(cacheRules.mapCoverage(cacheCity, cacheEast, entries, 46000, cacheTtl).covered, false);
  assert.equal(cacheRules.mapCacheTtl("30"), 30000);
  assert.equal(cacheRules.mapCacheTtl("3"), 45000);
});

test("capped coverage loads the missing geographic cell and reuses it on return", () => {
  const entries = new Map([["city", mapEntry(cacheRoot, 1000, [], true)]]);
  const west = cacheRules.mapCoverage(cacheCity, cacheWest, entries, 2000, cacheTtl);
  assert.equal(west.requested.map(area => area.id).join(","), "city0");
  entries.set("city0", mapEntry(west.requested[0], 2000));
  const closeToEdge = { west: 20.25, east: 20.49, south: 44.1, north: 44.2 };
  assert.equal(cacheRules.mapCoverage(cacheCity, closeToEdge, entries, 3000, cacheTtl).requested.length, 0);
  const east = cacheRules.mapCoverage(cacheCity, cacheEast, entries, 3000, cacheTtl);
  assert.equal(east.requested.map(area => area.id).join(","), "city1");
  entries.set("city1", mapEntry(east.requested[0], 3000));
  assert.equal(cacheRules.mapCoverage(cacheCity, cacheWest, entries, 4000, cacheTtl).requested.length, 0);
  entries.set("city0", mapEntry(west.requested[0], 2000, [], true));
  assert.equal(cacheRules.mapCoverage(cacheCity, cacheWest, entries, 4000, cacheTtl).requested[0].id, "city00");
});

test("cached responses deduplicate overlaps and discard started, expired and superseded plans", () => {
  const patch = { id: "city0", bounds: { west: 20, south: 44, east: 20.5, north: 44.5 } };
  const plan = (id, longitude, startsAt = "2099-01-01") => ({ id, startsAt, point: { longitude, latitude: 44.1 } });
  const entries = [
    mapEntry(cacheRoot, 1000, [{ plans: [plan("moved", 20.1), plan("removed", 20.13), plan("retained", 20.8)] }], true),
    mapEntry(patch, 2000, [{ plans: [plan("moved", 20.15), plan("started", 20.2, "1970-01-01")] }]),
  ];
  const live = cacheRules.mapCachedPlans(entries, 3000, cacheTtl);
  assert.equal(live.map(row => row.id).join(","), "moved,retained");
  assert.equal(live[0].point.longitude, 20.15);
  assert.equal(cacheRules.mapCachedPlans(entries, 50000, cacheTtl).length, 0);
});

test("map authorization scopes replies to the active viewer and mutation invalidation changes the revision", async () => {
  const changes = [];
  const invalidate = load("server/discover-map-invalidation.ts", {
    "node:crypto": require("node:crypto"), "@/lib/discover-map-cache": cacheRules,
    "next/headers": { cookies: async () => ({ set: (...args) => changes.push(args) }) },
  });
  await invalidate.invalidateDiscoverMap();
  await invalidate.invalidateDiscoverMap();
  assert.equal(changes[0][0], cacheRules.mapRevisionCookie);
  assert.notEqual(changes[0][1], changes[1][1]);
  assert.equal(changes[0][2].path, "/");
  const route = id => load("app/api/discover/map/route.ts", {
    "next/server": { NextResponse: { json: (body, opts) => ({ body, ...opts }) } },
    "@/lib/discover": discoverRules, "@/lib/session": { getSessionUserId: async () => id },
    "@/server/activity-map-config": { hasPublicPlanLocations: async () => true },
    "@/server/discover": { getDiscoverMap: async () => ({ venues: [], limited: false }) },
  });
  const request = { url: "http://localhost/?bounds=20,44,21,45" };
  const first = await route("one").GET(request);
  assert.equal(first.headers["Cache-Control"], "private, no-store");
  assert.equal(first.headers["X-IRL-Map-Viewer"], "one");
  assert.equal((await route("two").GET(request)).headers["X-IRL-Map-Viewer"], "two");
  assert.equal((await route(null).GET(request)).status, 401);
});
