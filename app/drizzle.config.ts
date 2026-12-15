// Only used to generate src/db/schema.ts from the database (npm run db:pull).
// Migrations live in ../db/migrations as plain SQL.
import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schemaFilter: ['jaimini'],
  out: './drizzle-pull',
  dbCredentials: { url: process.env.DATABASE_ADMIN_URL! },
  introspect: { casing: 'camel' },
});
