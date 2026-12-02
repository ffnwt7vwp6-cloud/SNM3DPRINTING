# PRD: SNM3DPRINTING

## Original problem statement
See /app/memory/product/requirements.md. It describes a modern, sleek e-commerce site that sells only 3D-printed products. It needs categories, search and filters, product pages with colour choice, a cart, Stripe checkout, customer accounts (email/password and Google), and an admin dashboard where the owner can add and remove products, upload photos and see orders.

## Architecture
- **Backend (FastAPI + MongoDB, /app/backend):**
  - `server.py`: products, categories, admin CRUD, uploads, orders, stats.
  - `auth.py`: JWT email login and Emergent Google auth. Both use the `users` collection with a custom `user_id`.
  - `payments.py`: Stripe claimable sandbox using dynamic `price_data` line items in AUD.
    - Tax mode is "Stripe calculates only", with automatic tax. If that is not available it falls back to no tax.
    - Status is polled, and there is a webhook at /api/stripe/webhook.
  - `storage.py`: Emergent object storage. Photos are served at /api/files/{path}.
  - `seed.py`: 10 demo products.
- **Frontend (React):**
  - Pages: Home, Shop, Product, Login, Account, Payment success/cancel, and Admin (Products and Orders tabs).
  - Cart is kept in localStorage and shown in a drawer.

## Personas
- **Shopper:** browses, searches, picks colours, buys, and views their order history.
- **Admin (store owner):** manages products and photos, and manages order statuses.

## Implemented (2026-11-30)
- Homepage with hero, category pills with counts, featured products and a custom-print call to action.
- Shop page with search, category filter, two-handle price slider and sort.
- Product page with colour swatches, a personalisation note (for custom items), quantity limited to stock, and add to cart.
- Cart drawer with a free-shipping progress bar (free over A$80, otherwise A$9.95).
- Stripe hosted checkout, which checks stock, then a success page that polls for payment confirmation. Paid orders reduce stock.
- Email/password register and login, with httpOnly JWT cookies, refresh, and lockout after 5 failed attempts. Emergent Google login.
- Admin dashboard:
  - Stats: revenue, orders, items to print, products and customers.
  - Product management: add, edit and delete, photo upload and a colour editor.
  - Orders list with a status filter and status updates.

## Implemented: Round 2 (2026-11-30)
- **Order emails** (Resend, Emergent-managed, sender name "SNM3DPRINTING"):
  - A confirmation email goes out when an order is paid.
  - A shipped email goes out when the admin sets the order to Shipped.
  - A quote-ready email goes out when the admin sends a price.
  - Each order email is sent only once (an atomic flag on the order).
- **Colour photos:** each colour can have its own photo, which the admin uploads with the camera button on the colour chip.
  - Choosing a colour swaps the main photo, and colour photos also show as thumbnails.
  - The cart uses the photo of the chosen colour.
- **Reviews:** only customers with a paid order for the product can leave one, and only one per product.
  - A review has 1–5 stars, a comment and up to 4 photos.
  - The average rating shows on the product page and the shop card, and the admin can delete reviews.
- **Custom quotes:** shoppers use /quote to upload design files (private; stl/obj/3mf/step/pdf/zip/images, 50MB each), a description, colour and quantity.
  - The admin Quotes tab lets the owner set a price and message, or decline.
  - The customer accepts and pays from their account through Stripe.
  - Paying a quote creates an order and marks the quote as paid. Older checkout sessions for the same quote are expired.
- **Layer height:** the homepage and product pages now show 0.2mm.

## Implemented: Round 3 (2026-11-30)
- **Quote alerts:** the owner gets an email for each new quote request. The address is stored in db.settings (id=store), seeded from OWNER_EMAIL (massimofasulo10@gmail.com) and editable in Admin > Quotes.
- **Discount codes:** % or A$ off, with optional minimum spend, usage limit, expiry and first-order-only.
  - Managed in Admin > Discounts; shoppers apply them in the cart.
  - Checkout applies the discount as a one-off Stripe coupon.
- **Order tracking:**
  - Customers see a progress bar (Paid, Printing, Shipped, Delivered) with dates from status_history.
  - The admin can add a carrier and tracking number, which appear in the account and in the shipped email.
- **Wishlist:** guests' saves are kept in localStorage, and logged-in users' saves are stored on users.wishlist. Guest items merge into the account on login.

## Fixes: Round 4 (2026-12-01)
- **Discount limits enforced:**
  - Starting checkout reserves one use of the code (promo_codes.claimed, atomic and capped at max_uses).
  - Each shopper has one open checkout per code. A new one expires the old Stripe session and gives its use back, and a per-user lock (promo_locks, TTL) stops parallel duplicates.
  - Checkouts using a code expire after 30 minutes. Stale ones are released on the next checkout, and webhook or status-poll expiry releases each use exactly once.
  - When a shopper pays any order, their other open first-order checkouts are expired.
  - A shopper who holds a reservation can re-apply their own code.
  - The admin list shows uses that are reserved in open checkouts.
- **Cart rechecks the code** whenever the total changes; it is removed with the reason if it no longer applies. The code also clears when the cart empties or the user logs out.
- **Wishlist errors** now show a toast. The admin on/off switch is cyan with an On/Off label.
- **Layout:** the header fits with no overlap or overflow from 320px to 1920px; at lg the search box becomes an icon, and below sm the account link moves into the menu. The admin dashboard has no sideways scroll on mobile.
- **Checkout errors:** a Stripe InvalidRequestError at checkout now returns a 400 with a message instead of a 500.
- Free shipping is still based on the total before the discount (owner's choice).

## Implemented: Round 5 (2026-12-01): terms, age warning, Apple Pay, Australia-only shipping, sold out
- **Terms & Conditions page (/terms):**
  - Draft Australian store terms covering ACL guarantees, returns, shipping, payments, discount codes, quotes, sold-out items and privacy. The default text is in backend/terms_default.py.
  - The owner edits and previews it in Admin > Terms (stored in db.settings terms_text and terms_updated_at). GET /api/terms is public; PUT /api/admin/terms is admin only.
  - Linked from the footer and the cart.
  - **Owner must still replace** the [Your business name] / ABN / [Your contact email] placeholders.
- **6+ age warning:** shown only on the Terms page, as a yellow box at the top.
- **Apple Pay:** Stripe Checkout uses dynamic payment methods with no payment_method_types restriction. The account's payment method configuration has apple_pay on, so it shows on Apple devices; testing saw the button. Klarna, Zip and Link also show.
- **Australia-only shipping:** Stripe shipping_address_collection.allowed_countries is ["AU"]. The footer and cart notes say so.
- **Sold out:**
  - The owner marks a whole product (sold_out) or single colours (colors[].sold_out) in the product editor. A product counts as sold out when sold_out is set, stock is 0, or every colour is sold out.
  - Shoppers see a badge on the product, and sold-out swatches are crossed out. Add to cart is disabled, with the label "Sold out" or "Colour sold out".
  - The default colour and quick add use the first available colour.
  - The cart drawer re-checks items against the catalogue, flags sold-out or unavailable items, and blocks checkout until they are removed.
- **Checkout messages:**
  - A product that is sold out or has zero stock returns "X is sold out".
  - A colour name that no longer exists returns 400 "X is no longer available in Y - please pick another colour" instead of silently switching colour.
  - Re-tested 2026-12-01: zero stock → 400 "Prism Phone Stand is sold out"; unknown colour "Neon Pink" → 400 with that message; a valid colour still creates a session.
- **Store state after testing:** all products are in stock (25), no product or colour is marked sold out, the default terms are in place, and there are no pending orders.

## Implemented: Round 6 (2026-12-02): shipping by postcode (Australia Post zones), print time badge
- **Shipping zones** (backend/shipping.py) are built from the Australia Post Parcel Post zones in the Rates Determination. The first matching zone wins. All rates are editable placeholders:
  - Metro (N1, V1, Q1, S1, W1): A$9.95.
  - Regional (N2, V2, Q2, S2): A$12.95. ACT is N2, so Canberra is Regional.
  - Remote, WA, NT & TAS (Q3, Q4, W2, W3, T1, NT1): A$16.95.
  - Islands (NF, W4): A$24.95.
  - Any other postcode: A$24.95 (fallback).
- **Storage and endpoints:**
  - The config is stored in db.settings id=shipping. If none is saved, the defaults apply.
  - GET /api/shipping/quote is public.
  - GET/PUT /api/admin/shipping and GET /api/admin/shipping/defaults are admin only.
- **Free shipping over A$80 is unchanged:** it is based on the subtotal before discount, and the postcode is optional over A$80.
- **Cart:**
  - Postcode input, remembered in localStorage. It shows the zone and rate, and checkout is disabled until a valid postcode is entered under A$80 and while a quote is loading.
  - A stale quote is cleared when the postcode changes.
- **Checkout:**
  - Requires a postcode under A$80. The Stripe shipping option reads "Shipping to {postcode} - {zone}", and the order stores shipping_postcode and shipping_zone.
  - After payment, if the Stripe delivery postcode would cost a different rate, the order gets shipping_mismatch, shown as a warning in Admin > Orders. Hosted Stripe Checkout can't re-price shipping live.
- **Admin > Shipping:** edit zones (name, Australia Post label, ranges, rate), add or remove zones, set the fallback rate, reload the Australia Post defaults, test a postcode, and see a warning for overlapping ranges.
- **Print time badge:**
  - Every product page shows "Printed & dispatched by {date} if you order today". The date counts print_days business days in Sydney time and skips weekends and national public holidays (New Year, Australia Day, Good Friday, Easter Monday, Anzac Day, Christmas, Boxing Day, plus weekend substitutes).
  - The badge is hidden when the product is sold out.
  - The product form field is "Print & dispatch time (business days)", saved as print_days (1-30, default 2 = 48h).
- **Other changes:**
  - The Stripe keys no longer have hard-coded fallbacks.
  - Older tests now send postcode 2000.
- **Tests:** 104/104 backend tests pass, excluding the two owner-alert tests, which only run with a real owner inbox. iteration_6 frontend passed 100%.

## Implemented: Round 5b (2026-12-02): product size
- **Admin product form:** new "Size in mm (width x depth x height)" field (e.g. 22x22x12), saved as product.size (optional, max 40 characters; 422 if longer). Leave it empty to hide the size.
- **Product page:** shows a Size pill with a ruler icon, formatted like "22 × 22 × 12 mm" (formatSize in lib/product.js; "mm" is added if missing).
- **Products:** none of the seeded products has a size set; the owner adds sizes.

## Implemented: Round 6 (2026-12-02): footer contact and socials
- **Footer contact block** (Footer.jsx, under the brand blurb on every page):
  - Business email snm3dprintingab@gmail.com as a mailto link.
  - Instagram (@snm_3dprinting, https://www.instagram.com/snm_3dprinting, tracking params dropped) and TikTok (@sm3d75) as pill buttons that open in a new tab with rel=noopener.
  - No Facebook or other socials.
- **TikTok link checked:**
  - https://www.tiktok.com/@sm3d75 opens the profile (uniqueId "sm3d75").
  - https://www.tiktok.com/sm3d75 (no @) redirects to TikTok's 404, so the @ version is used.
- **Instagram:** could not be verified from the server (Instagram returns a 429 rate limit / login redirect to bots). The link uses the handle the owner gave.
- **Layout fix:** the footer wordmark overlapped the "SHOP" heading at 768px; it now uses md:text-xl lg:text-3xl.
- **Checked** at 320, 390, 640, 768, 900, 1024, 1280 and 1920px: no overlap, no horizontal scroll, all links correct.

## Backlog
- **P1:**
  - Email order confirmations (Resend). Done in Round 2.
  - Product reviews. Done in Round 2.
  - Separate photos for each colour. Done in Round 2.
  - Review moderation queue.
  - Email notification to the owner when a new quote arrives (needs the owner's inbox email).
- **P2:**
  - Promo codes.
  - STL file upload for custom quotes.
  - Light mode toggle.
  - Wishlist.
