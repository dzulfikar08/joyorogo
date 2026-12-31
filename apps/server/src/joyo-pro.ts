import type { Context, Hono } from "hono";
import { z } from "zod";

import { householdUntil } from "@joyorogo/api/lib/household";

import { JOYOARTO_APPLE_BUNDLE_ID } from "@joyorogo/auth/apple-audience";
import { APPLE_ROOT_CA_G3_SHA256, appleAccountToken, verifyAppleTransactionJws } from "@joyorogo/api/lib/apple";
import { redeemAppleTransaction } from "@joyorogo/api/lib/apple-billing";
import { JOYOARTO_GOOGLE_PLAY_PACKAGE, createGooglePlayClient, googlePlayConfig } from "@joyorogo/api/lib/google-play";
import type { GooglePlayEnv } from "@joyorogo/api/lib/google-play";
import { googleLedgerId, verifyGooglePurchase } from "@joyorogo/api/lib/google-play-billing";
import type { GoogleVerifyResult } from "@joyorogo/api/lib/google-play-billing";
import { findJoyoUser, findOrCreateJoyoUser, joyoProStatus } from "@joyorogo/api/lib/joyo-pro";
import type { LedgerHook } from "@joyorogo/api/lib/revklik";
import type { RateLimitBinding } from "@joyorogo/api/lib/group-preview";
import { paywallConfig, paywallEnabled } from "@joyorogo/api/lib/tiers";
import type { PaywallEnv } from "@joyorogo/api/lib/tiers";
import type { Database } from "@joyorogo/db";
import { user } from "@joyorogo/db/schema/auth";
import { eq } from "drizzle-orm";

import { sameSecret } from "./strava";

export const JOYO_PRO_STATUS_PATH = "/api/internal/joyo-pro/status";
export const JOYO_PRO_APPLE_PATH = "/api/internal/joyo-pro/apple";
export const JOYO_PRO_GOOGLE_PATH = "/api/internal/joyo-pro/google";
export const INTERNAL_KEY_HEADER = "x-joyo-internal-key";

export type JoyoProEnv = PaywallEnv & GooglePlayEnv & {
  /** Shared secret of the sibling apps (JoyoArto) that ask for Joyo Pro status. Unset = the route does not exist. */
  JOYO_INTERNAL_KEY?: string;
  /** Budget of authenticated status calls (wrangler `ratelimits`); unset = no limit (self-host, tests). */
  JOYO_INTERNAL_LIMITER?: RateLimitBinding;
  /** Buyers whose Sandbox purchases get the full period (owner, review logins); see apple-billing. */
  APPLE_SANDBOX_EMAILS?: string;
};

type Deps = {
  env: JoyoProEnv;
  getDb: () => Database;
  onLedger?: LedgerHook;
  /** Sends the receipt of a charged Play order (index.ts: sendOrderEmails), after the answer. */
  onGoogleOrder?: (order: { orderId: string; userId: string }) => Promise<void>;
  /** Tests only: the pinned root of the App Store JWS chain (default Apple Root CA - G3). */
  appleRootSha256?: string;
};

const body = z.object({
  googleSub: z.string().max(255).nullish(),
  email: z.string().max(320),
});

const appleBody = body.extend({
  /** Display name for an account created here. */
  name: z.string().max(200).nullish(),
  /** StoreKit 2 `jwsRepresentation`; absent = only the appAccountToken is wanted. */
  signedTransaction: z.string().max(20_000).nullish(),
});

const googleBody = body.extend({
  /** Display name for an account created here. */
  name: z.string().max(200).nullish(),
  /** Play purchase token; absent = only the obfuscated account id is wanted. */
  purchaseToken: z
    .string()
    .regex(/^[A-Za-z0-9._-]{10,2048}$/)
    .nullish(),
});

/**
 * Joyo Pro status for JoyoArto (docs/joyo-pro.md). JoyoArto has its own accounts in its own D1 but signs in with the
 * same Google OAuth client, so it sends the Google account id and the email of its user and gets back whether that
 * person's JoyoRogo account has Pro. Server to server only: the shared key never reaches a browser.
 *
 * The answer is the same for "no such account" and "not Pro", so it says nothing about whether an email has a
 * JoyoRogo account beyond what the key holder could already learn. Emails are never logged (the request logger
 * prints method and path only, and this route logs nothing of the body).
 */
export function registerJoyoProRoutes(app: Hono, deps: Deps) {
  const { env } = deps;
  /** The shared key and the caller's budget; a Response when the call may not go on. */
  async function refuse(c: Context): Promise<Response | null> {
    const key = env.JOYO_INTERNAL_KEY?.trim();
    if (!key) return c.json({ error: "not_found" }, 404);
    const given = c.req.header(INTERNAL_KEY_HEADER) ?? "";
    if (!given || !(await sameSecret(given, key))) return c.json({ error: "unauthorized" }, 401);
    // One shared bucket for the caller. Not per IP: Workers calling Workers share Cloudflare's egress addresses.
    if (env.JOYO_INTERNAL_LIMITER) {
      const { success } = await env.JOYO_INTERNAL_LIMITER.limit({ key: "joyo-pro-status" });
      if (!success) return c.json({ error: "rate_limited" }, 429, { "Retry-After": "60" });
    }
    return null;
  }

  /** The person's Joyo Pro status re-read after a purchase was credited. */
  async function freshStatus(db: Database, userId: string) {
    const [fresh] = await db.select({ id: user.id, tier: user.tier, founderUntil: user.founderUntil, householdUntil }).from(user).where(eq(user.id, userId)).limit(1);
    return joyoProStatus(db, paywallConfig(env), fresh);
  }

  app.post(JOYO_PRO_STATUS_PATH, async (c) => {
    const refused = await refuse(c);
    if (refused) return refused;
    const parsed = body.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid_body" }, 400);
    const db = deps.getDb();
    const row = await findJoyoUser(db, parsed.data);
    const status = await joyoProStatus(db, paywallConfig(env), row);
    c.header("Cache-Control", "no-store");
    return c.json(status);
  });

  /**
   * JoyoArto's App Store purchases (JoyoArto sells Joyo Pro with its own StoreKit products, `com.joyodigitama.joyoarto.pro.*`).
   * Without `signedTransaction`: the appAccountToken JoyoArto passes to StoreKit for this person, so renewals and
   * refunds (App Store Server Notifications, `/api/billing/apple/notifications`) map to the same JoyoRogo account. With
   * it: the transaction is verified (JoyoArto's bundle only), linked and credited exactly like JoyoRogo's own
   * `/api/billing/apple`, and the person's Joyo Pro status comes back. The JoyoRogo account is found by Google id or
   * verified email, or created (findOrCreateJoyoUser): Joyo Pro is one subscription per JoyoRogo account.
   */
  app.post(JOYO_PRO_APPLE_PATH, async (c) => {
    const refused = await refuse(c);
    if (refused) return refused;
    const parsed = appleBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid_body" }, 400);
    c.header("Cache-Control", "no-store");
    const config = paywallConfig(env);
    if (!paywallEnabled(config)) return c.json({ error: "not_found" }, 404);
    const db = deps.getDb();
    const { signedTransaction, ...who } = parsed.data;

    let transaction = null;
    if (signedTransaction) {
      const verification = await verifyAppleTransactionJws(signedTransaction, {
        rootSha256: deps.appleRootSha256 ?? APPLE_ROOT_CA_G3_SHA256,
        bundleIds: [JOYOARTO_APPLE_BUNDLE_ID],
      });
      if (!verification.ok) {
        console.error(`joyoarto apple purchase rejected: ${verification.reason}`);
        return c.json({ error: "receipt_invalid" }, 400);
      }
      transaction = verification.transaction;
    }

    const row = await findOrCreateJoyoUser(db, who);
    if (!row) return c.json({ error: "no_user" }, 404);
    if (!transaction) return c.json({ appAccountToken: await appleAccountToken(row.id) });

    const result = await redeemAppleTransaction(
      {
        db,
        onLedger: deps.onLedger,
        config: {
          sandboxAllowlist: env.APPLE_SANDBOX_EMAILS,
          fallbackPriceIdr: { monthly: config.founderPriceIdr, yearly: config.founderYearlyPriceIdr },
        },
      },
      { userId: row.id, email: who.email.trim().toLowerCase(), transaction },
    );
    if (!result.ok) {
      const status = result.error === "other-account" || result.error === "family-shared" ? 403 : result.error === "busy" ? 409 : 400;
      return c.json({ error: result.error }, status);
    }
    return c.json({
      status: result.status,
      sandbox: transaction.environment === "Sandbox" && result.status === "granted" && result.amountIdr === 0,
      joyo: await freshStatus(db, row.id),
    });
  });

  /**
   * JoyoArto's Google Play purchases (subscription `pro` of JoyoArto's own Play app). Same shape as the App Store route:
   * without `purchaseToken`, the id JoyoArto passes to Play as obfuscatedAccountId for this person; with it, the token is
   * checked with Play under JoyoArto's package only, linked, credited and acknowledged exactly like `/api/billing/google`,
   * and the person's Joyo Pro status comes back. Renewals and refunds arrive at `/api/billing/google/rtdn`.
   */
  const play = paywallEnabled(paywallConfig(env)) ? googlePlayConfig(env) : null;
  const playClient = play?.packageNames.includes(JOYOARTO_GOOGLE_PLAY_PACKAGE)
    ? createGooglePlayClient({ ...play, packageName: JOYOARTO_GOOGLE_PLAY_PACKAGE })
    : null;

  app.post(JOYO_PRO_GOOGLE_PATH, async (c) => {
    const refused = await refuse(c);
    if (refused) return refused;
    const parsed = googleBody.safeParse(await c.req.json().catch(() => null));
    if (!parsed.success) return c.json({ error: "invalid_body" }, 400);
    c.header("Cache-Control", "no-store");
    if (!play || !playClient) return c.json({ error: "not_found" }, 404);
    const config = paywallConfig(env);
    const db = deps.getDb();
    const { purchaseToken, ...who } = parsed.data;

    // A token Play does not know must not create an account.
    if (purchaseToken) {
      try {
        if (!(await playClient.getSubscription(purchaseToken))) return c.json({ error: "receipt_invalid" }, 400);
      } catch (error) {
        console.error("joyoarto google purchase check failed:", error);
        return c.json({ error: "unreachable" }, 502);
      }
    }
    const row = await findOrCreateJoyoUser(db, who);
    if (!row) return c.json({ error: "no_user" }, 404);
    if (!purchaseToken) return c.json({ accountId: row.id });

    let result: GoogleVerifyResult;
    try {
      result = await verifyGooglePurchase(
        {
          db,
          clientFor: (packageName) => (packageName === JOYOARTO_GOOGLE_PLAY_PACKAGE ? playClient : null),
          config: play,
          onLedger: deps.onLedger,
          fallbackPriceIdr: { monthly: config.founderPriceIdr, yearly: config.founderYearlyPriceIdr },
        },
        { purchaseToken, userId: row.id, packageName: JOYOARTO_GOOGLE_PLAY_PACKAGE },
      );
    } catch (error) {
      console.error("joyoarto google verify failed:", error);
      return c.json({ error: "unreachable" }, 502);
    }
    if (!result.ok) {
      switch (result.error) {
        case "other-account":
          return c.json({ error: "other-account" }, 403);
        case "busy":
          return c.json({ error: "busy" }, 409);
        case "no-user":
          return c.json({ error: "no_user" }, 404);
        case "wrong-product":
          return c.json({ error: "wrong-product" }, 400);
        default:
          return c.json({ error: "receipt_invalid" }, 400);
      }
    }
    if (result.status === "granted" && result.amountIdr > 0 && deps.onGoogleOrder) {
      c.executionCtx.waitUntil(
        deps
          .onGoogleOrder({ orderId: googleLedgerId(result.orderId), userId: row.id })
          .catch((error: unknown) => console.error("joyoarto order email failed:", error)),
      );
    }
    return c.json({ status: result.status, joyo: await freshStatus(db, row.id) });
  });
}
