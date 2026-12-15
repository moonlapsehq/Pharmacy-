-- Sandesh decided (2026-12-15): staff sign in with email + password only, no authenticator app.
drop table if exists jaimini.two_factors;
alter table jaimini.users drop column if exists two_factor_enabled;
