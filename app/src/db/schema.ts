import { pgTable, pgSchema, pgPolicy, check, boolean, numeric, timestamp, foreignKey, unique, uuid, text, integer, uniqueIndex, index, jsonb, bigint } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const jaimini = pgSchema("jaimini");


export const settingsInJaimini = jaimini.table("settings", {
	id: boolean().default(true).primaryKey().notNull(),
	memberDiscountPct: numeric("member_discount_pct", { precision: 5, scale:  2 }).default('5').notNull(),
	memberDiscountOnRx: boolean("member_discount_on_rx").default(false).notNull(),
	luckyDrawEnabled: boolean("lucky_draw_enabled").default(false).notNull(),
	luckyDrawPrizes: jsonb("lucky_draw_prizes").$type<import("@/features/lucky-draw/prizes").PrizeSettings>().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("settings_id_check", sql`CHECK (id)`),
	check("settings_member_discount_pct_check", sql`(member_discount_pct >= (0)::numeric) AND (member_discount_pct <= (100)::numeric)`),
]);

export const subcategoriesInJaimini = jaimini.table("subcategories", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	categoryId: uuid("category_id").notNull(),
	name: text().notNull(),
	sort: integer().default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	foreignKey({
			columns: [table.categoryId],
			foreignColumns: [categoriesInJaimini.id],
			name: "subcategories_category_id_fkey"
		}).onDelete("cascade"),
	unique("subcategories_category_id_name_key").on(table.categoryId, table.name),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("subcategories_name_check", sql`(length(name) >= 1) AND (length(name) <= 80)`),
]);

export const categoriesInJaimini = jaimini.table("categories", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	slug: text().notNull(),
	name: text().notNull(),
	nameNe: text("name_ne"),
	description: text(),
	imagePath: text("image_path"),
	sort: integer().default(0).notNull(),
	isActive: boolean("is_active").default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	memberDiscountPct: numeric("member_discount_pct", { precision: 5, scale:  2 }),
}, (table) => [
	uniqueIndex("categories_name_key").using("btree", sql`lower(name)`),
	unique("categories_slug_key").on(table.slug),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("categories_description_check", sql`length(description) <= 300`),
	check("categories_image_path_check", sql`length(image_path) <= 200`),
	check("categories_member_discount_pct_check", sql`(member_discount_pct >= (0)::numeric) AND (member_discount_pct <= (100)::numeric)`),
	check("categories_name_check", sql`(length(name) >= 1) AND (length(name) <= 80)`),
	check("categories_name_ne_check", sql`length(name_ne) <= 80`),
	check("categories_slug_check", sql`(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (length(slug) <= 60)`),
]);

export const productsInJaimini = jaimini.table("products", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	sku: text().notNull(),
	slug: text().notNull(),
	name: text().notNull(),
	brand: text(),
	categoryId: uuid("category_id").notNull(),
	subcategoryId: uuid("subcategory_id"),
	pack: text(),
	price: numeric({ precision: 10, scale:  2 }),
	mrp: numeric({ precision: 10, scale:  2 }),
	published: boolean().default(false).notNull(),
	featured: boolean().default(false).notNull(),
	bestseller: boolean().default(false).notNull(),
	newArrival: boolean("new_arrival").default(false).notNull(),
	/** Stays on the website, but customers can't order it. Set by hand: stock is not counted here. */
	outOfStock: boolean("out_of_stock").default(false).notNull(),
	specialOffer: boolean("special_offer").default(false).notNull(),
	rxRequired: boolean("rx_required").default(false).notNull(),
	discountEligible: boolean("discount_eligible").default(true).notNull(),
	shortDesc: text("short_desc"),
	usage: text(),
	storage: text(),
	complianceNote: text("compliance_note"),
	archivedAt: timestamp("archived_at", { withTimezone: true, mode: 'date' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	memberDiscountPct: numeric("member_discount_pct", { precision: 5, scale:  2 }),
	/** Sizes the customer picks from; price null = the product's selling price; mrp (optional) shown crossed out. [] = no sizes. */
	sizes: jsonb().$type<{ label: string; price: number | null; mrp?: number | null }[]>().default([]).notNull(),
}, (table) => [
	check("products_sizes_check", sql`jsonb_typeof(sizes) = 'array' and jsonb_array_length(sizes) <= 20`),
	index("products_category_idx").using("btree", table.categoryId.asc().nullsLast().op("uuid_ops")),
	index("products_listing_idx").using("btree", table.published.asc().nullsLast().op("bool_ops"), table.archivedAt.asc().nullsLast().op("bool_ops")),
	index("products_name_idx").using("btree", sql`lower(name)`),
	index("products_price_idx").using("btree", table.price.asc().nullsLast().op("numeric_ops")),
	index("products_search_trgm").using("gin", sql`(((((name || ' '::text) || sku) || ' '::text) || COALESCE(brand`),
	index("products_subcategory_idx").using("btree", table.subcategoryId.asc().nullsLast().op("uuid_ops")),
	index("products_updated_idx").using("btree", table.updatedAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.categoryId],
			foreignColumns: [categoriesInJaimini.id],
			name: "products_category_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.subcategoryId],
			foreignColumns: [subcategoriesInJaimini.id],
			name: "products_subcategory_id_fkey"
		}).onDelete("set null"),
	unique("products_sku_key").on(table.sku),
	unique("products_slug_key").on(table.slug),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("products_brand_check", sql`length(brand) <= 80`),
	check("products_check", sql`(mrp IS NULL) OR (price IS NULL) OR (mrp >= price)`),
	check("products_check1", sql`NOT (published AND (archived_at IS NOT NULL))`),
	check("products_compliance_note_check", sql`length(compliance_note) <= 500`),
	check("products_member_discount_pct_check", sql`(member_discount_pct >= (0)::numeric) AND (member_discount_pct <= (100)::numeric)`),
	check("products_mrp_check", sql`(mrp >= (0)::numeric) AND (mrp < (10000000)::numeric)`),
	check("products_name_check", sql`(length(name) >= 1) AND (length(name) <= 160)`),
	check("products_pack_check", sql`length(pack) <= 80`),
	check("products_price_check", sql`(price >= (0)::numeric) AND (price < (10000000)::numeric)`),
	check("products_short_desc_check", sql`length(short_desc) <= 20000`),
	check("products_sku_check", sql`sku ~ '^[A-Za-z0-9._-]{1,40}$'::text`),
	check("products_slug_check", sql`(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (length(slug) <= 120)`),
	check("products_storage_check", sql`length(storage) <= 500`),
	check("products_usage_check", sql`length(usage) <= 20000`),
]);

export const productImagesInJaimini = jaimini.table("product_images", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	productId: uuid("product_id").notNull(),
	path: text().notNull(),
	width: integer().notNull(),
	height: integer().notNull(),
	sort: integer().default(0).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("product_images_product_idx").using("btree", table.productId.asc().nullsLast().op("int4_ops"), table.sort.asc().nullsLast().op("int4_ops")),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [productsInJaimini.id],
			name: "product_images_product_id_fkey"
		}).onDelete("cascade"),
	unique("product_images_path_key").on(table.path),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("product_images_height_check", sql`height > 0`),
	check("product_images_path_check", sql`path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'::text`),
	check("product_images_width_check", sql`width > 0`),
]);

export const blogPostsInJaimini = jaimini.table("blog_posts", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	slug: text().notNull(),
	title: text().notNull(),
	excerpt: text(),
	body: jsonb().default({"type":"doc","content":[]}).notNull(),
	coverPath: text("cover_path"),
	coverAlt: text("cover_alt"),
	labels: text().array().default([""]).notNull(),
	status: text().default('draft').notNull(),
	publishAt: timestamp("publish_at", { withTimezone: true, mode: 'date' }),
	firstPublishedAt: timestamp("first_published_at", { withTimezone: true, mode: 'date' }),
	authorId: uuid("author_id"),
	approvedBy: uuid("approved_by"),
	reviewerName: text("reviewer_name"),
	productId: uuid("product_id"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("blog_posts_live").using("btree", table.status.asc().nullsLast().op("text_ops"), table.publishAt.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.approvedBy],
			foreignColumns: [usersInJaimini.id],
			name: "blog_posts_approved_by_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.authorId],
			foreignColumns: [usersInJaimini.id],
			name: "blog_posts_author_id_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [productsInJaimini.id],
			name: "blog_posts_product_id_fkey"
		}).onDelete("set null"),
	unique("blog_posts_slug_key").on(table.slug),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("blog_posts_check", sql`(status <> 'published'::text) OR (publish_at IS NOT NULL)`),
	check("blog_posts_cover_alt_check", sql`length(cover_alt) <= 200`),
	check("blog_posts_cover_path_check", sql`length(cover_path) <= 200`),
	check("blog_posts_excerpt_check", sql`length(excerpt) <= 160`),
	check("blog_posts_labels_check", sql`cardinality(labels) <= 10`),
	check("blog_posts_reviewer_name_check", sql`length(reviewer_name) <= 120`),
	check("blog_posts_slug_check", sql`(slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text) AND (length(slug) <= 80)`),
	check("blog_posts_status_check", sql`status = ANY (ARRAY['draft'::text, 'review'::text, 'published'::text, 'trash'::text])`),
	check("blog_posts_title_check", sql`(length(title) >= 1) AND (length(title) <= 160)`),
]);

export const sessionsInJaimini = jaimini.table("sessions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	token: text().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }).notNull(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("sessions_user_id_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersInJaimini.id],
			name: "sessions_user_id_fkey"
		}).onDelete("cascade"),
	unique("sessions_token_key").on(table.token),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
]);

export const accountsInJaimini = jaimini.table("accounts", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	password: text(),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true, mode: 'date' }),
	refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true, mode: 'date' }),
	scope: text(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("accounts_user_id_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersInJaimini.id],
			name: "accounts_user_id_fkey"
		}).onDelete("cascade"),
	unique("accounts_provider_id_account_id_key").on(table.accountId, table.providerId),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
]);

export const usersInJaimini = jaimini.table("users", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	email: text().notNull(),
	emailVerified: boolean("email_verified").default(false).notNull(),
	image: text(),
	role: text().default('customer').notNull(),
	banned: boolean().default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	unique("users_email_key").on(table.email),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("users_email_check", sql`(email = lower(email)) AND (length(email) <= 254)`),
	check("users_name_check", sql`(length(name) >= 1) AND (length(name) <= 120)`),
	check("users_role_check", sql`role = ANY (ARRAY['customer'::text, 'staff'::text, 'pharmacist'::text, 'owner'::text])`),
]);

export const verificationsInJaimini = jaimini.table("verifications", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	identifier: text().notNull(),
	value: text().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("verifications_identifier_idx").using("btree", table.identifier.asc().nullsLast().op("text_ops")),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
]);

export const rateLimitsInJaimini = jaimini.table("rate_limits", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	key: text().notNull(),
	count: integer().notNull(),
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	lastRequest: bigint("last_request", { mode: "number" }).notNull(),
}, (table) => [
	unique("rate_limits_key_key").on(table.key),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
]);

export const staffInvitesInJaimini = jaimini.table("staff_invites", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	tokenHash: text("token_hash").notNull(),
	createdBy: uuid("created_by"),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }).notNull(),
	usedAt: timestamp("used_at", { withTimezone: true, mode: 'date' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("staff_invites_user_id_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [usersInJaimini.id],
			name: "staff_invites_created_by_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersInJaimini.id],
			name: "staff_invites_user_id_fkey"
		}).onDelete("cascade"),
	unique("staff_invites_token_hash_key").on(table.tokenHash),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
]);

export const auditLogInJaimini = jaimini.table("audit_log", {
	// You can use { mode: "bigint" } if numbers are exceeding js number limitations
	id: bigint({ mode: "number" }).primaryKey().generatedAlwaysAsIdentity({ name: "jaimini.audit_log_id_seq", startWith: 1, increment: 1, minValue: 1, maxValue: 9223372036854775807, cache: 1 }),
	at: timestamp({ withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	actorId: text("actor_id"),
	actorRole: text("actor_role"),
	action: text().notNull(),
	tableName: text("table_name"),
	rowId: text("row_id"),
	before: jsonb(),
	after: jsonb(),
	ip: text(),
}, (table) => [
	index("audit_log_at_idx").using("btree", table.at.desc().nullsFirst().op("timestamptz_ops")),
	index("audit_log_row_idx").using("btree", table.tableName.asc().nullsLast().op("text_ops"), table.rowId.asc().nullsLast().op("text_ops")),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "select", to: ["jaimini_app"], using: sql`true` }),
]);

export const schemaMigrationsInJaimini = jaimini.table("schema_migrations", {
	name: text().primaryKey().notNull(),
	appliedAt: timestamp("applied_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
});

export const bannerSlidesInJaimini = jaimini.table("banner_slides", {
	slot: text().primaryKey().notNull(),
	widePath: text("wide_path"),
	wideWidth: integer("wide_width"),
	wideHeight: integer("wide_height"),
	phonePath: text("phone_path"),
	phoneWidth: integer("phone_width"),
	phoneHeight: integer("phone_height"),
	alt: text().default('').notNull(),
	link: text().default('').notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true`  }),
	check("banner_slides_slot_check", sql`slot = ANY (ARRAY['offer'::text, 'rx'::text, 'surgical'::text, 'members'::text])`),
]);

export const membersInJaimini = jaimini.table("members", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	email: text().notNull(),
	phone: text().notNull(),
	phoneNormalized: text("phone_normalized").notNull(),
	address: text(),
	passwordHash: text("password_hash").notNull(),
	active: boolean().default(true).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: 'date' }),
	lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: 'date' }),
}, (table) => [
	index("members_active_idx").using("btree", table.active.asc().nullsLast().op("bool_ops")),
	index("members_created_idx").using("btree", table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("members_last_seen_idx").using("btree", table.lastSeenAt.desc().nullsLast().op("timestamptz_ops")),
	index("members_name_idx").using("btree", sql`lower(name)`),
	index("members_search_trgm").using("gin", sql`(((((((name || ' '::text) || email) || ' '::text) || phone) || ' '::text) || phone_normalized) || ' '::text) || COALESCE(address, ''::text))`),
	unique("members_email_key").on(table.email),
	unique("members_phone_normalized_key").on(table.phoneNormalized),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
	check("members_address_check", sql`length(address) <= 300`),
	check("members_email_check", sql`(email = lower(email)) AND (length(email) <= 254)`),
	check("members_name_check", sql`(length(name) >= 1) AND (length(name) <= 120)`),
	check("members_phone_check", sql`(length(phone) >= 7) AND (length(phone) <= 20)`),
	check("members_phone_normalized_check", sql`phone_normalized ~ '^[0-9]{7,15}$'::text`),
]);

export const memberSessionsInJaimini = jaimini.table("member_sessions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	memberId: uuid("member_id").notNull(),
	tokenHash: text("token_hash").notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }).notNull(),
	lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("member_sessions_expires_idx").using("btree", table.expiresAt.asc().nullsLast().op("timestamptz_ops")),
	index("member_sessions_member_idx").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [membersInJaimini.id],
			name: "member_sessions_member_id_fkey"
		}).onDelete("cascade"),
	unique("member_sessions_token_hash_key").on(table.tokenHash),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
]);

export const memberPasswordResetsInJaimini = jaimini.table("member_password_resets", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	memberId: uuid("member_id").notNull(),
	tokenHash: text("token_hash").notNull(),
	createdBy: uuid("created_by"),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }).notNull(),
	usedAt: timestamp("used_at", { withTimezone: true, mode: 'date' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("member_password_resets_member_idx").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.createdBy],
			foreignColumns: [usersInJaimini.id],
			name: "member_password_resets_created_by_fkey"
		}).onDelete("set null"),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [membersInJaimini.id],
			name: "member_password_resets_member_id_fkey"
		}).onDelete("cascade"),
	unique("member_password_resets_token_hash_key").on(table.tokenHash),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
]);

export const memberOrdersInJaimini = jaimini.table("member_orders", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	orderRef: text("order_ref").notNull(),
	memberId: uuid("member_id").notNull(),
	status: text().default('pending').notNull(),
	customerName: text("customer_name").notNull(),
	customerEmail: text("customer_email").notNull(),
	customerPhone: text("customer_phone").notNull(),
	fulfillment: text().default('whatsapp').notNull(),
	deliveryAddress: text("delivery_address"),
	notes: text(),
	subtotal: numeric({ precision: 10, scale: 2 }).default('0').notNull(),
	discountAmount: numeric("discount_amount", { precision: 10, scale: 2 }).default('0').notNull(),
	total: numeric({ precision: 10, scale: 2 }).default('0').notNull(),
	hasUnpricedItems: boolean("has_unpriced_items").default(false).notNull(),
	hasRxItems: boolean("has_rx_items").default(false).notNull(),
	reviewedBy: uuid("reviewed_by"),
	reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: 'date' }),
	staffNote: text("staff_note"),
	rewardPrize: text("reward_prize"),
	rewardAmount: numeric("reward_amount", { precision: 10, scale: 2 }).default('0').notNull(),
	rewardDiscount: numeric("reward_discount", { precision: 10, scale: 2 }).default('0').notNull(),
	couponCode: text("coupon_code"),
	couponKind: text("coupon_kind").$type<"percent" | "amount">(),
	couponValue: integer("coupon_value"),
	couponMaxDiscount: integer("coupon_max_discount"),
	couponDiscount: numeric("coupon_discount", { precision: 10, scale: 2 }).default('0').notNull(),
	couponRest: boolean("coupon_rest").default(false).notNull(),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("member_orders_member_created_idx").using("btree", table.memberId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("member_orders_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [membersInJaimini.id],
			name: "member_orders_member_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.reviewedBy],
			foreignColumns: [usersInJaimini.id],
			name: "member_orders_reviewed_by_fkey"
		}).onDelete("set null"),
	unique("member_orders_order_ref_key").on(table.orderRef),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
	check("member_orders_customer_email_check", sql`length(customer_email) <= 254`),
	check("member_orders_customer_name_check", sql`(length(customer_name) >= 1) AND (length(customer_name) <= 120)`),
	check("member_orders_customer_phone_check", sql`(length(customer_phone) >= 7) AND (length(customer_phone) <= 20)`),
	check("member_orders_delivery_address_check", sql`length(delivery_address) <= 300`),
	check("member_orders_discount_amount_check", sql`discount_amount >= (0)::numeric`),
	check("member_orders_fulfillment_check", sql`fulfillment = ANY (ARRAY['whatsapp'::text, 'delivery'::text, 'pickup'::text])`),
	check("member_orders_notes_check", sql`length(notes) <= 500`),
	check("member_orders_order_ref_check", sql`order_ref ~ '^JP-[0-9]{8}-[A-Z0-9]{4,8}$'::text`),
	check("member_orders_staff_note_check", sql`length(staff_note) <= 300`),
	check("member_orders_status_check", sql`status = ANY (ARRAY['pending'::text, 'approved'::text, 'completed'::text, 'cancelled'::text])`),
	check("member_orders_subtotal_check", sql`subtotal >= (0)::numeric`),
	check("member_orders_total_check", sql`total >= (0)::numeric`),
]);

export const memberOrderItemsInJaimini = jaimini.table("member_order_items", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	orderId: uuid("order_id").notNull(),
	productId: uuid("product_id"),
	sku: text().notNull(),
	name: text().notNull(),
	pack: text().default('').notNull(),
	qty: integer().notNull(),
	unitPrice: numeric("unit_price", { precision: 10, scale: 2 }),
	discountPct: numeric("discount_pct", { precision: 5, scale: 2 }).default('0').notNull(),
	lineDiscount: numeric("line_discount", { precision: 10, scale: 2 }).default('0').notNull(),
	lineTotal: numeric("line_total", { precision: 10, scale: 2 }),
	rxRequired: boolean("rx_required").default(false).notNull(),
	size: text().default('').notNull(),
}, (table) => [
	check("member_order_items_size_check", sql`length(size) <= 40`),
	index("member_order_items_order_idx").using("btree", table.orderId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.orderId],
			foreignColumns: [memberOrdersInJaimini.id],
			name: "member_order_items_order_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.productId],
			foreignColumns: [productsInJaimini.id],
			name: "member_order_items_product_id_fkey"
		}).onDelete("set null"),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
	check("member_order_items_discount_pct_check", sql`(discount_pct >= (0)::numeric) AND (discount_pct <= (100)::numeric)`),
	check("member_order_items_line_discount_check", sql`line_discount >= (0)::numeric`),
	check("member_order_items_line_total_check", sql`(line_total IS NULL) OR (line_total >= (0)::numeric)`),
	check("member_order_items_name_check", sql`(length(name) >= 1) AND (length(name) <= 160)`),
	check("member_order_items_pack_check", sql`length(pack) <= 80`),
	check("member_order_items_qty_check", sql`(qty >= 1) AND (qty <= 999)`),
	check("member_order_items_sku_check", sql`(length(sku) >= 1) AND (length(sku) <= 40)`),
	check("member_order_items_unit_price_check", sql`(unit_price IS NULL) OR (unit_price >= (0)::numeric)`),
]);

export const memberPrescriptionsInJaimini = jaimini.table("member_prescriptions", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	rxRef: text("rx_ref").notNull(),
	memberId: uuid("member_id").notNull(),
	patientName: text("patient_name").notNull(),
	phone: text().notNull(),
	orderRef: text("order_ref"),
	notes: text(),
	status: text().default('pending').notNull(),
	staffNote: text("staff_note"),
	reviewedBy: uuid("reviewed_by"),
	reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: 'date' }),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	index("member_prescriptions_member_created_idx").using("btree", table.memberId.asc().nullsLast().op("uuid_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	index("member_prescriptions_status_idx").using("btree", table.status.asc().nullsLast().op("text_ops"), table.createdAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [membersInJaimini.id],
			name: "member_prescriptions_member_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.reviewedBy],
			foreignColumns: [usersInJaimini.id],
			name: "member_prescriptions_reviewed_by_fkey"
		}).onDelete("set null"),
	unique("member_prescriptions_rx_ref_key").on(table.rxRef),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
	check("member_prescriptions_rx_ref_check", sql`rx_ref ~ '^RX-[0-9]{8}-[A-Z0-9]{4,8}$'::text`),
	check("member_prescriptions_status_check", sql`status = ANY (ARRAY['pending'::text, 'verified'::text, 'clarify'::text, 'rejected'::text])`),
]);

export const memberPrescriptionFilesInJaimini = jaimini.table("member_prescription_files", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	prescriptionId: uuid("prescription_id").notNull(),
	position: integer().notNull(),
	path: text().notNull(),
	kind: text().notNull(),
	originalName: text("original_name").notNull(),
	bytes: integer().notNull(),
	width: integer(),
	height: integer(),
}, (table) => [
	foreignKey({
			columns: [table.prescriptionId],
			foreignColumns: [memberPrescriptionsInJaimini.id],
			name: "member_prescription_files_prescription_id_fkey"
		}).onDelete("cascade"),
	unique("member_prescription_files_path_key").on(table.path),
	unique("member_prescription_files_prescription_id_position_key").on(table.prescriptionId, table.position),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
	check("member_prescription_files_kind_check", sql`kind = ANY (ARRAY['image'::text, 'pdf'::text])`),
]);

// Lucky Draw (0016). The database draws the prize and guards every change; the app may only
// insert member_id and set used_at/used_order_id (grants.sql).
export const couponsInJaimini = jaimini.table("coupons", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	name: text().notNull(),
	code: text().notNull(),
	kind: text().$type<"percent" | "amount">().notNull(),
	value: integer().notNull(),
	maxDiscount: integer("max_discount"),
	minOrder: integer("min_order"),
	isPublic: boolean("is_public").default(false).notNull(),
	firstOrderOnly: boolean("first_order_only").default(false).notNull(),
	active: boolean().default(true).notNull(),
	startsAt: timestamp("starts_at", { withTimezone: true, mode: 'date' }),
	endsAt: timestamp("ends_at", { withTimezone: true, mode: 'date' }),
	maxUses: integer("max_uses"),
	createdAt: timestamp("created_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
}, (table) => [
	unique("coupons_code_key").on(table.code),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
]);
/** The app only inserts coupon_id, member_id and order_id; the database checks the use (0019_coupons.sql). */
export const couponUsesInJaimini = jaimini.table("coupon_uses", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	couponId: uuid("coupon_id").notNull(),
	memberId: uuid("member_id").notNull(),
	orderId: uuid("order_id").notNull(),
	usedAt: timestamp("used_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	releasedAt: timestamp("released_at", { withTimezone: true, mode: 'date' }),
}, (table) => [
	index("coupon_uses_member_idx").using("btree", table.memberId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.couponId],
			foreignColumns: [couponsInJaimini.id],
			name: "coupon_uses_coupon_id_fkey"
		}).onDelete("restrict"),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [membersInJaimini.id],
			name: "coupon_uses_member_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.orderId],
			foreignColumns: [memberOrdersInJaimini.id],
			name: "coupon_uses_order_id_fkey"
		}).onDelete("cascade"),
	unique("coupon_uses_order_id_key").on(table.orderId),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
]);
export const memberSpinsInJaimini = jaimini.table("member_spins", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	memberId: uuid("member_id").notNull(),
	prize: text().notNull(),
	amount: numeric({ precision: 10, scale: 2 }).default('0').notNull(),
	spunAt: timestamp("spun_at", { withTimezone: true, mode: 'date' }).defaultNow().notNull(),
	expiresAt: timestamp("expires_at", { withTimezone: true, mode: 'date' }),
	usedAt: timestamp("used_at", { withTimezone: true, mode: 'date' }),
	usedOrderId: uuid("used_order_id"),
}, (table) => [
	index("member_spins_member_spun_idx").using("btree", table.memberId.asc().nullsLast().op("uuid_ops"), table.spunAt.desc().nullsFirst().op("timestamptz_ops")),
	index("member_spins_spun_idx").using("btree", table.spunAt.desc().nullsFirst().op("timestamptz_ops")),
	foreignKey({
			columns: [table.memberId],
			foreignColumns: [membersInJaimini.id],
			name: "member_spins_member_id_fkey"
		}).onDelete("cascade"),
	foreignKey({
			columns: [table.usedOrderId],
			foreignColumns: [memberOrdersInJaimini.id],
			name: "member_spins_used_order_id_fkey"
		}).onDelete("set null"),
	unique("member_spins_used_order_id_key").on(table.usedOrderId),
	pgPolicy("jaimini_app_access", { as: "permissive", for: "all", to: ["jaimini_app"], using: sql`true`, withCheck: sql`true` }),
]);
