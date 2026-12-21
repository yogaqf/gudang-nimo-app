ALTER TABLE "store_requests" ADD COLUMN "cancellation_reason" text;--> statement-breakpoint
ALTER TABLE "store_requests" ADD COLUMN "prepared_by_id" uuid;--> statement-breakpoint
ALTER TABLE "store_requests" ADD COLUMN "prepared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "store_requests" ADD COLUMN "completed_by_id" uuid;--> statement-breakpoint
ALTER TABLE "store_requests" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "store_requests" ADD COLUMN "cancelled_by_id" uuid;--> statement-breakpoint
ALTER TABLE "store_requests" ADD COLUMN "cancelled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "store_requests" ADD CONSTRAINT "store_requests_prepared_by_id_users_id_fk" FOREIGN KEY ("prepared_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_requests" ADD CONSTRAINT "store_requests_completed_by_id_users_id_fk" FOREIGN KEY ("completed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "store_requests" ADD CONSTRAINT "store_requests_cancelled_by_id_users_id_fk" FOREIGN KEY ("cancelled_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;