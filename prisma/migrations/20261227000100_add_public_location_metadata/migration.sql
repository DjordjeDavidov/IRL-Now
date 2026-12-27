-- Extends the existing RLS-protected table. Existing confirmed points keep their coordinates.
ALTER TABLE "activity_public_locations" ADD COLUMN "location_details" JSONB;
