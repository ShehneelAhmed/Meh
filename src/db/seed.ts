import crypto from "node:crypto";
import { executeSql, queryOne, withTransaction } from "@/db/pool";
import { hashPassword } from "@/lib/security";
import { logger } from "@/lib/logger";

const PERMISSIONS: Array<[string, string, string]> = [
  ["products.read", "products", "View products and cost prices"],
  ["products.write", "products", "Create and edit products and variants"],
  ["products.delete", "products", "Archive or delete products"],
  ["inventory.read", "inventory", "View stock levels and logs"],
  ["inventory.write", "inventory", "Add, remove, or adjust stock"],
  ["orders.read", "orders", "View all customer orders"],
  ["orders.write", "orders", "Update order status and shipments"],
  ["orders.refund", "orders", "Approve returns and process refunds"],
  ["customers.read", "customers", "View customer profiles and order history"],
  ["customers.write", "customers", "Update customer support records"],
  ["categories.write", "categories", "Create, edit, and delete categories/collections"],
  ["marketing.read", "marketing", "View discounts, coupons, and campaigns"],
  ["marketing.write", "marketing", "Manage discounts, coupons, and campaigns"],
  ["finance.read", "finance", "View revenue, COGS, profit, and expenses"],
  ["finance.write", "finance", "Record expenses and financial adjustments"],
  ["customize.read", "customize", "View draft website customization"],
  ["customize.write", "customize", "Edit and publish website theme, layout, and content"],
  ["shipping.write", "shipping", "Manage Pakistan shipping zones and rates"],
  ["settings.write", "settings", "Update store, payment, tax, email, and AI settings"],
  ["users.manage", "users", "Manage admin users and role permissions"],
  ["ai.use", "ai", "Use Admin Gemini AI Command Center"],
  ["ai.destructive", "ai", "Confirm destructive or bulk AI operations"],
];

const ROLE_DEFS: Array<{
  name: string;
  slug: string;
  description: string;
  permissions: string[];
}> = [
  {
    name: "Super Admin",
    slug: "super_admin",
    description: "Full unrestricted access to all modules, settings, and AI tools",
    permissions: PERMISSIONS.map((p) => p[0]),
  },
  {
    name: "Store Manager",
    slug: "store_manager",
    description: "Manage products, inventory, orders, customers, marketing, and storefront",
    permissions: [
      "products.read",
      "products.write",
      "inventory.read",
      "inventory.write",
      "orders.read",
      "orders.write",
      "orders.refund",
      "customers.read",
      "customers.write",
      "categories.write",
      "marketing.read",
      "marketing.write",
      "finance.read",
      "customize.read",
      "customize.write",
      "shipping.write",
      "ai.use",
    ],
  },
  {
    name: "Inventory Manager",
    slug: "inventory_manager",
    description: "Manage products, variants, and stock adjustments",
    permissions: [
      "products.read",
      "products.write",
      "inventory.read",
      "inventory.write",
      "categories.write",
      "ai.use",
    ],
  },
  {
    name: "Order Manager",
    slug: "order_manager",
    description: "Process orders, shipments, returns, and customer support",
    permissions: [
      "orders.read",
      "orders.write",
      "orders.refund",
      "customers.read",
      "customers.write",
      "shipping.write",
      "ai.use",
    ],
  },
  {
    name: "Marketing Manager",
    slug: "marketing_manager",
    description: "Manage discounts, coupons, campaigns, banners, and homepage layout",
    permissions: [
      "products.read",
      "marketing.read",
      "marketing.write",
      "customize.read",
      "customize.write",
      "ai.use",
    ],
  },
];

export const DEFAULT_WEBSITE_SETTINGS = {
  brand: {
    name: "meh.",
    tagline: "Minimalist Pakistani Contemporary Fashion",
    logoUrl: "/images/brand/meh-logo.svg",
    faviconUrl: "/images/brand/meh-favicon.svg",
    siteTitle: "meh. — Minimalist Fashion & Apparel Pakistan",
    siteDescription:
      "Elevated monochrome essentials, tailored silhouettes, and breathable fabrics crafted for modern Pakistan.",
  },
  announcementBar: {
    enabled: true,
    text: "Complimentary Nationwide Delivery on Orders Above Rs. 5,000 · Cash on Delivery & Online Payments",
    linkLabel: "Shop New Arrivals",
    linkHref: "/new-arrivals",
    bgColor: "#111111",
    textColor: "#FAF9F6",
  },
  promoPopup: {
    enabled: false,
    title: "Welcome to meh.",
    description: "Enjoy 10% off your first order with code WELCOME10.",
    couponCode: "WELCOME10",
    ctaLabel: "Explore Collection",
    ctaHref: "/shop",
  },
  contact: {
    email: "care@meh.pk",
    phone: "+92 300 0000634",
    whatsapp: "+92 300 0000634",
    address: "Plot 14-C, Lane 4, Bukhari Commercial, DHA Phase 6, Karachi, Pakistan",
    supportHours: "Mon – Sat, 10:00 AM – 8:00 PM PKT",
  },
  social: {
    instagram: "https://instagram.com/meh.pk",
    facebook: "https://facebook.com/meh.pk",
    tiktok: "https://tiktok.com/@meh.pk",
    youtube: "",
  },
  footer: {
    aboutBlurb:
      "meh. is an independent Pakistani contemporary fashion label dedicated to quiet luxury, natural fibers, and enduring silhouettes.",
    copyrightText: "© 2026 meh. All rights reserved.",
    newsletterHeading: "Join the Journal",
    newsletterSubheading:
      "Early access to capsule drops, private sales, and editorial dispatches.",
  },
  pages: {
    aboutHeroTitle: "Designed in Restraint. Tailored for Everyday.",
    aboutBody:
      "Founded in Karachi, meh. strips away visual noise to focus on proportion, tactile textiles, and effortless everyday dressing. Every garment is produced in small, traceable runs using combed Pakistani cotton, breathable linen, and structured fleece milled to endure seasons rather than cycles.",
    faqItems: [
      {
        question: "How long does delivery take across Pakistan?",
        answer:
          "Orders in Karachi, Lahore, and Islamabad typically arrive within 2–3 business days. Other major cities take 3–5 business days.",
      },
      {
        question: "Do you offer Cash on Delivery (COD)?",
        answer:
          "Yes, Cash on Delivery is available nationwide, alongside secure online card and wallet payments via Safepay.",
      },
      {
        question: "What is your return and exchange policy?",
        answer:
          "Unworn garments with original tags can be exchanged or returned within 14 days of delivery.",
      },
      {
        question: "How do I choose the right size?",
        answer:
          "Each product page includes garment measurements and fit notes. You can also ask our Fashion Assistant for personalized sizing guidance.",
      },
    ],
    shippingPolicy:
      "We dispatch all orders within 24 business hours from our Karachi fulfillment center. Flat delivery charges apply by city zone, and orders meeting the free shipping threshold qualify automatically at checkout.",
    returnPolicy:
      "Items may be returned or exchanged within 14 days of receipt provided they are unworn, unwashed, and have all original tags attached. Refunds for online payments are processed within 5–7 business days; COD refunds are issued via bank transfer or store credit.",
    privacyPolicy:
      "We collect only the information required to fulfill your orders, personalize your shopping experience, and communicate order updates. Your payment details are never stored on our servers.",
    termsConditions:
      "All prices are listed in Pakistani Rupees (PKR). Orders are subject to stock availability and verification. By placing an order with meh., you agree to our shipping, return, and fair-use terms.",
  },
  commerce: {
    currency: "PKR",
    currencySymbol: "Rs.",
    taxEnabled: false,
    taxRatePercent: 0,
    codEnabled: true,
    onlinePaymentEnabled: true,
    defaultShippingCharge: 250,
    freeShippingThreshold: 5000,
    lowStockDefaultThreshold: 10,
    reservationExpiryMinutes: 20,
    maintenanceMode: false,
    maintenanceMessage:
      "We are curating our next seasonal capsule. Back online shortly.",
  },
  ai: {
    customerAssistantEnabled: true,
    customerAssistantName: "meh. Stylist",
    adminAgentEnabled: true,
    requireConfirmationForDestructive: true,
  },
};

export async function seedDatabase(): Promise<void> {
  await withTransaction(async (conn) => {
    // 1. Permissions & Roles
    for (const [code, module, description] of PERMISSIONS) {
      await conn.execute(
        `INSERT INTO permissions (code, module, description)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE module = VALUES(module), description = VALUES(description)`,
        [code, module, description]
      );
    }

    for (const roleDef of ROLE_DEFS) {
      await conn.execute(
        `INSERT INTO roles (name, slug, description, is_system)
         VALUES (?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description)`,
        [roleDef.name, roleDef.slug, roleDef.description]
      );
      const [[roleRow]] = await conn.query<any[]>(
        "SELECT id FROM roles WHERE slug = ? LIMIT 1",
        [roleDef.slug]
      );
      for (const permCode of roleDef.permissions) {
        const [[permRow]] = await conn.query<any[]>(
          "SELECT id FROM permissions WHERE code = ? LIMIT 1",
          [permCode]
        );
        if (permRow) {
          await conn.execute(
            "INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES (?, ?)",
            [roleRow.id, permRow.id]
          );
        }
      }
    }

    // 2. Seed Bootstrap Super Admin & Sample Customer
    const adminEmail = (process.env.SEED_ADMIN_EMAIL || "admin@meh.pk").toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || "ChangeMeNow!2026";
    const existingAdmin = await queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [adminEmail],
      conn
    );
    let adminId: number;
    if (!existingAdmin) {
      const hash = await hashPassword(adminPassword);
      const res = await executeSql(
        `INSERT INTO users (uuid, full_name, email, phone, password_hash, user_type, is_active, email_verified_at)
         VALUES (?, 'meh. Principal Admin', ?, '+92 300 0000634', ?, 'admin', 1, NOW())`,
        [crypto.randomUUID(), adminEmail, hash],
        conn
      );
      adminId = res.insertId;
    } else {
      adminId = existingAdmin.id;
    }
    const [[superRole]] = await conn.query<any[]>(
      "SELECT id FROM roles WHERE slug = 'super_admin' LIMIT 1"
    );
    if (superRole) {
      await conn.execute(
        "INSERT IGNORE INTO user_roles (user_id, role_id, assigned_by) VALUES (?, ?, ?)",
        [adminId, superRole.id, adminId]
      );
    }

    const demoCustomerEmail = "ayesha@meh.pk";
    const existingCust = await queryOne<{ id: number }>(
      "SELECT id FROM users WHERE email = ? LIMIT 1",
      [demoCustomerEmail],
      conn
    );
    if (!existingCust) {
      const custHash = await hashPassword("Customer!2026");
      const custRes = await executeSql(
        `INSERT INTO users (uuid, full_name, email, phone, password_hash, user_type, is_active, email_verified_at)
         VALUES (?, 'Ayesha Khan', ?, '+92 321 5550192', ?, 'customer', 1, NOW())`,
        [crypto.randomUUID(), demoCustomerEmail, custHash],
        conn
      );
      await executeSql(
        `INSERT INTO addresses (user_id, label, full_name, phone, city, province, postal_code, address_line1, is_default)
         VALUES (?, 'Home', 'Ayesha Khan', '+92 321 5550192', 'Karachi', 'Sindh', '75500', 'House 22, Street 7, Clifton Block 5', 1)`,
        [custRes.insertId],
        conn
      );
    }

    // 3. Categories
    const categoriesData = [
      {
        name: "Tees & Essentials",
        slug: "tees-essentials",
        description: "Heavyweight combed Pakistani cotton jersey silhouettes.",
        image_url: "/images/catalog/tee-black.svg",
        audience: "unisex",
        sort_order: 1,
      },
      {
        name: "Hoodies & Fleece",
        slug: "hoodies-fleece",
        description: "Brushed organic cotton fleece layers for cool evenings.",
        image_url: "/images/catalog/hoodie-sand.svg",
        audience: "unisex",
        sort_order: 2,
      },
      {
        name: "Shirts & Poplin",
        slug: "shirts-poplin",
        description: "Crisp breathable linen and cotton poplin button-downs.",
        image_url: "/images/catalog/shirt-ivory.svg",
        audience: "men",
        sort_order: 3,
      },
      {
        name: "Denim & Trousers",
        slug: "denim-trousers",
        description: "Relaxed tailored trousers and raw indigo denim.",
        image_url: "/images/catalog/trousers-charcoal.svg",
        audience: "men",
        sort_order: 4,
      },
      {
        name: "Women's Edit",
        slug: "womens-edit",
        description: "Fluid tailoring, knitwear, and architectural outerwear.",
        image_url: "/images/catalog/trench-beige.svg",
        audience: "women",
        sort_order: 5,
      },
      {
        name: "Kids Capsule",
        slug: "kids-capsule",
        description: "Soft everyday cotton staples crafted for movement.",
        image_url: "/images/catalog/kids-hoodie.svg",
        audience: "kids",
        sort_order: 6,
      },
      {
        name: "Outerwear",
        slug: "outerwear",
        description: "Minimalist coats, overshirts, and weather-ready trenches.",
        image_url: "/images/catalog/overcoat-black.svg",
        audience: "unisex",
        sort_order: 7,
      },
      {
        name: "Accessories",
        slug: "accessories",
        description: "Architectural canvas carryalls and refined accents.",
        image_url: "/images/catalog/tote-canvas.svg",
        audience: "unisex",
        sort_order: 8,
      },
    ];

    const categoryIds = new Map<string, number>();
    for (const c of categoriesData) {
      await conn.execute(
        `INSERT INTO categories (name, slug, description, image_url, audience, sort_order, is_visible)
         VALUES (?, ?, ?, ?, ?, ?, 1)
         ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), image_url = VALUES(image_url)`,
        [c.name, c.slug, c.description, c.image_url, c.audience, c.sort_order]
      );
      const [[row]] = await conn.query<any[]>(
        "SELECT id FROM categories WHERE slug = ? LIMIT 1",
        [c.slug]
      );
      categoryIds.set(c.slug, row.id);
    }

    // 4. Collections
    const collectionsData = [
      {
        name: "Monochrome Edit",
        slug: "monochrome-edit",
        subtitle: "Obsidian, chalk, and slate architectural basics",
        description: "A study in pure form and tonal restraint.",
        image_url: "/images/banners/collection-monochrome.svg",
        is_featured: 1,
        sort_order: 1,
      },
      {
        name: "Desert Linen",
        slug: "desert-linen",
        subtitle: "Breathable natural weaves for Pakistani summers",
        description: "Airy ivory, sand, and stone fabrics designed for heat.",
        image_url: "/images/banners/collection-linen.svg",
        is_featured: 1,
        sort_order: 2,
      },
      {
        name: "Winter Capsule",
        slug: "winter-capsule",
        subtitle: "420GSM fleece and structured wool-blend layers",
        description: "Warmth without bulk in neutral earth tones.",
        image_url: "/images/banners/collection-winter.svg",
        is_featured: 1,
        sort_order: 3,
      },
    ];
    const collectionIds = new Map<string, number>();
    for (const col of collectionsData) {
      await conn.execute(
        `INSERT INTO collections (name, slug, subtitle, description, image_url, is_featured, is_visible, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), subtitle = VALUES(subtitle), image_url = VALUES(image_url)`,
        [col.name, col.slug, col.subtitle, col.description, col.image_url, col.is_featured, col.sort_order]
      );
      const [[row]] = await conn.query<any[]>(
        "SELECT id FROM collections WHERE slug = ? LIMIT 1",
        [col.slug]
      );
      collectionIds.set(col.slug, row.id);
    }

    // 5. Sizes & Colors
    const sizesData = [
      ["XS", "Extra Small", 1],
      ["S", "Small", 2],
      ["M", "Medium", 3],
      ["L", "Large", 4],
      ["XL", "Extra Large", 5],
      ["30", "Waist 30", 6],
      ["32", "Waist 32", 7],
      ["34", "Waist 34", 8],
      ["4-6Y", "4-6 Years", 9],
      ["7-9Y", "7-9 Years", 10],
      ["ONE", "One Size", 11],
    ] as const;

    const sizeIds = new Map<string, number>();
    for (const [code, label, sortOrder] of sizesData) {
      await conn.execute(
        `INSERT INTO sizes (code, label, sort_order)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE label = VALUES(label), sort_order = VALUES(sort_order)`,
        [code, label, sortOrder]
      );
      const [[row]] = await conn.query<any[]>("SELECT id FROM sizes WHERE code = ? LIMIT 1", [code]);
      sizeIds.set(code, row.id);
    }

    const colorsData = [
      ["Black", "black", "#111111"],
      ["Ivory", "ivory", "#F5F2EB"],
      ["Sand Beige", "sand-beige", "#C8B9A6"],
      ["Charcoal", "charcoal", "#363636"],
      ["Olive", "olive", "#555D47"],
      ["Indigo Denim", "indigo-denim", "#2B3A4E"],
      ["Espresso", "espresso", "#4A3728"],
    ] as const;

    const colorIds = new Map<string, number>();
    for (const [name, slug, hex] of colorsData) {
      await conn.execute(
        `INSERT INTO colors (name, slug, hex_code)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name), hex_code = VALUES(hex_code)`,
        [name, slug, hex]
      );
      const [[row]] = await conn.query<any[]>("SELECT id FROM colors WHERE slug = ? LIMIT 1", [slug]);
      colorIds.set(slug, row.id);
    }

    // 6. Products, Images, Variants & Inventory
    const productsSeed = [
      {
        sku: "MEH-TEE-001",
        name: "Signature Heavyweight T-Shirt",
        slug: "signature-heavyweight-t-shirt",
        categorySlug: "tees-essentials",
        collectionSlug: "monochrome-edit",
        shortDescription: "280GSM combed Pakistani cotton tee with dropped shoulders.",
        description:
          "Cut for a clean boxy drape from 280GSM ring-spun cotton jersey. Pre-shrunk and enzyme washed for an ultra-smooth matte finish.",
        fabricCare: "100% Combed Cotton · Machine wash cold inside out · Dry flat",
        fitType: "Relaxed Boxy Fit",
        genderSegment: "unisex",
        originalPrice: 2450,
        salePrice: null,
        costPrice: 950,
        isFeatured: 1,
        isNewArrival: 1,
        isBestSeller: 1,
        isTrending: 1,
        salesCount: 142,
        images: ["/images/catalog/tee-black.svg", "/images/catalog/tee-ivory.svg"],
        variants: [
          { size: "S", color: "black", qty: 18 },
          { size: "M", color: "black", qty: 24 },
          { size: "L", color: "black", qty: 15 },
          { size: "S", color: "ivory", qty: 12 },
          { size: "M", color: "ivory", qty: 16 },
        ],
      },
      {
        sku: "MEH-HD-002",
        name: "Oversized Minimalist Hoodie",
        slug: "oversized-minimalist-hoodie",
        categorySlug: "hoodies-fleece",
        collectionSlug: "winter-capsule",
        shortDescription: "420GSM double-hood fleece pullover in signature neutral tones.",
        description:
          "Engineered with a structured double-lined hood, concealed side seam pockets, and heavyweight ribbed cuffs.",
        fabricCare: "85% Cotton, 15% Recycled Polyester · 420GSM Brushed Fleece",
        fitType: "Oversized Fit",
        genderSegment: "unisex",
        originalPrice: 5400,
        salePrice: 4650,
        costPrice: 2100,
        isFeatured: 1,
        isNewArrival: 1,
        isBestSeller: 1,
        isTrending: 1,
        salesCount: 98,
        images: ["/images/catalog/hoodie-sand.svg", "/images/catalog/hoodie-black.svg"],
        variants: [
          { size: "S", color: "black", qty: 14 },
          { size: "M", color: "black", qty: 20 },
          { size: "L", color: "black", qty: 8 },
          { size: "M", color: "sand-beige", qty: 15 },
          { size: "L", color: "sand-beige", qty: 10 },
        ],
      },
      {
        sku: "MEH-SH-003",
        name: "Desert Linen Camp Collar Shirt",
        slug: "desert-linen-camp-collar-shirt",
        categorySlug: "shirts-poplin",
        collectionSlug: "desert-linen",
        shortDescription: "Breathable European-flax blend relaxed collar shirt.",
        description:
          "Tailored for warm coastal evenings with mother-of-pearl buttons, straight hem, and side vents.",
        fabricCare: "55% Linen, 45% Organic Cotton · Gentle machine wash",
        fitType: "Relaxed Tailored",
        genderSegment: "men",
        originalPrice: 4200,
        salePrice: null,
        costPrice: 1650,
        isFeatured: 1,
        isNewArrival: 1,
        isBestSeller: 0,
        isTrending: 1,
        salesCount: 64,
        images: ["/images/catalog/shirt-ivory.svg"],
        variants: [
          { size: "S", color: "ivory", qty: 10 },
          { size: "M", color: "ivory", qty: 14 },
          { size: "L", color: "ivory", qty: 9 },
          { size: "M", color: "olive", qty: 7 },
        ],
      },
      {
        sku: "MEH-TR-004",
        name: "Tailored Pleated Wool-Blend Trousers",
        slug: "tailored-pleated-wool-blend-trousers",
        categorySlug: "denim-trousers",
        collectionSlug: "monochrome-edit",
        shortDescription: "Wide-tapered pleated trousers with concealed waist tab.",
        description:
          "Fluid drape with crisp front pleats, horn-style buttons, and a relaxed taper from knee to ankle.",
        fabricCare: "70% Viscose, 25% Wool, 5% Elastane · Dry clean recommended",
        fitType: "Relaxed Tapered",
        genderSegment: "men",
        originalPrice: 5800,
        salePrice: null,
        costPrice: 2300,
        isFeatured: 1,
        isNewArrival: 0,
        isBestSeller: 1,
        isTrending: 0,
        salesCount: 75,
        images: ["/images/catalog/trousers-charcoal.svg"],
        variants: [
          { size: "30", color: "charcoal", qty: 11 },
          { size: "32", color: "charcoal", qty: 16 },
          { size: "34", color: "charcoal", qty: 9 },
          { size: "32", color: "black", qty: 12 },
        ],
      },
      {
        sku: "MEH-DN-005",
        name: "Raw Indigo Straight Jeans",
        slug: "raw-indigo-straight-jeans",
        categorySlug: "denim-trousers",
        collectionSlug: "monochrome-edit",
        shortDescription: "13.5oz Pakistani selvedge-inspired straight leg denim.",
        description:
          "Woven in Faisalabad from 13.5oz rigid indigo cotton denim that molds naturally to the wearer over time.",
        fabricCare: "100% Cotton Denim · Wash cold separately",
        fitType: "Straight Leg",
        genderSegment: "men",
        originalPrice: 4950,
        salePrice: 4400,
        costPrice: 1850,
        isFeatured: 0,
        isNewArrival: 0,
        isBestSeller: 1,
        isTrending: 1,
        salesCount: 83,
        images: ["/images/catalog/denim-indigo.svg"],
        variants: [
          { size: "30", color: "indigo-denim", qty: 14 },
          { size: "32", color: "indigo-denim", qty: 18 },
          { size: "34", color: "indigo-denim", qty: 6 },
        ],
      },
      {
        sku: "MEH-WM-006",
        name: "Draped Gabardine Trench Coat",
        slug: "draped-gabardine-trench-coat",
        categorySlug: "womens-edit",
        collectionSlug: "winter-capsule",
        shortDescription: "Full-length water-repellent cotton gabardine trench in sand.",
        description:
          "Architectural storm lapels, belted waist, and clean Raglan sleeves crafted for effortless layering.",
        fabricCare: "100% Water-Repellent Cotton Gabardine · Dry clean",
        fitType: "Relaxed Longline",
        genderSegment: "women",
        originalPrice: 11800,
        salePrice: 9800,
        costPrice: 4800,
        isFeatured: 1,
        isNewArrival: 1,
        isBestSeller: 1,
        isTrending: 1,
        salesCount: 54,
        images: ["/images/catalog/trench-beige.svg"],
        variants: [
          { size: "XS", color: "sand-beige", qty: 6 },
          { size: "S", color: "sand-beige", qty: 10 },
          { size: "M", color: "sand-beige", qty: 8 },
          { size: "S", color: "black", qty: 5 },
        ],
      },
      {
        sku: "MEH-WM-007",
        name: "Ribbed Knit Column Midi Dress",
        slug: "ribbed-knit-column-midi-dress",
        categorySlug: "womens-edit",
        collectionSlug: "monochrome-edit",
        shortDescription: "Fine-gauge viscose knit dress with subtle mock neckline.",
        description:
          "Sculpting yet comfortable ribbed knit engineered to transition seamlessly from daytime to evening.",
        fabricCare: "72% Viscose, 28% Nylon · Hand wash cold, dry flat",
        fitType: "Column Fit",
        genderSegment: "women",
        originalPrice: 6400,
        salePrice: null,
        costPrice: 2500,
        isFeatured: 1,
        isNewArrival: 1,
        isBestSeller: 0,
        isTrending: 1,
        salesCount: 41,
        images: ["/images/catalog/dress-espresso.svg"],
        variants: [
          { size: "XS", color: "espresso", qty: 8 },
          { size: "S", color: "espresso", qty: 12 },
          { size: "M", color: "espresso", qty: 10 },
          { size: "S", color: "black", qty: 11 },
        ],
      },
      {
        sku: "MEH-WM-008",
        name: "Crisp Poplin Oversized Shirt",
        slug: "crisp-poplin-oversized-shirt",
        categorySlug: "womens-edit",
        collectionSlug: "desert-linen",
        shortDescription: "Longline organic cotton poplin shirt with deep cuffs.",
        description:
          "Architectural shirting with dropped shoulders, concealed placket, and curved shirttail hem.",
        fabricCare: "100% Organic Cotton Poplin · Machine wash cold",
        fitType: "Oversized",
        genderSegment: "women",
        originalPrice: 3900,
        salePrice: null,
        costPrice: 1450,
        isFeatured: 0,
        isNewArrival: 1,
        isBestSeller: 1,
        isTrending: 0,
        salesCount: 70,
        images: ["/images/catalog/shirt-poplin.svg"],
        variants: [
          { size: "XS", color: "ivory", qty: 9 },
          { size: "S", color: "ivory", qty: 15 },
          { size: "M", color: "ivory", qty: 14 },
          { size: "L", color: "black", qty: 6 },
        ],
      },
      {
        sku: "MEH-KD-009",
        name: "Kids Organic Fleece Pullover",
        slug: "kids-organic-fleece-pullover",
        categorySlug: "kids-capsule",
        collectionSlug: "winter-capsule",
        shortDescription: "Ultra-soft brushed organic cotton hoodie for kids.",
        description:
          "Designed without drawstrings for child safety, featuring generous stretch cuffs and breathable cotton warmth.",
        fabricCare: "100% Organic Cotton Fleece · Machine wash warm",
        fitType: "Comfort Fit",
        genderSegment: "kids",
        originalPrice: 2800,
        salePrice: 2350,
        costPrice: 1050,
        isFeatured: 0,
        isNewArrival: 1,
        isBestSeller: 0,
        isTrending: 1,
        salesCount: 38,
        images: ["/images/catalog/kids-hoodie.svg"],
        variants: [
          { size: "4-6Y", color: "sand-beige", qty: 15 },
          { size: "7-9Y", color: "sand-beige", qty: 12 },
          { size: "4-6Y", color: "olive", qty: 9 },
          { size: "7-9Y", color: "olive", qty: 4 },
        ],
      },
      {
        sku: "MEH-KD-010",
        name: "Kids Everyday Cotton Tee",
        slug: "kids-everyday-cotton-tee",
        categorySlug: "kids-capsule",
        collectionSlug: "desert-linen",
        shortDescription: "Breathable 220GSM jersey tee built for active play.",
        description:
          "Soft tagless neckline and reinforced shoulder seams in tonal earth shades.",
        fabricCare: "100% Combed Cotton · Machine wash cold",
        fitType: "Regular Fit",
        genderSegment: "kids",
        originalPrice: 1450,
        salePrice: null,
        costPrice: 520,
        isFeatured: 0,
        isNewArrival: 1,
        isBestSeller: 1,
        isTrending: 0,
        salesCount: 62,
        images: ["/images/catalog/kids-tee.svg"],
        variants: [
          { size: "4-6Y", color: "ivory", qty: 22 },
          { size: "7-9Y", color: "ivory", qty: 18 },
          { size: "4-6Y", color: "black", qty: 14 },
        ],
      },
      {
        sku: "MEH-OW-011",
        name: "Monochrome Wool-Blend Overcoat",
        slug: "monochrome-wool-blend-overcoat",
        categorySlug: "outerwear",
        collectionSlug: "winter-capsule",
        shortDescription: "Single-breasted minimalist overcoat in obsidian black.",
        description:
          "Structured shoulder line, satin-twill full lining, and deep welt pockets for refined winter dressing.",
        fabricCare: "60% Wool, 40% Polyester · Dry clean only",
        fitType: "Tailored Overfit",
        genderSegment: "unisex",
        originalPrice: 14500,
        salePrice: null,
        costPrice: 6200,
        isFeatured: 1,
        isNewArrival: 0,
        isBestSeller: 0,
        isTrending: 1,
        salesCount: 29,
        images: ["/images/catalog/overcoat-black.svg"],
        variants: [
          { size: "S", color: "black", qty: 5 },
          { size: "M", color: "black", qty: 7 },
          { size: "L", color: "black", qty: 3 },
        ],
      },
      {
        sku: "MEH-AC-012",
        name: "Minimalist Heavy Canvas Tote",
        slug: "minimalist-heavy-canvas-tote",
        categorySlug: "accessories",
        collectionSlug: "monochrome-edit",
        shortDescription: "16oz unbleached cotton canvas carryall with interior zip pocket.",
        description:
          "Reinforced box-stitched handles and a structured base designed to carry a 16-inch laptop effortlessly.",
        fabricCare: "100% 16oz Cotton Duck Canvas · Spot clean",
        fitType: "One Size",
        genderSegment: "unisex",
        originalPrice: 2200,
        salePrice: 1890,
        costPrice: 780,
        isFeatured: 0,
        isNewArrival: 1,
        isBestSeller: 1,
        isTrending: 0,
        salesCount: 110,
        images: ["/images/catalog/tote-canvas.svg"],
        variants: [
          { size: "ONE", color: "ivory", qty: 30 },
          { size: "ONE", color: "black", qty: 25 },
        ],
      },
    ];

    for (const p of productsSeed) {
      const catId = categoryIds.get(p.categorySlug) ?? null;
      await conn.execute(
        `INSERT INTO products (
          category_id, sku, name, slug, short_description, description, fabric_care, fit_type,
          gender_segment, original_price, sale_price, cost_price, status,
          is_featured, is_new_arrival, is_best_seller, is_trending, sales_count,
          specifications_json, seo_title, seo_description
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE name = VALUES(name), original_price = VALUES(original_price)`,
        [
          catId,
          p.sku,
          p.name,
          p.slug,
          p.shortDescription,
          p.description,
          p.fabricCare,
          p.fitType,
          p.genderSegment,
          p.originalPrice,
          p.salePrice,
          p.costPrice,
          p.isFeatured,
          p.isNewArrival,
          p.isBestSeller,
          p.isTrending,
          p.salesCount,
          JSON.stringify({ fit: p.fitType, fabric: p.fabricCare, origin: "Crafted in Pakistan" }),
          `${p.name} | meh.`,
          p.shortDescription,
        ]
      );

      const [[prodRow]] = await conn.query<any[]>(
        "SELECT id FROM products WHERE slug = ? LIMIT 1",
        [p.slug]
      );
      const productId = prodRow.id;

      const colId = collectionIds.get(p.collectionSlug);
      if (colId) {
        await conn.execute(
          "INSERT IGNORE INTO collection_products (collection_id, product_id, sort_order) VALUES (?, ?, 0)",
          [colId, productId]
        );
      }

      const [[imgCount]] = await conn.query<any[]>(
        "SELECT COUNT(*) AS cnt FROM product_images WHERE product_id = ?",
        [productId]
      );
      if (imgCount.cnt === 0) {
        for (let i = 0; i < p.images.length; i++) {
          await conn.execute(
            `INSERT INTO product_images (product_id, image_url, alt_text, is_primary, sort_order)
             VALUES (?, ?, ?, ?, ?)`,
            [productId, p.images[i], p.name, i === 0 ? 1 : 0, i]
          );
        }
      }

      for (const v of p.variants) {
        const sizeId = sizeIds.get(v.size)!;
        const colorId = colorIds.get(v.color)!;
        const variantSku = `${p.sku}-${v.color.toUpperCase().slice(0, 3)}-${v.size}`;
        await conn.execute(
          `INSERT INTO product_variants (product_id, size_id, color_id, variant_sku, is_active)
           VALUES (?, ?, ?, ?, 1)
           ON DUPLICATE KEY UPDATE is_active = 1`,
          [productId, sizeId, colorId, variantSku]
        );
        const [[varRow]] = await conn.query<any[]>(
          "SELECT id FROM product_variants WHERE product_id = ? AND size_id = ? AND color_id = ? LIMIT 1",
          [productId, sizeId, colorId]
        );
        const [[invRow]] = await conn.query<any[]>(
          "SELECT id FROM inventory WHERE variant_id = ? LIMIT 1",
          [varRow.id]
        );
        if (!invRow) {
          await conn.execute(
            `INSERT INTO inventory (variant_id, quantity_available, quantity_reserved, low_stock_threshold)
             VALUES (?, ?, 0, 10)`,
            [varRow.id, v.qty]
          );
          await conn.execute(
            `INSERT INTO inventory_logs (variant_id, change_type, quantity_delta, quantity_before, quantity_after, reference_type, reason, actor_user_id)
             VALUES (?, 'add', ?, 0, ?, 'seed', 'Initial catalog stock', ?)`,
            [varRow.id, v.qty, v.qty, adminId]
          );
        }
      }
    }

    // 7. Shipping Zones & Rates (Pakistan)
    const [[zoneCount]] = await conn.query<any[]>("SELECT COUNT(*) AS cnt FROM shipping_zones");
    if (zoneCount.cnt === 0) {
      const zones = [
        {
          name: "Metro Tier (Karachi, Lahore, Islamabad, Rawalpindi)",
          cities: ["Karachi", "Lahore", "Islamabad", "Rawalpindi"],
          base: 200,
          free: 5000,
          eta: "2-3 business days",
        },
        {
          name: "Major Regional Cities (Faisalabad, Multan, Peshawar, Sialkot, Hyderabad)",
          cities: [
            "Faisalabad",
            "Multan",
            "Peshawar",
            "Sialkot",
            "Gujranwala",
            "Hyderabad",
            "Sukkur",
            "Bahawalpur",
            "Abbottabad",
          ],
          base: 250,
          free: 5000,
          eta: "3-4 business days",
        },
        {
          name: "Nationwide Standard (Rest of Pakistan)",
          cities: ["Quetta", "Mardan", "Swat", "Gilgit", "Skardu", "Mirpur", "Other"],
          base: 350,
          free: 6500,
          eta: "4-6 business days",
        },
      ];
      for (const z of zones) {
        const res = await executeSql(
          `INSERT INTO shipping_zones (name, cities_json, base_charge, free_shipping_threshold, estimated_days, cod_available, is_active)
           VALUES (?, ?, ?, ?, ?, 1, 1)`,
          [z.name, JSON.stringify(z.cities), z.base, z.free, z.eta],
          conn
        );
        for (const city of z.cities) {
          await conn.execute(
            `INSERT INTO shipping_rates (zone_id, city_name, charge, estimated_days, cod_available, is_active)
             VALUES (?, ?, ?, ?, 1, 1)`,
            [res.insertId, city, z.base, z.eta]
          );
        }
      }
    }

    // 8. Discounts & Coupons
    const [[discCount]] = await conn.query<any[]>("SELECT COUNT(*) AS cnt FROM discounts");
    if (discCount.cnt === 0) {
      const campRes = await executeSql(
        `INSERT INTO promotion_campaigns (name, slug, description, campaign_type, is_active)
         VALUES ('Launch Capsule', 'launch-capsule', 'Introductory offers for meh. online flagship', 'seasonal', 1)`,
        [],
        conn
      );
      const d1 = await executeSql(
        `INSERT INTO discounts (campaign_id, name, description, discount_type, scope, value, min_purchase_amount, priority, requires_coupon, per_customer_limit, is_active)
         VALUES (?, 'First Order 10% Off', '10% off your first order above Rs. 2,000', 'percentage', 'first_order', 10, 2000, 10, 1, 1, 1)`,
        [campRes.insertId],
        conn
      );
      await conn.execute(
        `INSERT INTO coupons (discount_id, code, per_customer_limit, is_active)
         VALUES (?, 'WELCOME10', 1, 1)`,
        [d1.insertId]
      );

      const d2 = await executeSql(
        `INSERT INTO discounts (campaign_id, name, description, discount_type, scope, value, min_purchase_amount, priority, requires_coupon, is_active)
         VALUES (?, 'Rs. 500 Off Carts Rs. 4,500+', 'Flat Rs. 500 discount on qualifying orders', 'fixed', 'min_cart', 500, 4500, 20, 1, 1)`,
        [campRes.insertId],
        conn
      );
      await conn.execute(
        `INSERT INTO coupons (discount_id, code, per_customer_limit, is_active)
         VALUES (?, 'MEH500', 3, 1)`,
        [d2.insertId]
      );
    }

    // 9. Website Settings, Theme Settings, SEO, Nav, Banners, Homepage Sections, Templates
    await conn.execute(
      `INSERT INTO website_settings (setting_key, draft_value_json, published_value_json, updated_by, published_by, published_at)
       VALUES ('site_config', ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE setting_key = setting_key`,
      [
        JSON.stringify(DEFAULT_WEBSITE_SETTINGS),
        JSON.stringify(DEFAULT_WEBSITE_SETTINGS),
        adminId,
        adminId,
      ]
    );

    const themes = [
      {
        name: "Editorial Light",
        isActive: 1,
        isDraft: 0,
        mode: "light",
        primary: "#111111",
        secondary: "#C8B9A6",
        bg: "#FAF9F6",
        surface: "#FFFFFF",
        text: "#141414",
        accent: "#8C7A6B",
      },
      {
        name: "Obsidian Dark",
        isActive: 0,
        isDraft: 0,
        mode: "dark",
        primary: "#FAF9F6",
        secondary: "#A99985",
        bg: "#0E0E0E",
        surface: "#181818",
        text: "#F5F2EB",
        accent: "#C8B9A6",
      },
      {
        name: "Warm Sandstone",
        isActive: 0,
        isDraft: 0,
        mode: "editorial",
        primary: "#241E1A",
        secondary: "#D9CFC1",
        bg: "#F3EFEA",
        surface: "#FDFBF8",
        text: "#1E1915",
        accent: "#7B614C",
      },
    ];
    for (const t of themes) {
      await conn.execute(
        `INSERT INTO theme_settings (name, is_active, is_draft, theme_mode, primary_color, secondary_color, background_color, surface_color, text_color, accent_color)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE name = VALUES(name)`,
        [t.name, t.isActive, t.isDraft, t.mode, t.primary, t.secondary, t.bg, t.surface, t.text, t.accent]
      );
    }

    await conn.execute(
      `INSERT INTO seo_settings (page_key, meta_title, meta_description, meta_keywords, og_image_url)
       VALUES ('home', 'meh. — Minimalist Fashion & Apparel Pakistan', 'Shop heavyweight tees, breathable linen shirts, fleece hoodies, and tailored womenswear crafted in Pakistan.', 'Pakistan fashion, minimalist clothing, meh brand, streetwear Lahore Karachi', '/images/banners/hero-main.svg')
       ON DUPLICATE KEY UPDATE page_key = page_key`
    );

    const [[navCount]] = await conn.query<any[]>("SELECT COUNT(*) AS cnt FROM navigation_items");
    if (navCount.cnt === 0) {
      const navItems = [
        ["header", "Shop All", "/shop", 1],
        ["header", "New Arrivals", "/new-arrivals", 2],
        ["header", "Men", "/men", 3],
        ["header", "Women", "/women", 4],
        ["header", "Kids", "/kids", 5],
        ["header", "Collections", "/collections", 6],
        ["footer_shop", "Shop All", "/shop", 1],
        ["footer_shop", "New Arrivals", "/new-arrivals", 2],
        ["footer_shop", "Best Sellers", "/best-sellers", 3],
        ["footer_shop", "Collections", "/collections", 4],
        ["footer_company", "About Us", "/about", 1],
        ["footer_company", "Contact Us", "/contact", 2],
        ["footer_company", "Track Order", "/track-order", 3],
        ["footer_company", "FAQ", "/faq", 4],
        ["footer_legal", "Shipping Policy", "/shipping-policy", 1],
        ["footer_legal", "Return & Exchange", "/return-policy", 2],
        ["footer_legal", "Privacy Policy", "/privacy-policy", 3],
        ["footer_legal", "Terms & Conditions", "/terms", 4],
      ] as const;
      for (const [loc, label, href, order] of navItems) {
        await conn.execute(
          `INSERT INTO navigation_items (location, label, href, sort_order, is_visible, is_draft)
           VALUES (?, ?, ?, ?, 1, 0)`,
          [loc, label, href, order]
        );
      }
    }

    const [[bannerCount]] = await conn.query<any[]>("SELECT COUNT(*) AS cnt FROM banners");
    if (bannerCount.cnt === 0) {
      await conn.execute(
        `INSERT INTO banners (placement, title, subtitle, badge_text, image_url, cta_label, cta_href, sort_order, is_active)
         VALUES
         ('hero', 'Quiet Form. Modern Craft.', 'Discover the Season Capsule — heavyweight cotton, breathable linen, and tailored neutral layers.', 'CAPSULE 01 · PAKISTAN', '/images/banners/hero-main.svg', 'Explore Collection', '/shop', 1, 1),
         ('promo', 'The Monochrome Uniform', 'Essential black, ivory, and sand silhouettes designed to pair effortlessly.', 'LIMITED RUN', '/images/banners/promo-monochrome.svg', 'Shop Monochrome', '/collections/monochrome-edit', 1, 1)`
      );
    }

    const [[secCount]] = await conn.query<any[]>("SELECT COUNT(*) AS cnt FROM homepage_sections");
    if (secCount.cnt === 0) {
      const sections = [
        {
          key: "hero_main",
          type: "hero_banner",
          heading: "Quiet Form. Modern Craft.",
          subheading:
            "Minimalist Pakistani apparel engineered in heavyweight cotton, desert linen, and brushed fleece.",
          btnLabel: "Shop the Capsule",
          btnHref: "/shop",
          sortOrder: 1,
          config: { showBadge: true, overlayOpacity: 0.25 },
        },
        {
          key: "shop_by_category",
          type: "categories",
          heading: "Shop by Category",
          subheading: "Curated wardrobe foundations across menswear, womenswear, and kids.",
          btnLabel: "View All Categories",
          btnHref: "/shop",
          sortOrder: 2,
          config: { limit: 6 },
        },
        {
          key: "featured_collections",
          type: "featured_collections",
          heading: "Editorial Collections",
          subheading: "Small-batch stories shaped by climate, texture, and restraint.",
          btnLabel: "All Collections",
          btnHref: "/collections",
          sortOrder: 3,
          config: { limit: 3 },
        },
        {
          key: "new_arrivals_grid",
          type: "new_arrivals",
          heading: "New Arrivals",
          subheading: "Fresh silhouettes added this week.",
          btnLabel: "Shop New Arrivals",
          btnHref: "/new-arrivals",
          sortOrder: 4,
          config: { limit: 4 },
        },
        {
          key: "promo_editorial",
          type: "promo_banner",
          heading: "The Monochrome Uniform",
          subheading: "Every neutral piece engineered to layer seamlessly across seasons.",
          btnLabel: "Explore Monochrome",
          btnHref: "/collections/monochrome-edit",
          sortOrder: 5,
          config: { bannerPlacement: "promo" },
        },
        {
          key: "best_sellers_grid",
          type: "best_sellers",
          heading: "Best Sellers",
          subheading: "Client favorites across Karachi, Lahore, and Islamabad.",
          btnLabel: "View Best Sellers",
          btnHref: "/best-sellers",
          sortOrder: 6,
          config: { limit: 4 },
        },
        {
          key: "trending_grid",
          type: "trending_products",
          heading: "Trending Now",
          subheading: "Most requested pieces this month.",
          btnLabel: "Explore Trending",
          btnHref: "/shop?sort=popularity",
          sortOrder: 7,
          config: { limit: 4 },
        },
        {
          key: "client_testimonials",
          type: "testimonials",
          heading: "Client Notes",
          subheading: "Verified voices from across Pakistan.",
          btnLabel: null,
          btnHref: null,
          sortOrder: 8,
          config: {
            items: [
              {
                quote:
                  "The 280GSM tee holds its collar and structure even after twenty washes. Easily the best minimalist cut in Pakistan.",
                author: "Zainab Tariq · Lahore",
              },
              {
                quote:
                  "Ordered the Sand Oversized Hoodie and Charcoal Trousers — packaging, fabric weight, and delivery speed were spotless.",
                author: "Hamza Siddiqui · Karachi",
              },
              {
                quote:
                  "Finally a local fashion label that understands restraint, drape, and breathable summer linen.",
                author: "Sara Malik · Islamabad",
              },
            ],
          },
        },
        {
          key: "newsletter_signup",
          type: "newsletter",
          heading: "Join the meh. Journal",
          subheading: "Receive private drop previews and seasonal notes. Unsubscribe anytime.",
          btnLabel: "Subscribe",
          btnHref: null,
          sortOrder: 9,
          config: {},
        },
      ];

      for (const s of sections) {
        await conn.execute(
          `INSERT INTO homepage_sections (
            section_key, section_type, heading, subheading, button_label, button_href,
            config_json, draft_config_json, sort_order, is_visible, draft_is_visible, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, NOW())`,
          [
            s.key,
            s.type,
            s.heading,
            s.subheading,
            s.btnLabel,
            s.btnHref,
            JSON.stringify(s.config),
            JSON.stringify(s.config),
            s.sortOrder,
          ]
        );
      }
    }

    const templates = [
      [
        "order_confirmation",
        "Order Confirmation Email",
        "Order Confirmed — {{order_number}} | {{brand_name}}",
        "Thank you {{customer_name}}, your order {{order_number}} for {{grand_total}} has been received.",
      ],
      [
        "shipping_notification",
        "Shipping Notification Email",
        "Your Order {{order_number}} Has Shipped | {{brand_name}}",
        "Good news {{customer_name}}! Your parcel is on the way via {{courier_name}} (Tracking: {{tracking_number}}).",
      ],
      [
        "discount_notification",
        "Promotional Discount Email",
        "Exclusive Offer from {{brand_name}}",
        "Enjoy {{discount_label}} with code {{coupon_code}} on {{brand_name}}.",
      ],
    ] as const;

    for (const [key, name, subject, body] of templates) {
      await conn.execute(
        `INSERT INTO notification_templates (template_key, name, channel, subject, body_template, is_active)
         VALUES (?, ?, 'email', ?, ?, 1)
         ON DUPLICATE KEY UPDATE name = VALUES(name)`,
        [key, name, subject, body]
      );
    }
  });

  logger.info("Database seed completed successfully");
}
