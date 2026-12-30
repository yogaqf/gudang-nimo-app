ALTER TABLE "audit_logs" ADD COLUMN "property_id" uuid;--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_property_id_properties_id_fk" FOREIGN KEY ("property_id") REFERENCES "public"."properties"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_property_idx" ON "audit_logs" USING btree ("property_id");--> statement-breakpoint
UPDATE "audit_logs"
SET "property_id" = ("metadata"->>'propertyId')::uuid
WHERE "property_id" IS NULL
  AND "metadata"->>'propertyId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND EXISTS (
    SELECT 1 FROM "properties"
    WHERE "properties"."id" = ("audit_logs"."metadata"->>'propertyId')::uuid
  );