CREATE TYPE "AuthVerificationPurpose" AS ENUM (
  'INITIAL_ADMIN_INVITE',
  'MEMBER_PASSWORD_RESET',
  'PLATFORM_PASSWORD_RESET'
);

CREATE TABLE "AuthVerification" (
  "id" TEXT NOT NULL,
  "purpose" "AuthVerificationPurpose" NOT NULL,
  "email" TEXT NOT NULL,
  "mosqueId" TEXT,
  "name" TEXT,
  "codeHash" TEXT,
  "codeExpiresAt" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "verifiedAt" TIMESTAMP(3),
  "tokenHash" TEXT,
  "consumedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "AuthVerification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "AuthVerification_mosqueId_fkey" FOREIGN KEY ("mosqueId") REFERENCES "Mosque"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "AuthVerification_purpose_email_mosqueId_createdAt_idx"
  ON "AuthVerification"("purpose", "email", "mosqueId", "createdAt");
CREATE INDEX "AuthVerification_codeExpiresAt_idx"
  ON "AuthVerification"("codeExpiresAt");
