import { relations } from "drizzle-orm/relations";
import { categoriesInJaimini, subcategoriesInJaimini, productsInJaimini, productImagesInJaimini, usersInJaimini, blogPostsInJaimini, sessionsInJaimini, accountsInJaimini, staffInvitesInJaimini } from "./schema";

export const subcategoriesInJaiminiRelations = relations(subcategoriesInJaimini, ({one, many}) => ({
	categoriesInJaimini: one(categoriesInJaimini, {
		fields: [subcategoriesInJaimini.categoryId],
		references: [categoriesInJaimini.id]
	}),
	productsInJaiminis: many(productsInJaimini),
}));

export const categoriesInJaiminiRelations = relations(categoriesInJaimini, ({many}) => ({
	subcategoriesInJaiminis: many(subcategoriesInJaimini),
	productsInJaiminis: many(productsInJaimini),
}));

export const productsInJaiminiRelations = relations(productsInJaimini, ({one, many}) => ({
	categoriesInJaimini: one(categoriesInJaimini, {
		fields: [productsInJaimini.categoryId],
		references: [categoriesInJaimini.id]
	}),
	subcategoriesInJaimini: one(subcategoriesInJaimini, {
		fields: [productsInJaimini.subcategoryId],
		references: [subcategoriesInJaimini.id]
	}),
	productImagesInJaiminis: many(productImagesInJaimini),
}));

export const productImagesInJaiminiRelations = relations(productImagesInJaimini, ({one}) => ({
	productsInJaimini: one(productsInJaimini, {
		fields: [productImagesInJaimini.productId],
		references: [productsInJaimini.id]
	}),
}));

export const blogPostsInJaiminiRelations = relations(blogPostsInJaimini, ({one}) => ({
	usersInJaimini_approvedBy: one(usersInJaimini, {
		fields: [blogPostsInJaimini.approvedBy],
		references: [usersInJaimini.id],
		relationName: "blogPostsInJaimini_approvedBy_usersInJaimini_id"
	}),
	usersInJaimini_authorId: one(usersInJaimini, {
		fields: [blogPostsInJaimini.authorId],
		references: [usersInJaimini.id],
		relationName: "blogPostsInJaimini_authorId_usersInJaimini_id"
	}),
}));

export const usersInJaiminiRelations = relations(usersInJaimini, ({many}) => ({
	blogPostsInJaiminis_approvedBy: many(blogPostsInJaimini, {
		relationName: "blogPostsInJaimini_approvedBy_usersInJaimini_id"
	}),
	blogPostsInJaiminis_authorId: many(blogPostsInJaimini, {
		relationName: "blogPostsInJaimini_authorId_usersInJaimini_id"
	}),
	sessionsInJaiminis: many(sessionsInJaimini),
	accountsInJaiminis: many(accountsInJaimini),
	staffInvitesInJaiminis_createdBy: many(staffInvitesInJaimini, {
		relationName: "staffInvitesInJaimini_createdBy_usersInJaimini_id"
	}),
	staffInvitesInJaiminis_userId: many(staffInvitesInJaimini, {
		relationName: "staffInvitesInJaimini_userId_usersInJaimini_id"
	}),
}));

export const sessionsInJaiminiRelations = relations(sessionsInJaimini, ({one}) => ({
	usersInJaimini: one(usersInJaimini, {
		fields: [sessionsInJaimini.userId],
		references: [usersInJaimini.id]
	}),
}));

export const accountsInJaiminiRelations = relations(accountsInJaimini, ({one}) => ({
	usersInJaimini: one(usersInJaimini, {
		fields: [accountsInJaimini.userId],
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