ALTER TABLE "projects" ADD COLUMN "repo" text;--> statement-breakpoint
UPDATE "projects" SET "repo" = "link", "link" = NULL WHERE "link" ~ '^https?://(www\.)?github\.com/[^/]+/[^/]+/?$';
