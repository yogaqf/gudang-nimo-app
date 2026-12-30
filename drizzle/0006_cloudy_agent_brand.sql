ALTER TABLE "borrowings" ADD COLUMN "dispatched_by_id" uuid;--> statement-breakpoint
ALTER TABLE "borrowings" ADD COLUMN "dispatched_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "borrowings" ADD CONSTRAINT "borrowings_dispatched_by_id_users_id_fk" FOREIGN KEY ("dispatched_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;