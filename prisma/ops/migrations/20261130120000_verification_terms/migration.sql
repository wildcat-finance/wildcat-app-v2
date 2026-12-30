-- Wildcat Verification Terms: versioned terms text in the ops database, linked
-- from every nonce and signature. Seeds a placeholder until the final terms are
-- approved. Publishing a later version is an INSERT plus moving "isCurrent" in
-- one transaction; published rows are never edited (see the trigger below).
BEGIN;

-- CreateTable
CREATE TABLE "LenderKycTerms" (
    "id" SERIAL NOT NULL,
    "version" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "plaintext" TEXT NOT NULL,
    "plaintextSha256" TEXT NOT NULL,
    "effectiveDate" TIMESTAMP(3) NOT NULL,
    "isCurrent" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LenderKycTerms_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LenderKycTerms_version_key" ON "LenderKycTerms"("version");

-- CreateIndex
CREATE UNIQUE INDEX "LenderKycTerms_plaintextSha256_key" ON "LenderKycTerms"("plaintextSha256");

-- One current version (partial unique index; not expressible in schema.prisma).
CREATE UNIQUE INDEX "LenderKycTerms_one_current"
ON "LenderKycTerms"("isCurrent")
WHERE "isCurrent" = true;

-- The stored fingerprint always matches the stored text, whoever inserts it.
ALTER TABLE "LenderKycTerms" ADD CONSTRAINT "LenderKycTerms_plaintextSha256_check"
CHECK ("plaintextSha256" = encode(sha256(convert_to("plaintext", 'UTF8')), 'hex'));

-- Signatures point at these rows, so published text, version and date never
-- change. Only "label" and "isCurrent" may be updated.
CREATE FUNCTION "LenderKycTerms_keep_published_text"() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
BEGIN
  IF NEW."version" IS DISTINCT FROM OLD."version"
    OR NEW."plaintext" IS DISTINCT FROM OLD."plaintext"
    OR NEW."plaintextSha256" IS DISTINCT FROM OLD."plaintextSha256"
    OR NEW."effectiveDate" IS DISTINCT FROM OLD."effectiveDate" THEN
    RAISE EXCEPTION 'Verification terms % are published; insert a new version instead of editing it', OLD."version";
  END IF;
  RETURN NEW;
END
$fn$;

CREATE TRIGGER "LenderKycTerms_keep_published_text"
BEFORE UPDATE ON "LenderKycTerms"
FOR EACH ROW EXECUTE FUNCTION "LenderKycTerms_keep_published_text"();

-- Placeholder until the final Wildcat Verification Terms are approved. The text
-- is one escaped line so CRLF checkouts cannot change it.
INSERT INTO "LenderKycTerms" (
  "version", "label", "plaintext", "plaintextSha256", "effectiveDate", "isCurrent"
)
SELECT
  terms."version",
  terms."label",
  terms."plaintext",
  encode(sha256(convert_to(terms."plaintext", 'UTF8')), 'hex'),
  TIMESTAMP '2026-11-30 00:00:00',
  true
FROM (VALUES (
  'verification-terms-placeholder-2026-11-30',
  'Placeholder',
  E'These are placeholder terms. The final Wildcat Verification Terms are under review and will replace this text before verification launches.\n\nBy signing, you confirm that you control the connected wallet, agree that Wildcat Labs stores your wallet address, signing time and any details you choose to share, and agree to be forwarded to SOMA.finance to complete verification.\n'
)) AS terms ("version", "label", "plaintext");

-- AlterTable
ALTER TABLE "LenderKycNonce" ADD COLUMN "termsId" INTEGER;
ALTER TABLE "LenderKycSignature" ADD COLUMN "termsId" INTEGER;

-- Everything issued or signed so far named terms "v1", which had no text. Link
-- it to the placeholder so every signature points at a terms row.
UPDATE "LenderKycNonce"
SET "termsId" = (SELECT "id" FROM "LenderKycTerms" WHERE "isCurrent");
UPDATE "LenderKycSignature"
SET "termsId" = (SELECT "id" FROM "LenderKycTerms" WHERE "isCurrent");

ALTER TABLE "LenderKycNonce" ALTER COLUMN "termsId" SET NOT NULL;
ALTER TABLE "LenderKycSignature" ALTER COLUMN "termsId" SET NOT NULL;
ALTER TABLE "LenderKycSignature" DROP COLUMN "termsVersion";

-- CreateIndex
CREATE INDEX "LenderKycSignature_termsId_idx" ON "LenderKycSignature"("termsId");

-- AddForeignKey
ALTER TABLE "LenderKycNonce" ADD CONSTRAINT "LenderKycNonce_termsId_fkey" FOREIGN KEY ("termsId") REFERENCES "LenderKycTerms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LenderKycSignature" ADD CONSTRAINT "LenderKycSignature_termsId_fkey" FOREIGN KEY ("termsId") REFERENCES "LenderKycTerms"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- EnableRowLevelSecurity
ALTER TABLE "LenderKycTerms" ENABLE ROW LEVEL SECURITY;

COMMIT;
