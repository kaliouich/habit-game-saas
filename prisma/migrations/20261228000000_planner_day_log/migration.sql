-- Planner : compteurs quotidiens (eau, sommeil, mouvement, concentration). Additive.
CREATE TABLE "DayLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "water" INTEGER NOT NULL DEFAULT 0,
    "sleepMinutes" INTEGER NOT NULL DEFAULT 0,
    "moveMinutes" INTEGER NOT NULL DEFAULT 0,
    "focusRounds" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "DayLog_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DayLog_userId_date_key" ON "DayLog"("userId", "date");

ALTER TABLE "DayLog" ADD CONSTRAINT "DayLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
