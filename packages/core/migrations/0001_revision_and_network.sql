ALTER TABLE "posts" ADD COLUMN "revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "views" ADD COLUMN "network" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "views" ALTER COLUMN "network" DROP DEFAULT;--> statement-breakpoint
CREATE INDEX "views_network" ON "views" USING btree ("network");