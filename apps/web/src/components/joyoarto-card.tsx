import { Button } from "@joyorogo/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { Wallet, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { Card } from "@/components/kit/surface";
import { profileOptions } from "@/components/profil/shared";
import { useAppConfig } from "@/lib/app-config";
import { useSession } from "@/lib/auth-client";

/** JoyoArto landing, tagged per docs/utm.md (the campaign name was set by the owner). */
export const JOYOARTO_CARD_URL =
  "https://arto.joyorogo.com/?utm_source=joyorogo&utm_medium=app&utm_campaign=joyoarto-crosssell";

const dismissedKey = (userId: string) => `jrg-joyoarto-card-${userId}`;

function dismissedBefore(userId: string): boolean {
  try {
    return localStorage.getItem(dismissedKey(userId)) === "1";
  } catch {
    // Storage blocked (private mode): treat as dismissed rather than showing it every visit.
    return true;
  }
}

/**
 * Joyo Pro covers JoyoArto (docs/joyo-pro.md). Pro members are told their subscription already works there; free users
 * that Pro includes it. Only where Joyo Pro is sold (billing on). Closed for good per account on this browser.
 */
export function JoyoArtoCard() {
  const { t } = useTranslation("home");
  const config = useAppConfig();
  const profile = useQuery(profileOptions);
  const userId = useSession().data?.user.id ?? null;
  const [closed, setClosed] = useState<string | null>(null);

  if (config.data?.billing !== true || !profile.data || !userId) return null;
  if (closed === userId || dismissedBefore(userId)) return null;
  const pro = profile.data.tier === "founder";

  const dismiss = () => {
    try {
      localStorage.setItem(dismissedKey(userId), "1");
    } catch {
      // Nothing to persist to; the state below still hides it for this visit.
    }
    setClosed(userId);
  };

  return (
    <Card className="py-4 pr-2" data-revklik-goal-location="joyoarto-card">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-tidur-soft text-tidur-ink">
          <Wallet className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-extrabold">{pro ? t("joyoarto.titlePro") : t("joyoarto.titleFree")}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{pro ? t("joyoarto.body") : t("joyoarto.bodyFree")}</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-3 min-h-11"
            render={<a href={JOYOARTO_CARD_URL} target="_blank" rel="noreferrer" data-revklik-goal="joyoarto-open" />}
          >
            {t("joyoarto.open")}
          </Button>
        </div>
        <Button variant="ghost" size="icon" className="size-11 shrink-0" aria-label={t("joyoarto.dismiss")} onClick={dismiss}>
          <X className="size-4" aria-hidden />
        </Button>
      </div>
    </Card>
  );
}
