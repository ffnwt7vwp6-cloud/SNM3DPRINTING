# Requirements: SNM3DPRINTING

## Core Value
"Create a modern, sleek e-commerce website dedicated exclusively to selling 3D-printed products."

## Personas & Roles
- Shopper: browses, searches, buys, has a customer account.
- Admin (store owner): "I just wanna be able to customise it so I can add or remove products add my own photos"; sees orders.

## Features
- Categories: home décor, gadgets, desk accessories, collectibles, toys, phone accessories, and custom 3D-printed items.
- Clean homepage, product search and filters, individual product pages, shopping cart, secure checkout, customer accounts.
- Custom items: "set product customers can buy, when clicked on different colours can be chosen" (colour choice on products).
- Admin dashboard: add/remove products, upload own photos, see orders.

## UI/UX Rules
"Use a futuristic, minimalist design with bold typography, eye-catching product images, and vibrant accent colours. Make the website professional, easy to navigate, mobile-friendly, and visually appealing."

## Integrations
- Payments: Stripe (Emergent-managed, no keys needed; owner goes live by claiming account). User: "the main thing is probably being able to connect my account for online transactions".
- Login: Email and password AND Google login (managed by Emergent).
- File uploads for product photos (Emergent-managed).

## Seed Data
Demo products across the categories so the store isn't empty (owner will replace with own).

## Round 2
User: "yeah add that pls also change the layer height to 0.2mm"
("that" = all four suggested items, assumed by E1:)
- Order emails: email customers when they order and again when the order is shipped (Resend, Emergent-managed).
- Colour photos: show a different product photo for each colour a shopper picks; admin can upload a photo per colour.
- Product reviews: buyers leave star ratings and photos of their prints.
- Custom quote requests: customers upload their own design and ask for a price; admin sees requests and can reply with a quote.
- Homepage stat: change "0.12mm layer precision" to 0.2mm.
