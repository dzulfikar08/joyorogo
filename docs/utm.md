# UTM convention (JRG-131)

One set of tags for every link we post or ship, for JoyoRogo and JoyoFit. RevKlik (site id
`88069ee9-6eac-4dc9-a23b-f5757a4b948e`, script `https://app.revklik.com/klikapa.js`) is loaded on joyorogo.com and
fit.joyorogo.com. It reads `utm_source`, `utm_medium`, `utm_campaign` and `utm_content` from the landing URL and reports them
under campaigns and referrers. It does not see anything that happens inside Play or the App Store, so those two use their
own mechanisms (below). Click goals on buttons use `data-revklik-goal` / `data-revklik-goal-location`; they are separate from UTM.

Always lowercase, ASCII, hyphens inside a value, no spaces.

**Threads links carry no UTM or other tracking parameter.** `utm_source=`, `utm_campaign=`, `ref=` and `referrer=` are
in many Threads users' hidden words, which hides the whole post or reply for them (`docs/marketing/social-playbook.md`
section 3.1). Post bare URLs there; RevKlik still counts the visit under the Threads referrer, without a campaign. The
App Store `ct=` token is the one exception: it is not on the list.

## utm_source: where the link was posted

| Value | Use for |
| --- | --- |
| `threads` | Not in links: Threads links are bare (above), RevKlik shows those visits under the Threads referrer |
| `instagram` | Instagram posts, stories, reels |
| `tiktok` | TikTok captions |
| `whatsapp` | WhatsApp status, groups, broadcasts |
| `strava` | The opt-in line in uploaded Strava activity descriptions |
| `joyofit` | Cross-app: links from JoyoFit (app or fit.joyorogo.com) to JoyoRogo |
| `email` | Email we send |

JoyoRogo linking to JoyoFit uses `utm_source=joyorogo`. Add new sources to this table before using them.

## utm_medium: how it was posted

| Value | Meaning |
| --- | --- |
| `social` | A normal post or caption |
| `bio` | Profile bio link |
| `dm` | Direct message or private chat |
| `referral` | A link placed on another page, including a Strava description |
| `app` | A link opened from inside one of our apps |

## utm_campaign: `<yyyy-mm>-<topic>`

Month the campaign started plus a short topic: `2026-10-launch`, `2026-11-ramadan-diary`. Links that live in code for
years (app cards, site buttons, the Strava description) are not dated; use `evergreen-<where>`, for example
`evergreen-today-card`.

## utm_content: post id

Optional. Identifies the single post or variant: the platform post id or a short slug (`abc123`, `reel-a`). Use it when the
same campaign runs several posts.

## Play Store

Play drops UTM parameters on the listing URL. Pass them in `referrer`, URL-encoded (`=` as `%3D`, `&` as `%26`), so they
show up in Play Console acquisition reports and in the install referrer:

```
https://play.google.com/store/apps/details?id=<package>&referrer=utm_source%3Dthreads%26utm_medium%3Dsocial%26utm_campaign%3D2026-10-launch
```

Packages: JoyoRogo `com.joyodigitama.joyorogo`, JoyoFit `com.joyodigitama.joyofit`.

## App Store

Apple uses a campaign token, `ct=`, up to 100 characters, no spaces. App Store Connect groups it as the campaign name.
Source and medium do not exist there, so put the source in the token: `ct=<source>-<yyyy-mm>-<topic>`.

```
https://apps.apple.com/id/app/id6823222101?ct=threads-2026-10-launch
```

## Ready-made links

Replace `2026-10-launch` and the source/medium per post. The rows below are for an Instagram post (`instagram`,
`social`); swap `utm_source` and `utm_medium` for other channels (bio link: `utm_medium=bio`). On Threads use the bare
link in the last column.

| Destination | Link | Threads |
| --- | --- | --- |
| JoyoRogo web | `https://joyorogo.com/?utm_source=instagram&utm_medium=social&utm_campaign=2026-10-launch` | `https://joyorogo.com/` |
| JoyoFit web | `https://fit.joyorogo.com/?utm_source=instagram&utm_medium=social&utm_campaign=2026-10-launch` | `https://fit.joyorogo.com/` |
| JoyoFit guide | `https://fit.joyorogo.com/panduan?utm_source=instagram&utm_medium=social&utm_campaign=2026-10-launch` | `https://fit.joyorogo.com/panduan` |
| JoyoRogo on Play | `https://play.google.com/store/apps/details?id=com.joyodigitama.joyorogo&referrer=utm_source%3Dinstagram%26utm_medium%3Dsocial%26utm_campaign%3D2026-10-launch` | `https://play.google.com/store/apps/details?id=com.joyodigitama.joyorogo` |
| JoyoFit on Play | `https://play.google.com/store/apps/details?id=com.joyodigitama.joyofit&referrer=utm_source%3Dinstagram%26utm_medium%3Dsocial%26utm_campaign%3D2026-10-launch` | `https://play.google.com/store/apps/details?id=com.joyodigitama.joyofit` |
| JoyoRogo on the App Store | `https://apps.apple.com/id/app/id6823222101?ct=instagram-2026-10-launch` | `https://apps.apple.com/id/app/id6823222101?ct=threads-2026-10-launch` (`ct=` is not a hidden word) |

## Already applied in code

| Where | Link tags |
| --- | --- |
| JoyoFit app, Today card (diary, site, Play) | `utm_source=joyofit&utm_medium=app&utm_campaign=evergreen-today-card` (Play via `referrer`) |
| JoyoFit app, Settings cloud section to `/pro` | `utm_source=joyofit&utm_medium=app&utm_campaign=evergreen-cloud-settings` |
| fit.joyorogo.com to `/harga` | `utm_source=joyofit&utm_medium=referral&utm_campaign=evergreen-site-cloud` |
| joyorogo.com store buttons (landing, footer, blog, pricing, ...) | One campaign per place: `ct=joyorogo-evergreen-web-<place>` and Play `utm_campaign=evergreen-web-<place>` (`hero`, `closing`, `harga`, `footer`, `blog`, `blog-footer`, `android-section`, `iphone-section`, `ios-sheet`, `about`, `my-*`, `sg-*`, and `noscript` for the static text in `apps/web/index.html`, which a test keeps equal to the helper), from `appStoreUrl(place)` / `playStoreUrl(place)` in `apps/web/src/lib/store-urls.ts`. App Store Connect reports `ct` only with the provider token `pt`: `APP_STORE_PROVIDER_TOKEN` there is `128562062` (the account's provider id, set 2026-11-18). |
| JoyoRogo app, update gate on iPhone (`/api/config` `app.ios.storeUrl`) | `pt=128562062&ct=joyorogo-evergreen-update` (`apps/server/src/app-version.ts`) |
| Broadcast email, October 2026 campaign | `ct=email-2026-10-broadcast` (`apps/server/src/broadcast-campaign.ts`) |
| Broadcast email, JoyoArto campaign to Joyo Pro (2026-12) | `arto.joyorogo.com/?utm_source=email&utm_medium=broadcast&utm_campaign=2026-12-joyoarto` (`apps/server/src/broadcast-campaign.ts`) |
| JoyoRogo web, Beranda JoyoArto card | `arto.joyorogo.com/?utm_source=joyorogo&utm_medium=app&utm_campaign=joyoarto-crosssell` (`apps/web/src/components/joyoarto-card.tsx`; campaign name chosen by the owner, not `evergreen-*`) |
| Strava activity description (opt-in) | `fit.joyorogo.com/?utm_source=strava&utm_medium=referral&utm_campaign=evergreen-description` |
| Threads mention bot reply (`packages/api/src/lib/threads-bot/reply.ts`) | none: bare `https://joyorogo.com/` (hidden words) |
