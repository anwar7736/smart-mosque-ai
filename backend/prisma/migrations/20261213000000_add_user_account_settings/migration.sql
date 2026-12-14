ALTER TABLE "User"
  ADD COLUMN "address" TEXT,
  ADD COLUMN "photoUrl" TEXT,
  ADD COLUMN "twoFactorSecretCipher" TEXT,
  ADD COLUMN "twoFactorEnabledAt" TIMESTAMP(3);
