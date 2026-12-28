-- Planner : jour difficile, sommets de 7 jours, roue de la vie. Additive.
ALTER TABLE "DayLog" ADD COLUMN "hardDay" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "Summit" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "days" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Summit_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WheelEntry" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "scores" INTEGER[],

    CONSTRAINT "WheelEntry_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Summit_userId_createdAt_idx" ON "Summit"("userId", "createdAt");

CREATE UNIQUE INDEX "WheelEntry_userId_weekStart_key" ON "WheelEntry"("userId", "weekStart");

ALTER TABLE "Summit" ADD CONSTRAINT "Summit_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WheelEntry" ADD CONSTRAINT "WheelEntry_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
