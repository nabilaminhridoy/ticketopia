-- AlterTable
ALTER TABLE "User" ADD COLUMN "dateOfBirth" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "IdentityVerification" ADD COLUMN "fullName" TEXT,
ADD COLUMN "dateOfBirth" TIMESTAMP(3),
ADD COLUMN "nationality" TEXT NOT NULL DEFAULT 'BD',
ADD COLUMN "issueDate" TIMESTAMP(3),
ADD COLUMN "expiryDate" TIMESTAMP(3),
ADD COLUMN "selfieLatitude" DOUBLE PRECISION,
ADD COLUMN "selfieLongitude" DOUBLE PRECISION,
ADD COLUMN "selfieAccuracyM" DOUBLE PRECISION,
ADD COLUMN "selfieCapturedAt" TIMESTAMP(3);
