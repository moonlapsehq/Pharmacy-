import { relations } from "drizzle-orm/relations";
import { usersInJaimini, sessionsInJaimini, accountsInJaimini, twoFactorsInJaimini, staffInvitesInJaimini } from "./schema";

export const sessionsInJaiminiRelations = relations(sessionsInJaimini, ({one}) => ({
	usersInJaimini: one(usersInJaimini, {
		fields: [sessionsInJaimini.userId],
		references: [usersInJaimini.id]
	}),
}));

export const usersInJaiminiRelations = relations(usersInJaimini, ({many}) => ({
	sessionsInJaiminis: many(sessionsInJaimini),
	accountsInJaiminis: many(accountsInJaimini),
	twoFactorsInJaiminis: many(twoFactorsInJaimini),
	staffInvitesInJaiminis_createdBy: many(staffInvitesInJaimini, {
		relationName: "staffInvitesInJaimini_createdBy_usersInJaimini_id"
	}),
	staffInvitesInJaiminis_userId: many(staffInvitesInJaimini, {
		relationName: "staffInvitesInJaimini_userId_usersInJaimini_id"
	}),
}));

export const accountsInJaiminiRelations = relations(accountsInJaimini, ({one}) => ({
	usersInJaimini: one(usersInJaimini, {
		fields: [accountsInJaimini.userId],
		references: [usersInJaimini.id]
	}),
}));

export const twoFactorsInJaiminiRelations = relations(twoFactorsInJaimini, ({one}) => ({
	usersInJaimini: one(usersInJaimini, {
		fields: [twoFactorsInJaimini.userId],
		references: [usersInJaimini.id]
	}),
}));

export const staffInvitesInJaiminiRelations = relations(staffInvitesInJaimini, ({one}) => ({
	usersInJaimini_createdBy: one(usersInJaimini, {
		fields: [staffInvitesInJaimini.createdBy],
		references: [usersInJaimini.id],
		relationName: "staffInvitesInJaimini_createdBy_usersInJaimini_id"
	}),
	usersInJaimini_userId: one(usersInJaimini, {
		fields: [staffInvitesInJaimini.userId],
		references: [usersInJaimini.id],
		relationName: "staffInvitesInJaimini_userId_usersInJaimini_id"
	}),
}));