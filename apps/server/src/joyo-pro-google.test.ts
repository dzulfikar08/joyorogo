import { afterAll, beforeAll, beforeEach, describe, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { Hono } from "hono";

import { user } from "@joyorogo/db/schema/auth";
import { googlePurchase, payment } from "@joyorogo/db/schema/billing";
import { d1TestDb } from "@joyorogo/db/test-d1";

import { INTERNAL_KEY_HEADER, JOYO_PRO_GOOGLE_PATH, registerJoyoProRoutes } from "./joyo-pro";

const KEY = "k".repeat(64);
const ARTO = "com.joyodigitama.joyoarto";
const TOKEN = "arto-purchase-token-1";
const { client, db } = await d1TestDb();

async function serviceAccountJson() {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const der = new Uint8Array(await crypto.subtle.exportKey("pkcs8", pair.privateKey));
  const body = Buffer.from(der).toString("base64").match(/.{1,64}/g)!.join("\n");
  return JSON.stringify({
    client_email: "svc@p.iam.gserviceaccount.com",
    private_key: `-----BEGIN PRIVATE KEY-----\n${body}\n-----END PRIVATE KEY-----\n`,
  });
}

/** Play's answers for JoyoArto's package: token -> SubscriptionPurchaseV2 JSON. */
const play = new Map<string, unknown>();
const calls: string[] = [];
const emails: { orderId: string; userId: string }[] = [];
let down = false;
const realFetch = globalThis.fetch;
let app: Hono;
let off: Hono;

beforeAll(async () => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("oauth2.googleapis.com")) return Response.json({ access_token: "at", expires_in: 3600 });
    calls.push(`${init?.method ?? "GET"} ${decodeURIComponent(url.split("/applications/")[1] ?? url)}`);
    if (down) return new Response("{}", { status: 503 });
    if (url.includes(":acknowledge")) return Response.json({});
    const found = play.get(decodeURIComponent(url.split("/tokens/")[1] ?? ""));
    return found && url.includes(`/applications/${ARTO}/`) ? Response.json(found) : new Response("{}", { status: 404 });
  }) as typeof fetch;
  const env = { FREE_DAILY_SCANS: "3", JOYO_INTERNAL_KEY: KEY };
  app = new Hono();
  registerJoyoProRoutes(app, {
    env: { ...env, GOOGLE_PLAY_SERVICE_ACCOUNT_JSON: await serviceAccountJson() },
    getDb: () => db,
    onGoogleOrder: async (order) => void emails.push(order),
  });
  off = new Hono();
  registerJoyoProRoutes(off, { env, getDb: () => db });
});
afterAll(() => {
  globalThis.fetch = realFetch;
});
beforeEach(async () => {
  play.clear();
  calls.length = 0;
  emails.length = 0;
  down = false;
  await client.executeMultiple(`DELETE FROM google_purchase; DELETE FROM payment; DELETE FROM account; DELETE FROM "user";`);
});

const ask = (body: unknown, key: string | null = KEY, target = app) =>
  target.request(
    JOYO_PRO_GOOGLE_PATH,
    { method: "POST", headers: { "content-type": "application/json", ...(key === null ? {} : { [INTERNAL_KEY_HEADER]: key }) }, body: JSON.stringify(body) },
    {},
    { waitUntil: () => {}, passThroughOnException: () => {} } as never,
  );

const sub = (over: Record<string, unknown> = {}, line: Record<string, unknown> = {}) => ({
  subscriptionState: "SUBSCRIPTION_STATE_ACTIVE",
  latestOrderId: "GPA.9999-0000-1111-22222",
  acknowledgementState: "ACKNOWLEDGEMENT_STATE_PENDING",
  startTime: "2026-12-31T03:00:00Z",
  lineItems: [
    {
      productId: "pro",
      expiryTime: "2099-01-01T00:00:00Z",
      offerDetails: { basePlanId: "monthly" },
      autoRenewingPlan: { recurringPrice: { currencyCode: "IDR", units: "29000" } },
      ...line,
    },
  ],
  ...over,
});

describe("JoyoArto on Google Play", () => {
  test("401 without the key, 404 while Play billing is off", async () => {
    expect((await ask({ email: "a@x.id" }, null)).status).toBe(401);
    expect((await ask({ email: "a@x.id" }, KEY, off)).status).toBe(404);
  });

  test("answers the account id to attach to the purchase, creating the account once", async () => {
    const first = (await (await ask({ googleSub: "g-1", email: "New@x.id", name: "Ani" })).json()) as { accountId: string };
    const [row] = await db.select().from(user).where(eq(user.email, "new@x.id"));
    expect(first.accountId).toBe(row!.id);
    expect(await (await ask({ googleSub: "g-1", email: "new@x.id" })).json()).toEqual(first);
    expect(await db.select().from(user)).toHaveLength(1);
  });

  test("a purchase is verified under JoyoArto's package, credited once, acknowledged and emailed", async () => {
    play.set(TOKEN, sub());
    const res = await ask({ googleSub: "g-9", email: "buyer@x.id", purchaseToken: TOKEN });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { status: string; joyo: { pro: boolean; source: string } };
    expect(body.status).toBe("granted");
    expect(body.joyo.pro).toBe(true);
    expect(body.joyo.source).toBe("google_play");
    expect(await db.select().from(payment)).toMatchObject([{ orderId: "google:GPA.9999-0000-1111-22222", status: "paid", amountIdr: 29000, source: "joyoarto" }]);
    expect(await db.select().from(googlePurchase)).toMatchObject([{ packageName: ARTO, productId: "pro" }]);
    expect(calls.filter((c) => c.includes(":acknowledge"))).toHaveLength(1);
    expect(emails).toHaveLength(1);

    const again = (await (await ask({ googleSub: "g-9", email: "buyer@x.id", purchaseToken: TOKEN })).json()) as { status: string };
    expect(again.status).toBe("already");
    expect(await db.select().from(payment)).toHaveLength(1);
    expect(emails).toHaveLength(1);
  });

  test("an unknown token is refused and creates no account", async () => {
    expect((await ask({ email: "buyer@x.id", purchaseToken: "not-a-real-token" })).status).toBe(400);
    expect(await db.select().from(user)).toHaveLength(0);
  });

  test("another product is refused", async () => {
    play.set(TOKEN, sub({}, { productId: "keluarga" }));
    const res = await ask({ email: "buyer@x.id", purchaseToken: TOKEN });
    expect(res.status).toBe(400);
    expect(await db.select().from(payment)).toHaveLength(0);
  });

  test("a subscription bought for or linked to another account is refused", async () => {
    play.set(TOKEN, sub({ externalAccountIdentifiers: { obfuscatedExternalAccountId: "someone-else" } }));
    expect((await ask({ email: "one@x.id", purchaseToken: TOKEN })).status).toBe(403);
    play.set(TOKEN, sub());
    expect((await ask({ email: "one@x.id", purchaseToken: TOKEN })).status).toBe(200);
    expect((await ask({ email: "two@x.id", purchaseToken: TOKEN })).status).toBe(403);
  });

  test("a pending purchase credits nothing", async () => {
    play.set(TOKEN, sub({ subscriptionState: "SUBSCRIPTION_STATE_PENDING" }));
    const body = (await (await ask({ email: "buyer@x.id", purchaseToken: TOKEN })).json()) as { status: string; joyo: { pro: boolean } };
    expect(body).toMatchObject({ status: "pending", joyo: { pro: false } });
  });

  test("502 while Play is down, so the app keeps the purchase and retries", async () => {
    play.set(TOKEN, sub());
    down = true;
    expect((await ask({ email: "buyer@x.id", purchaseToken: TOKEN })).status).toBe(502);
    expect(await db.select().from(payment)).toHaveLength(0);
  });
});
