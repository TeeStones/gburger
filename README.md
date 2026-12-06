# G Burger by Galaxy: pickup ordering platform

Three connected sites on one Next.js app and one Redis database:

| Site | Route | Who |
|---|---|---|
| Customer | `/` `/menu` `/checkout` `/order/…` `/location` … | Public |
| Staff | `/staff` | Staff panel password |
| Admin | `/admin` | Admin panel password |

**Pickup only.** There is no delivery code path anywhere: no address fields, no delivery fee, no zones.

## Status: read this first

The code was written and syntax-checked (67 files, 0 syntax errors; slot/phone logic unit-tested) but **has not been built or run** because the build environment had no network for `npm install`. Treat the first `npm install && npm run typecheck && npm run build` as the real test, and expect to fix a few type errors. Nothing below is verified as deployed.

## Stack

Next.js (App Router) · React · TypeScript · Tailwind · Upstash Redis (the only datastore) · Vercel.
3D scroll effects are pure CSS 3D transforms driven by one passive, rAF-throttled scroll listener (no WebGL download), with reduced-motion and no-3D fallbacks.

## Set up

1. `npm install`
2. Create a database at <https://console.upstash.com> (or add the Upstash integration in Vercel). Copy the REST URL and token.
3. Copy `.env.example` to `.env.local` and fill in the values. Never commit real values.
4. `npm run dev`
5. **One-time bootstrap** (seeds the menu and sets the two panel passwords; passwords are scrypt-hashed in Redis and never live in code or git):

```bash
curl -X POST https://YOUR-SITE/api/setup \
  -H "content-type: application/json" \
  -H "x-setup-token: $SETUP_TOKEN" \
  -d '{"adminPassword":"<admin password>","staffPassword":"<staff password>"}'
```

Run the same call again any time to **reset** either password (this is the recovery path if one is forgotten).

6. Sign in at `/admin` → **Menu & prices** and set every price. Items without a price can't be ordered. → **Business settings** to confirm hours and enter latitude/longitude.

## Deploy (GitHub → Vercel)

Push to GitHub, import the repo in Vercel, add the environment variables from `.env.example`, deploy, then run the bootstrap call against the production URL. Test one real order end to end before announcing.

## How orders flow

1. Customer builds a cart, picks a pickup slot, places the order. Server re-prices everything and re-checks ingredient/product availability. A pickup-slot counter (atomic `INCR`) caps orders per slot. A per-checkout idempotency key prevents duplicates.
2. The order is saved in Redis immediately. Staff boards poll every 5 s, so it appears whether or not the customer's browser stays open. Staff get an alert sound and banner.
3. Customer sees Moniepoint transfer details and taps "I've sent the transfer". That does **not** mark it paid.
4. Staff check the transfer in the Moniepoint app and press **Payment received**. Payment status and order status are separate.
5. Workflow: Pending → Confirmed → Preparing → Ready → Collected. Reject/Cancel need a reason; if already paid the order goes to a visible **Refund due** queue (admin overview + staff card) until marked refunded.
6. Every status change is written with a compare-and-set Lua script so two staff can't overwrite each other.
7. **Phone/WhatsApp hand-off:** every order card has a "Send to WhatsApp" button that opens a pre-filled message to the phone-order number. Automatic SMS needs a provider and is not included.

## Availability

Staff (with the permission) or admin set each ingredient, item or extra to Available / Unavailable / Out of stock. The change is one atomic Redis write; the customer menu reads it live (refresh ≤ 15 s) and checkout re-checks it server-side. Essential ingredient off → burgers needing it disappear. Optional ingredient off → left out and shown as "Today without…". Every change records who made it.

## Security (no 2FA, so the panel passwords are the whole defence)

- Passwords hashed with scrypt; sessions are random tokens stored hashed in Redis; cookies are HttpOnly, SameSite=Strict, Secure in production.
- Login is rate-limited per IP and per account (8 tries / 15 min). Use long, unique panel passwords.
- All mutating requests check the Origin header (CSRF) and are authorised server-side.
- Staff cannot reach admin APIs; staff permissions are configurable per account.
- Shared panel logins mean the audit log shows "Staff", not a person. Create individual accounts in Admin → Staff accounts for real accountability.
- Secrets live only in environment variables.

## Redis / backups

Everything persistent is in Redis (hashes for entities, sorted set for the order index, lists for audit/notifications). Confirm in your Upstash plan that **persistence and daily backups are enabled** before going live, and test a restore. This repo does not verify the provider's guarantees.

## Not done / needs you

- Customer accounts and wishlist (guest checkout with a private tracking link is used instead).
- Automated payment verification: Moniepoint transfers are verified by staff by eye. Paystack/Flutterwave could be added later.
- Email notifications are coded (Resend) but off until `RESEND_API_KEY`/`RESEND_FROM` are set and a test reaches a real inbox.
- Google Maps embed needs a restricted Maps Embed API key; without it the Get Directions / Open in Google Maps buttons still work.
- Product photos, logo, real coordinates, confirmed opening hours.
- Legal pages are sensible drafts, not legal advice. Have the owner approve them.

## 3D burger scroll scene

- Code: `components/burger3d/` (React Three Fiber + drei, GSAP ScrollTrigger, Lenis, GLSL in `shaders.ts`).
- Model: `public/models/burger.glb` is generated by `node scripts/build-burger-glb.mjs`. You can replace it with a Blender export as long as the node names match `components/burger3d/config.ts`.
- Falls back to the CSS scene when WebGL2 is unavailable, reduced motion or data-saver is on, or the model fails to load.
- Map: the Find us page uses a keyless Google Maps embed. Set `NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY` for the official embed, and add latitude/longitude in Admin for an exact pin.
