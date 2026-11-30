import uuid
from datetime import datetime, timezone

from db import db

IMG = "https://static.prod-images.emergentagent.com/jobs/b223f6d0-8aba-4302-990e-d5d9c5cf593c/images/"

C = {
    "cyan": {"name": "Hyper Cyan", "hex": "#00F0FF"},
    "black": {"name": "Stealth Black", "hex": "#16181F"},
    "white": {"name": "Lunar White", "hex": "#F1F5F9"},
    "violet": {"name": "Cosmic Violet", "hex": "#7928CA"},
    "amber": {"name": "Atomic Amber", "hex": "#FF9900"},
    "sage": {"name": "Prismatic Sage", "hex": "#10B981"},
    "coral": {"name": "Hot Coral", "hex": "#FF3366"},
    "silk": {"name": "Rainbow Silk", "hex": "#B44CFF"},
}

DEMO = [
    ("Helix Faceted Vase", "home-decor", 39.0, "1346019cccac32b127d22f0a9fd39d495036ec085b8f28d7ef652a7553ca777d.jpeg",
     "A twisting low-poly vase printed in spiral mode for a seamless, watertight finish. Holds dried or fresh stems.", ["white", "black", "cyan", "sage"], True),
    ("Polygon Succulent Planter", "home-decor", 24.0, "cf8e887d6d5ef61ce079462c8c312da30544602dfcf181d701a7920504dd9d3a.jpeg",
     "Faceted geometric planter with a hidden drainage tray. Perfect for succulents and small cacti.", ["sage", "white", "black", "coral"], False),
    ("Lattice Orb Sculpture", "collectibles", 59.0, "6eed4e34aec871f959dd405dae2fe3e8529b5e8d5f3950e2d71968401acf0aa7.jpeg",
     "A parametric lattice sphere that throws incredible shadows. Printed with 0.12mm layers for crisp detail.", ["cyan", "violet", "white", "amber"], True),
    ("Hex Modular Desk Organizer", "desk-accessories", 34.0, "aec53e5113c3cf063c18f123144bc7988eddfe93a16f5cef77f775c6e1b216be.jpeg",
     "Snap-together hexagonal cells for pens, tools and brushes. Rearrange the layout whenever you like.", ["black", "cyan", "white", "amber"], True),
    ("Arc Headphone Stand", "desk-accessories", 45.0, "d64fe09ddda542bd64567122a992845e4ab0d18e025d299e9c94b6208cd320e0.jpeg",
     "A sweeping arc stand with a weighted base that keeps your headphones shaped and your desk clean.", ["amber", "black", "white", "coral"], False),
    ("Prism Phone Stand", "phone-accessories", 19.0, "dbe0f9e8f408f97f8ac0a20a905b5fa17bd39da5325f75bb8d4d07358b051dff.jpeg",
     "Angular stand with a cable pass-through. Fits every phone in portrait or landscape.", ["violet", "black", "cyan", "white"], True),
    ("Flexi Crystal Dragon", "toys", 29.0, "b0fee4c47362024f10559b2cf14905eb8d6f8b72b4ca5bbe94c7b229e7d579bc.jpeg",
     "Fully articulated dragon printed in place - no assembly. Every segment wiggles. Kids and adults love it.", ["silk", "cyan", "amber", "sage"], True),
    ("Vanguard Mech Figurine", "collectibles", 79.0, "a483dad358ea57241bc14a75f5dba1a9f92d0533fad1588a887de1a0ac695877.jpeg",
     "A highly detailed mech collectible on a hex display base. Hand-finished after printing.", ["black", "white", "cyan"], False),
    ("Cable Clip & Wall Mount Kit", "gadgets", 22.0, "a9089ec8fb872df0bb3a657acc9ceaf2c1c0d9b6be3266b14aeca596d5ea42c3.jpeg",
     "Ten cable clips plus a wall-mounted gadget holder. Tame the cable chaos behind your setup.", ["amber", "black", "white", "cyan"], False),
    ("Custom Name Sign", "custom", 49.0, "1b83f94a069eda5bd44596a4e7a1ff6cb1a04428d0680c7dff0c03091beee28f.jpeg",
     "Your name or word in bold raised letters on a two-tone base. Add your text in the custom note at checkout.", ["cyan", "coral", "amber", "violet", "white"], True),
]


async def seed_products():
    if await db.products.count_documents({}) > 0:
        return
    docs = []
    for name, cat, price, img, desc, colors, featured in DEMO:
        docs.append({
            "id": str(uuid.uuid4()), "name": name, "category": cat, "price": price, "description": desc,
            "images": [IMG + img], "colors": [C[c] for c in colors], "stock": 25, "featured": featured,
            "allow_custom_note": cat == "custom", "created_at": datetime.now(timezone.utc).isoformat(),
        })
    await db.products.insert_many(docs)
