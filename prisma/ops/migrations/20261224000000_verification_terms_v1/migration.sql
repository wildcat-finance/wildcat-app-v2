-- Publish the Wildcat Verification Terms on the UTC day this migration runs.
-- The existing hash constraint checks the exact Markdown, including its final LF.
BEGIN;

DO $publish$
DECLARE
  placeholder_id integer;
BEGIN
  UPDATE "LenderKycTerms"
  SET "isCurrent" = false
  WHERE "version" = 'verification-terms-placeholder-2026-11-30' AND "isCurrent"
  RETURNING "id" INTO placeholder_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Expected the placeholder to be current before publishing verification terms v1';
  END IF;

  INSERT INTO "LenderKycTerms" (
    "version", "label", "plaintext", "plaintextSha256", "effectiveDate", "isCurrent"
  ) VALUES (
    'verification-terms-v1',
    'v1',
    replace($consent$# The consent

By signing with your wallet, you agree that Milagros Coldiron Holdings Limited, a British Virgin Islands company doing business as Wildcat Labs (“Wildcat” or “Wildcat Labs”), may mirror your verification result from SOMA into its lender index together with non-identifying attributes, and that Tritaurian Capital, Incorporated may share your verification data with borrowers of Wildcat markets you deposit into. Wildcat Labs may also share information about your activity on Wildcat with SOMA and Tritaurian where needed for compliance purposes.

## 1. Before the redirect

Wildcat passes you to SOMA.finance to complete identity verification. Wildcat does not perform the review.

1. Scope. Tritaurian Capital, Incorporated and SOMA Finance, Incorporated d/b/a SOMA.finance (together, the “Verification Providers”) provide know-your-customer verification for lenders only. The Verification Providers provide no placement, lender sourcing or introduction, due diligence on any borrower, market, loan or asset, credit or investment assessment, legal or tax advice, or other service.
2. Where you go. You are sent to onboard.soma.finance, operated by SOMA Finance, Incorporated, an affiliate of Tritaurian Capital, Incorporated. Tritaurian performs the KYC / AML review.
3. Your agreement. The terms and privacy notice shown in the SOMA onboarding flow govern what you submit there.
4. User indemnity. You agree to indemnify, defend, and hold harmless the Verification Providers and their affiliates, officers, directors, employees, and agents from any third-party claim arising from your use of verification information received through the Verification Providers (“KYC Information”), or from your dealings with any borrower, lender, or market. This indemnity does not cover claims caused by gross negligence or willful misconduct of a Verification Provider.
5. Your choice. You may decline to continue. If you do not complete verification started from this page, your wallet will not appear in the index.

## 2. What Wildcat records and receives

Wildcat records this consent with the date, time, and wallet used to sign it.

1. What Wildcat may receive back. Wallet address, verification result and non-identifying attributes, as SOMA records them on-chain. Wildcat does not receive your name or email address from SOMA, and does not receive identification documents, dates of birth, or screening results.
2. Why. Wildcat uses this information to list your approved wallet in the index, so borrowers can admit you. Being listed does not guarantee access to any market.

## 3. Who decides

Tritaurian decides whether you are approved. Each approval, rejection, and revocation is made by Tritaurian alone in its sole and absolute discretion. Wildcat does not make those decisions. No Verification Provider is liable for any such decision made in good faith on the information available to it. Wildcat controls only whether your approved wallet is listed in its index, and it acts on your consent in doing so. Your verification is between you, SOMA and Tritaurian; Wildcat cannot check or correct the result, so contact SOMA about any error. You may ask Wildcat to remove your wallet from the index at any time via operations@wildcat.finance; this does not affect your existing positions.

## 4. Changes

Wildcat Labs reserves the right to modify, amend, or update this consent at its discretion. Any changes will be effective immediately upon posting in the Wildcat app, with the ‘Last Updated’ date reflecting the revision. Wildcat Labs may also provide notice of modifications via email, pop-up notifications, or announcements on or through the Wildcat app. It is your responsibility to review the updated consent, and your continued use of the Wildcat app constitutes acceptance of the changes.

Wildcat Labs may ask you to re-accept the updated consent by signing again with your wallet. Until you do, Wildcat Labs may remove your wallet from the index, or mark it as not approved, for all markets that use the index. This may stop new deposits from your wallet. It never affects your existing positions or your right to withdraw.

## 5. Liability

To the maximum extent permitted by law, Wildcat has no liability to you arising from or in connection with this consent, the redirect to SOMA.finance, the index, the listing or removal of your wallet, any error, delay or unavailability of the index, or any act or omission of SOMA, Tritaurian or any borrower. Where the law does not permit liability to be excluded, Wildcat’s total liability to you under this consent is limited to USD 1,000.
$consent$, E'\r\n', E'\n'),
    '58d21b9d7be4ddc260306924afa6eea8ccae871c090c6b9fbf7a49786172e278',
    (CURRENT_TIMESTAMP AT TIME ZONE 'UTC')::date,
    true
  );

  -- Keep any outstanding nonce or recorded signature tied to its original text.
  DELETE FROM "LenderKycTerms"
  WHERE "id" = placeholder_id
    AND NOT EXISTS (SELECT 1 FROM "LenderKycNonce" WHERE "termsId" = placeholder_id)
    AND NOT EXISTS (SELECT 1 FROM "LenderKycSignature" WHERE "termsId" = placeholder_id);
END $publish$;

COMMIT;
