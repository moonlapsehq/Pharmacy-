import { pgTable, pgSchema, index, foreignKey, unique, pgPolicy, uuid, text, timestamp, check, boolean, integer, bigint, jsonb } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const jaimini = pgSchema("jaimini");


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
	twoFactorEnabled: boolean("two_factor_enabled").default(false).notNull(),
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

export const twoFactorsInJaimini = jaimini.table("two_factors", {
	id: uuid().defaultRandom().primaryKey().notNull(),
	userId: uuid("user_id").notNull(),
	secret: text().notNull(),
	backupCodes: text("backup_codes").notNull(),
	verified: boolean().default(true).notNull(),
	failedVerificationCount: integer("failed_verification_count").default(0).notNull(),
	lockedUntil: timestamp("locked_until", { withTimezone: true, mode: 'date' }),
}, (table) => [
	index("two_factors_user_id_idx").using("btree", table.userId.asc().nullsLast().op("uuid_ops")),
	foreignKey({
			columns: [table.userId],
			foreignColumns: [usersInJaimini.id],
			name: "two_factors_user_id_fkey"
		}).onDelete("cascade"),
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
