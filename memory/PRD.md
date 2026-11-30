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
