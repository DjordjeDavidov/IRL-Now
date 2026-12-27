CREATE TABLE "activity_public_locations" (
    "activity_id" UUID NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    CONSTRAINT "activity_public_locations_pkey" PRIMARY KEY ("activity_id"),
    CONSTRAINT "activity_public_locations_latitude_check" CHECK ("latitude" BETWEEN -90 AND 90),
    CONSTRAINT "activity_public_locations_longitude_check" CHECK ("longitude" BETWEEN -180 AND 180),
    CONSTRAINT "activity_public_locations_activity_id_fkey" FOREIGN KEY ("activity_id") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE INDEX "idx_activity_public_locations_coordinates" ON "activity_public_locations" ("latitude", "longitude");

-- Prisma uses the database connection directly. The Supabase Data API needs no access.
ALTER TABLE "activity_public_locations" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "activity_public_locations" FROM PUBLIC;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE "activity_public_locations" FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON TABLE "activity_public_locations" FROM authenticated;
    END IF;
END $$;
