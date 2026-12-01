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
