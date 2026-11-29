import {
  getClientIp,
  isUuid,
  timingSafeMatch,
  createAdminSessionToken,
  verifyAdminSessionToken,
} from "../src/lib/security";
import { verifyAdminRequest } from "../src/lib/admin";
import {
  UploadUrlRequestSchema,
  AdminPaymentVerifySchema,
  AdminPaymentRejectSchema,
  RegistrationAvailabilitySchema,
  RegistrationPreflightSchema,
  RegistrationSubmitSchema,
  AmbassadorApplySchema,
  CouponCodeSchema,
  ReferralCodeSchema,
} from "../src/lib/validations";
import { verifySameOriginRequest } from "../src/lib/registration-checks";
import {
  generateAmbassadorReferralCode,
  buildAmbassadorRegistrationUrl,
  isSelfReferralParticipant,
} from "../src/lib/ambassadors";
import {
  classifyRegistrationsForCleanup,
  isRealSentQuotaEmail,
} from "./reset-test-registrations";
import {
  renderParticipantAckHtml,
  renderOwnerNotificationHtml,
  renderSpotConfirmedHtml,
  renderAmbassadorWelcomeHtml,
  renderAmbassadorNoticeHtml,
  getOrganizerEmails,
  getSenderEmail,
  getReplyToEmail,
  getAdminFallbackChain,
  formatTimestampIst,
  EMAIL_BRAND_ASSETS,
  COMMUNITY_LINKS,
  classifyProviderError,
} from "../src/lib/email-outbox";
import {
  validateStrictEmailAddress,
  sanitizeHeaderText,
  sendViaGmailSmtp,
  setGmailFallbackTransportForTests,
} from "../src/lib/gmail-fallback";
import { searchGithubUsers, verifyGithubUserExists } from "../src/lib/github";
import {
  calculateCouponDiscountPaise,
  calculateReferralDiscountPaise,
  couponRequiresActiveReferral,
  resolvePaymentQrAsset,
  formatPaise,
} from "../src/lib/coupons";
import {
  getPrismaRuntimeEnvironment,
  getValidatedDatabaseUrl,
} from "../src/lib/prisma";
import { verifyTurnstileToken } from "../src/lib/turnstile";
import { validateProposalBuffer } from "../src/lib/file-validator";
import {
  problemCatalogue,
  filterAndSortProblems,
  matchesProblemSearch,
  getSafeExternalUrl,
  PDF_DOWNLOAD_FILENAME,
} from "../src/lib/problem-statements";
import {
  JUDGES,
  CORE_TEAM_MEMBERS,
  SPECIAL_CONTRIBUTORS,
  getSafeSocialHref,
  sortByDisplayOrder,
} from "../src/data/special-teams";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import JSZip from "jszip";

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  \x1b[32m[PASS]\x1b[0m ${testName}`);
    passed++;
  } else {
    console.error(`  \x1b[31m[FAIL]\x1b[0m ${testName}${detail ? ` (${detail})` : ""}`);
    failed++;
  }
}

async function runSecurityTests() {
  process.env.ADMIN_SECRET = process.env.ADMIN_SECRET || "security-test-admin-secret-key-32chars";

  console.log("\n=======================================================");
  console.log("  HYPERLEARNINGTECH SECURITY HARDENING TEST SUITE");
  console.log("=======================================================\n");

  // SECTION 1: Client IP Sanitization & Header Spoofing Protection
  console.log("Section 1: Client IP Sanitization & Header Spoofing Protection");
  {
    // Trust cf-connecting-ip
    const h1 = new Headers({ "cf-connecting-ip": "203.0.113.195", "x-forwarded-for": "10.0.0.1" });
    assert(getClientIp(h1) === "203.0.113.195", "Prioritizes trusted Cloudflare connecting IP over x-forwarded-for");

    // Trust x-real-ip
    const h2 = new Headers({ "x-real-ip": "198.51.100.42" });
    assert(getClientIp(h2) === "198.51.100.42", "Extracts trusted x-real-ip");

    // Malicious header injection with path traversal / SQL in IP
    const h3 = new Headers({ "x-forwarded-for": "'; DROP TABLE RateLimit; --, 127.0.0.1" });
    const ip3 = getClientIp(h3);
    assert(ip3 === "127.0.0.1", "Sanitizes SQL injection attempts in x-forwarded-for and extracts clean IP");

    // IPv6 support
    const h4 = new Headers({ "x-real-ip": "2001:0db8:85a3:0000:0000:8a2e:0370:7334" });
    assert(getClientIp(h4) === "2001:0db8:85a3:0000:0000:8a2e:0370:7334", "Supports and validates valid IPv6 addresses");

    // Blank / missing headers fallback
    const h5 = new Headers({});
    assert(getClientIp(h5) === "127.0.0.1", "Gracefully falls back to 127.0.0.1 when no headers present");
  }

  // SECTION 2: CSRF & Origin Verification on Admin Endpoints
  console.log("\nSection 2: CSRF & Origin Verification on Admin Endpoints");
  {
    const adminToken = createAdminSessionToken(1);

    // Cross-site fetch blocked
    const crossSiteReq = new Request("https://hackathon.hyperlearningtech.in/api/admin/payments/123/verify", {
      method: "POST",
      headers: {
        cookie: `hlt_admin_session=${adminToken}`,
        "sec-fetch-site": "cross-site",
      },
    });
    const auth1 = await verifyAdminRequest(crossSiteReq);
    assert(!auth1.authenticated && auth1.status === 403, "Blocks cross-site state mutation with sec-fetch-site: cross-site");

    // Origin mismatch blocked
    const originMismatchReq = new Request("https://hackathon.hyperlearningtech.in/api/admin/payments/123/verify", {
      method: "POST",
      headers: {
        cookie: `hlt_admin_session=${adminToken}`,
        host: "hackathon.hyperlearningtech.in",
        origin: "https://evil-attacker-site.com",
      },
    });
    const auth2 = await verifyAdminRequest(originMismatchReq);
    assert(!auth2.authenticated && auth2.status === 403, "Blocks cross-origin state mutation with origin mismatch");

    // Same-origin request allowed
    const validReq = new Request("https://hackathon.hyperlearningtech.in/api/admin/payments/123/verify", {
      method: "POST",
      headers: {
        cookie: `hlt_admin_session=${adminToken}`,
        host: "hackathon.hyperlearningtech.in",
        origin: "https://hackathon.hyperlearningtech.in",
        "sec-fetch-site": "same-origin",
      },
    });
    const auth3 = await verifyAdminRequest(validReq);
    assert(auth3.authenticated && auth3.status === 200, "Allows legitimate same-origin authenticated admin requests");

    // Safe methods (GET) bypass CSRF checks
    const getReq = new Request("https://hackathon.hyperlearningtech.in/api/admin/registrations", {
      method: "GET",
      headers: {
        cookie: `hlt_admin_session=${adminToken}`,
      },
    });
    const auth4 = await verifyAdminRequest(getReq);
    assert(auth4.authenticated && auth4.status === 200, "Safe read requests (GET) verify session without CSRF blocks");
  }

  // SECTION 3: Timing-Safe Comparison & Session Token Tampering
  console.log("\nSection 3: Timing-Safe Comparison & Session Token Tampering");
  {
    // Valid timing safe match
    assert(timingSafeMatch("secret-key-12345", "secret-key-12345"), "timingSafeMatch returns true for identical secrets");
    assert(!timingSafeMatch("secret-key-12345", "secret-key-wrong"), "timingSafeMatch returns false for different secrets");
    assert(!timingSafeMatch("secret-key-12345", "short"), "timingSafeMatch returns false for different length secrets without throwing");
    assert(!timingSafeMatch(null, "secret"), "timingSafeMatch handles null gracefully without throwing");

    // Tampered session token
    const token = createAdminSessionToken(1);
    const [payloadB64, sig] = token.split(".");
    const tamperedPayload = Buffer.from(JSON.stringify({ role: "admin", issuedAt: Date.now(), expiresAt: Date.now() + 100000000 })).toString("base64url");
    const tamperedToken = `${tamperedPayload}.${sig}`;
    assert(verifyAdminSessionToken(tamperedToken) === null, "Rejects tampered admin session token with signature mismatch");

    // Malformed session token format
    assert(verifyAdminSessionToken("not-a-token") === null, "Rejects malformed session token string");
    assert(verifyAdminSessionToken("") === null, "Rejects empty session token");
  }

  // SECTION 4: Storage Key Security & Path Traversal Prevention
  console.log("\nSection 4: Storage Key Security & Path Traversal Prevention");
  {
    // Upload parameter schema rejects path traversal in filenames
    const badFile1 = UploadUrlRequestSchema.safeParse({ filename: "../../etc/passwd" });
    assert(!badFile1.success, "UploadUrlRequestSchema rejects directory traversal (..) in filename");

    const badFile2 = UploadUrlRequestSchema.safeParse({ filename: "evil\0.pdf" });
    assert(!badFile2.success, "UploadUrlRequestSchema rejects null bytes (\\0) in filename");

    const oversizedFile = UploadUrlRequestSchema.safeParse({ filename: "deck.pdf", sizeBytes: 6 * 1024 * 1024 });
    assert(!oversizedFile.success, "UploadUrlRequestSchema rejects files exceeding 5 MB limit");

    const validUploadReq = UploadUrlRequestSchema.safeParse({ filename: "deck.pdf", sizeBytes: 2 * 1024 * 1024 });
    assert(validUploadReq.success, "UploadUrlRequestSchema accepts valid PDF filename and size");

    // Storage key regex in registration submission schema
    const baseRegistration = {
      type: "SOLO" as const,
      teamName: "Security Test",
      projectTitle: "Securing Registrations",
      techStack: "Next.js, Prisma",
      problemStatement: "A comprehensive problem statement for the hackathon application.",
      existingCodeDisclosure: "None",
      aiUsageDisclosure: "None",
      transactionReference: "432109876543",
      consentAccepted: true as const,
      participants: [
        {
          fullName: "Alice Security",
          email: "alice.sec@example.com",
          phone: "+919876543210",
          college: "IIT Bombay",
          githubUsername: "alicesec",
          role: "LEADER" as const,
          sortOrder: 0,
        },
      ],
    };

    // Traversal in storageKey
    const badKeyReg = RegistrationSubmitSchema.safeParse({
      ...baseRegistration,
      proposal: {
        storageKey: "proposals/uploads/../../etc/passwd.pdf",
        originalName: "deck.pdf",
      },
    });
    assert(!badKeyReg.success, "RegistrationSubmitSchema rejects directory traversal in proposal storageKey");

    // Invalid extension in storageKey
    const badExtReg = RegistrationSubmitSchema.safeParse({
      ...baseRegistration,
      proposal: {
        storageKey: "proposals/uploads/0123456789abcdef0123456789abcdef01234567.exe",
        originalName: "deck.exe",
      },
    });
    assert(!badExtReg.success, "RegistrationSubmitSchema rejects executable extensions in proposal storageKey");

    // Valid 40-character hex key with .pdf extension
    const validKeyReg = RegistrationSubmitSchema.safeParse({
      ...baseRegistration,
      proposal: {
        storageKey: "proposals/uploads/0123456789abcdef0123456789abcdef01234567.pdf",
        originalName: "deck.pdf",
      },
    });
    assert(validKeyReg.success, "RegistrationSubmitSchema accepts strictly formatted proposal storageKey");
  }

  // SECTION 5: UUID Validation & Parameter Injection Defense
  console.log("\nSection 5: UUID Validation & Parameter Injection Defense");
  {
    assert(isUuid("a0000000-0000-4000-8000-000000000001"), "isUuid returns true for valid UUID");
    assert(!isUuid("HLT-W26-1234"), "isUuid returns false for registration numbers");
    assert(!isUuid("'; DROP TABLE Registration; --"), "isUuid returns false for SQL injection strings");
    assert(!isUuid(""), "isUuid returns false for empty string");
    assert(!isUuid(null), "isUuid returns false for null");
  }

  // SECTION 6: Admin Mutation Input Length & Type Limits
  console.log("\nSection 6: Admin Mutation Input Length & Type Limits");
  {
    // Verify schema limits
    const validVerify = AdminPaymentVerifySchema.safeParse({ verifiedBy: "Admin", note: "Verified via UPI statement" });
    assert(validVerify.success, "AdminPaymentVerifySchema accepts valid verification parameters");

    const giantNoteVerify = AdminPaymentVerifySchema.safeParse({ note: "a".repeat(1001) });
    assert(!giantNoteVerify.success, "AdminPaymentVerifySchema rejects notes longer than 1000 characters");

    // Reject schema limits
    const validReject = AdminPaymentRejectSchema.safeParse({ note: "UTR mismatch" });
    assert(validReject.success, "AdminPaymentRejectSchema accepts valid reject note");

    const giantNoteReject = AdminPaymentRejectSchema.safeParse({ note: "a".repeat(1001) });
    assert(!giantNoteReject.success, "AdminPaymentRejectSchema rejects reject notes longer than 1000 characters");
  }

  // SECTION 7: Email Template HTML Escaping (XSS Prevention)
  console.log("\nSection 7: Email Template HTML Escaping (XSS Prevention)");
  {
    const xssPayload = '<img src=x onerror="alert(1)"><script>evil()</script>';
    const ack = renderParticipantAckHtml({
      registrationNumber: "HLT-W26-TEST1",
      type: "SQUAD",
      teamName: xssPayload,
      leaderName: xssPayload,
      feeFormatted: "₹200",
      transactionReference: xssPayload,
    });
    assert(!ack.html.includes("<script>") && !ack.html.includes("<img src=x"), "renderParticipantAckHtml escapes HTML/script tags");

    const owner = renderOwnerNotificationHtml({
      registrationNumber: "HLT-W26-TEST1",
      type: "SQUAD",
      teamName: xssPayload,
      feeFormatted: "₹200",
      submittedAt: new Date().toISOString(),
      projectTitle: xssPayload,
      techStack: xssPayload,
      problemStatement: xssPayload,
      transactionReference: xssPayload,
      proposalFileName: xssPayload,
      participants: [
        {
          fullName: xssPayload,
          email: "test@example.com",
          phone: "+919876543210",
          college: xssPayload,
          githubUsername: "safeuser",
          role: "LEADER",
        },
      ],
      adminUrl: "https://hackathon.hyperlearningtech.in/admin/registrations",
    });
    assert(!owner.html.includes("<script>") && !owner.html.includes("<img src=x"), "renderOwnerNotificationHtml escapes HTML/script tags");

    const confirmed = renderSpotConfirmedHtml({
      registrationNumber: "HLT-W26-TEST1",
      type: "SQUAD",
      teamName: xssPayload,
      leaderName: xssPayload,
    });
    assert(!confirmed.html.includes("<script>") && !confirmed.html.includes("<img src=x"), "renderSpotConfirmedHtml escapes HTML/script tags");

    const ownerNoProposal = renderOwnerNotificationHtml({
      registrationNumber: "HLT-W26-TEST2",
      type: "SQUAD",
      teamName: "Minimal Squad",
      feeFormatted: "₹200",
      submittedAt: new Date().toISOString(),
      projectTitle: null,
      techStack: null,
      problemStatement: null,
      transactionReference: "432109876543",
      proposalFileName: null,
      participants: [
        {
          fullName: "Test Lead",
          email: "lead@example.com",
          phone: "+919876543210",
          college: "Test College",
          githubUsername: "testlead",
          role: "LEADER",
        },
        {
          fullName: "Optional Member",
          email: "member@example.com",
          phone: "+919876543211",
          college: "Test College",
          githubUsername: null,
          role: "MEMBER",
        },
      ],
      adminUrl: "https://hackathon.hyperlearningtech.in/admin/registrations",
    });
    assert(
      !ownerNoProposal.html.includes("null") &&
        !ownerNoProposal.text.includes("@null") &&
        ownerNoProposal.html.includes("Not provided") &&
        ownerNoProposal.html.includes("No proposal uploaded at registration"),
      "renderOwnerNotificationHtml handles missing proposal and optional null member GitHub cleanly"
    );
  }

  // SECTION 8: Registration Input Validation Hardening
  console.log("\nSection 8: Registration Input Validation Hardening");
  {
    const baseValid = {
      type: "SQUAD" as const,
      teamName: "Valid Team",
      projectTitle: "Secure App",
      techStack: "Next.js, TypeScript",
      problemStatement: "Comprehensive security validation for registrations.",
      existingCodeDisclosure: "None",
      aiUsageDisclosure: "None",
      transactionReference: "432109876543",
      consentAccepted: true as const,
      participants: [
        {
          fullName: "Alice Security",
          email: "alice@example.com",
          phone: "9876543210",
          college: "IIT Bombay",
          githubUsername: "alicesec",
          role: "LEADER" as const,
          sortOrder: 0,
        },
      ],
    };

    assert(RegistrationSubmitSchema.safeParse(baseValid).success, "Accepts valid 10-digit Indian mobile, UTR, and consent");
    assert(
      !RegistrationSubmitSchema.safeParse({ ...baseValid, consentAccepted: false }).success,
      "Rejects submission without integrity consent acceptance"
    );
    assert(
      !RegistrationSubmitSchema.safeParse({ ...baseValid, transactionReference: "bad" }).success,
      "Rejects malformed or short UTR transaction reference"
    );
    assert(
      !RegistrationSubmitSchema.safeParse({
        ...baseValid,
        participants: [{ ...baseValid.participants[0], phone: "+15552345678" }],
      }).success,
      "Rejects non-Indian mobile numbers on registration"
    );
    assert(
      !RegistrationSubmitSchema.safeParse({
        ...baseValid,
        participants: [{ ...baseValid.participants[0], phone: "5123456789" }],
      }).success,
      "Rejects Indian mobile numbers not starting with 6-9"
    );
    assert(
      !RegistrationSubmitSchema.safeParse({ ...baseValid, teamName: "   " }).success,
      "Rejects whitespace-only team names"
    );

    const noProposalValid = {
      type: "SQUAD" as const,
      teamName: "Optional Proposal Team",
      transactionReference: "432109876543",
      consentAccepted: true as const,
      participants: baseValid.participants,
    };
    assert(
      RegistrationSubmitSchema.safeParse(noProposalValid).success,
      "Accepts registration without optional project fields or proposal file"
    );

    const emptyStringsValid = {
      ...noProposalValid,
      projectTitle: "",
      techStack: "   ",
      problemStatement: "",
      existingCodeDisclosure: "",
      aiUsageDisclosure: "",
    };
    assert(
      RegistrationSubmitSchema.safeParse(emptyStringsValid).success,
      "Normalizes omitted/blank optional project fields cleanly"
    );

    const missingLeaderGithub = RegistrationSubmitSchema.safeParse({
      ...noProposalValid,
      participants: [{ ...baseValid.participants[0], githubUsername: "" }],
    });
    assert(!missingLeaderGithub.success, "Rejects registration when Team Leader omits mandatory GitHub username");

    const optionalMemberNullGithub = RegistrationSubmitSchema.safeParse({
      ...noProposalValid,
      participants: [
        baseValid.participants[0],
        {
          fullName: "Member Two",
          email: "m2@example.com",
          phone: "9876543211",
          college: "IIT Delhi",
          githubUsername: null,
          role: "MEMBER" as const,
          sortOrder: 1,
        },
        {
          fullName: "Member Three",
          email: "m3@example.com",
          phone: "9876543212",
          college: "IIT Delhi",
          githubUsername: "",
          role: "MEMBER" as const,
          sortOrder: 2,
        },
      ],
    });
    assert(
      optionalMemberNullGithub.success &&
        optionalMemberNullGithub.data.participants[1].githubUsername === null &&
        optionalMemberNullGithub.data.participants[2].githubUsername === null,
      "Accepts squad members without GitHub handles (normalizes empty/null without placeholders)"
    );

    const dupMemberGithub = RegistrationSubmitSchema.safeParse({
      ...noProposalValid,
      participants: [
        baseValid.participants[0],
        {
          fullName: "Member Two",
          email: "m2@example.com",
          phone: "9876543211",
          college: "IIT Delhi",
          githubUsername: "ALICESEC",
          role: "MEMBER" as const,
          sortOrder: 1,
        },
      ],
    });
    assert(!dupMemberGithub.success, "Rejects duplicate non-null member GitHub username case-insensitively");
  }

  // SECTION 9: GitHub Search & Account Existence Helper Resilience
  console.log("\nSection 9: GitHub Search & Account Existence Helper Resilience");
  {
    const originalFetch = globalThis.fetch;
    try {
      // Short queries (< 3 chars) return empty without network call
      let shortFetchCalls = 0;
      globalThis.fetch = (async () => {
        shortFetchCalls++;
        return new Response("{}", { status: 200 });
      }) as typeof fetch;
      const shortRes1 = await searchGithubUsers("a");
      const shortRes2 = await searchGithubUsers("ab");
      assert(
        shortRes1.users.length === 0 &&
          shortRes2.users.length === 0 &&
          !shortRes2.degraded &&
          shortFetchCalls === 0,
        "Short (<3 char) GitHub queries return empty immediately without API calls"
      );

      // Search prioritizes exact login match
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            items: [
              { login: "octocat-pro", avatar_url: "https://avatars.githubusercontent.com/u/2", html_url: "https://github.com/octocat-pro" },
              { login: "OctoCat", avatar_url: "https://avatars.githubusercontent.com/u/1", name: "The Octocat", html_url: "https://github.com/OctoCat" },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;

      const searchRes = await searchGithubUsers("octocat");
      assert(
        searchRes.users[0]?.login === "OctoCat" && searchRes.users[0]?.name === "The Octocat",
        "GitHub search prioritizes exact username match and preserves profile name"
      );

      // Exact verify: 200 -> exists: true
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            login: "torvalds",
            avatar_url: "https://avatars.githubusercontent.com/u/1024025",
            name: "Linus Torvalds",
            html_url: "https://github.com/torvalds",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        )) as typeof fetch;
      const foundRes = await verifyGithubUserExists("torvalds");
      assert(foundRes.exists === true && foundRes.user?.login === "torvalds", "verifyGithubUserExists confirms existing GitHub user");

      // Exact verify: 404 -> exists: false
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ message: "Not Found" }), { status: 404 })) as typeof fetch;
      const missingRes = await verifyGithubUserExists("definitely-missing-user-xyz-9999");
      assert(missingRes.exists === false && !missingRes.degraded, "verifyGithubUserExists marks 404 as non-existent");

      // Network error -> exists: null, degraded: true
      globalThis.fetch = (async () => {
        throw new Error("Network unreachable");
      }) as typeof fetch;
      const netRes = await verifyGithubUserExists("network-error-check-user");
      assert(netRes.exists === null && netRes.degraded, "verifyGithubUserExists fails open on network failure");

      // Rate limit 403/429 -> triggers cooldown and fails open without repeated upstream calls
      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ message: "API rate limit exceeded" }), {
          status: 403,
          headers: { "retry-after": "60" },
        })) as typeof fetch;
      const rateRes = await verifyGithubUserExists("rate-limited-check-user");
      assert(rateRes.exists === null && rateRes.degraded && rateRes.rateLimited, "verifyGithubUserExists fails open on GitHub rate limit");

      let cooldownFetchCalls = 0;
      globalThis.fetch = (async () => {
        cooldownFetchCalls++;
        return new Response("{}", { status: 200 });
      }) as typeof fetch;
      const cooldownRes = await verifyGithubUserExists("cooldown-skipped-user");
      assert(
        cooldownRes.exists === null && cooldownRes.degraded && cooldownRes.rateLimited && cooldownFetchCalls === 0,
        "Rate-limit cooldown short-circuits follow-up GitHub API calls without hitting fetch"
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  }

  // SECTION 10: Referral Codes, Discount Coupons & Dynamic QR Asset Safety
  console.log("\nSection 10: Referral Codes, Discount Coupons & Dynamic QR Asset Safety");
  {
    assert(CouponCodeSchema.safeParse("FLAT40").success, "CouponCodeSchema accepts valid uppercase coupon codes");
    assert(!CouponCodeSchema.safeParse("ab").success, "CouponCodeSchema rejects short codes (< 3 chars)");
    assert(!CouponCodeSchema.safeParse("BAD CODE").success, "CouponCodeSchema rejects whitespace in coupon codes");

    assert(ReferralCodeSchema.safeParse("HLTCA482").success, "ReferralCodeSchema accepts non-serial HLTCA campus ambassador codes");
    assert(!ReferralCodeSchema.safeParse("CA 001").success, "ReferralCodeSchema rejects invalid referral code format");

    // Referral 10% discount math (₹200 -> ₹180)
    const refDisc = calculateReferralDiscountPaise(20000);
    assert(
      refDisc.discountPaise === 2000 && refDisc.finalPayablePaise === 18000,
      "Valid referral applies exact 10% discount (₹20 off ₹200 -> ₹180 payable)"
    );

    // Discount arithmetic (fixed flat ₹40 & percentage with cap)
    const fixedDisc = calculateCouponDiscountPaise(
      { discountType: "FIXED_PAISE", discountValue: 4000, maxDiscountPaise: null },
      20000
    );
    assert(
      fixedDisc.discountPaise === 4000 && fixedDisc.finalPayablePaise === 16000,
      "Fixed-paise coupon yields exact ₹40 discount (₹160 payable on ₹200)"
    );

    const pctDisc = calculateCouponDiscountPaise(
      { discountType: "PERCENTAGE", discountValue: 30, maxDiscountPaise: 4000 },
      20000
    );
    assert(
      pctDisc.discountPaise === 4000 && pctDisc.finalPayablePaise === 16000,
      "Percentage coupon enforces maxDiscountPaise ceiling"
    );

    const excessDisc = calculateCouponDiscountPaise(
      { discountType: "FIXED_PAISE", discountValue: 25000, maxDiscountPaise: null },
      20000
    );
    assert(
      excessDisc.discountPaise === 20000 && excessDisc.finalPayablePaise === 0,
      "Excessive fixed discount is capped at original fee"
    );

    const sirt20Disc = calculateCouponDiscountPaise(
      { discountType: "PERCENTAGE", discountValue: 20, maxDiscountPaise: null },
      20000
    );
    assert(
      sirt20Disc.discountPaise === 4000 &&
        sirt20Disc.finalPayablePaise === 16000 &&
        !couponRequiresActiveReferral("SIRT-20"),
      "SIRT-20 calculates 20% OFF (₹160 payable) and works without a referral"
    );

    const hlt10Disc = calculateCouponDiscountPaise(
      { discountType: "PERCENTAGE", discountValue: 10, maxDiscountPaise: null },
      20000
    );
    assert(
      hlt10Disc.discountPaise === 2000 &&
        hlt10Disc.finalPayablePaise === 18000 &&
        couponRequiresActiveReferral("hlt-10"),
      "HLT-10 calculates 10% OFF (₹180 payable) and requires an active ambassador referral"
    );

    // Dynamic QR asset resolution checks real files under public/images/
    const qr200 = resolvePaymentQrAsset(20000);
    assert(
      qr200.available && qr200.qrPath === "/images/payment-qr-200.png",
      "Default ₹200 registration resolves /images/payment-qr-200.png"
    );

    const qr180 = resolvePaymentQrAsset(18000);
    assert(
      qr180.available && qr180.qrPath === "/images/payment-qr-180.png",
      "Referral ₹180 discounted registration resolves /images/payment-qr-180.png"
    );

    const qr160 = resolvePaymentQrAsset(16000);
    assert(
      qr160.available && qr160.qrPath === "/images/payment-qr-160.png",
      "Coupon ₹160 discounted registration resolves /images/payment-qr-160.png"
    );

    const qr150 = resolvePaymentQrAsset(15000);
    assert(
      !qr150.available &&
        qr150.qrPath === null &&
        qr150.expectedAsset === "public/images/payment-qr-150.png",
      "Missing ₹150 QR asset is detected instead of silently returning ₹200 QR"
    );

    // Email XSS hardening for coupon/referral codes & referral-only vs coupon templates
    const couponAck = renderParticipantAckHtml({
      registrationNumber: "HLT-W26-TEST3",
      type: "SQUAD",
      teamName: "Discount Team",
      originalFeeFormatted: "₹200",
      discountFormatted: "₹40",
      feeFormatted: formatPaise(16000),
      couponCode: "<script>alert(1)</script>",
      referralCode: "<img src=x onerror=alert(1)>",
      leaderName: "Tester",
    });
    assert(
      !couponAck.html.includes("<script>") &&
        !couponAck.html.includes("<img src=x") &&
        couponAck.html.includes("₹160"),
      "Email template escapes coupon/referral codes and renders ₹160 payable fee"
    );

    const referralOnlyAck = renderParticipantAckHtml({
      registrationNumber: "HLT-W26-TEST4",
      type: "SQUAD",
      teamName: "Referral Only Team",
      originalFeeFormatted: "₹200",
      discountFormatted: "₹20",
      feeFormatted: formatPaise(18000),
      couponCode: null,
      referralCode: "HLTCA482",
      leaderName: "Referral Lead",
    });
    assert(
      referralOnlyAck.html.includes("Referral Discount (HLTCA482)") &&
        !referralOnlyAck.html.includes("Coupon ()") &&
        referralOnlyAck.html.includes("₹180"),
      "Referral-only acknowledgement email renders Referral Discount label cleanly without empty Coupon label"
    );
  }

  // SECTION 11: Turnstile Verification, Single Organiser Config & Zip-Bomb Safeguards
  console.log("\nSection 11: Turnstile Verification, Single Organiser Config & Zip-Bomb Safeguards");
  {
    const prevTurnstile = process.env.TURNSTILE_SECRET_KEY;
    const prevOrg = process.env.ORGANIZER_EMAIL;
    const prevOrgs = process.env.ORGANIZER_EMAILS;
    const prevOwner = process.env.OWNER_EMAIL;
    const prevAdminOrg = process.env.ADMIN_ORGANIZER_EMAIL;
    const originalFetch = globalThis.fetch;

    try {
      delete process.env.TURNSTILE_SECRET_KEY;
      const skippedRes = await verifyTurnstileToken(null, "127.0.0.1");
      assert(skippedRes.valid && skippedRes.skipped, "Turnstile verification skips cleanly when secret key is unconfigured");

      process.env.TURNSTILE_SECRET_KEY = "test-turnstile-secret";
      const missingRes = await verifyTurnstileToken("", "127.0.0.1");
      assert(!missingRes.valid && !missingRes.skipped, "Turnstile rejects missing token when secret key is configured");

      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: true }), { status: 200 })) as typeof fetch;
      const okRes = await verifyTurnstileToken("valid-token-xyz", "203.0.113.5");
      assert(okRes.valid && !okRes.skipped, "Turnstile accepts valid siteverify success response");

      globalThis.fetch = (async () =>
        new Response(JSON.stringify({ success: false }), { status: 200 })) as typeof fetch;
      const failRes = await verifyTurnstileToken("bad-token-xyz", "203.0.113.5");
      assert(!failRes.valid, "Turnstile rejects failed verification challenge");

      delete process.env.ORGANIZER_EMAIL;
      delete process.env.ORGANIZER_EMAILS;
      delete process.env.OWNER_EMAIL;
      delete process.env.ADMIN_ORGANIZER_EMAIL;
      const defaultOrgs = getOrganizerEmails();
      assert(
        defaultOrgs.length === 1 &&
          defaultOrgs[0] === "admin@hyperlearningtech.in" &&
          !defaultOrgs.includes("hyperlearningtech@gmail.com"),
        "Organizer recipients default strictly to single admin@hyperlearningtech.in"
      );

      process.env.OWNER_EMAIL = "hyperlearningtech@gmail.com";
      process.env.ORGANIZER_EMAIL = "hyperlearningtech@gmail.com";
      const filteredOrgs = getOrganizerEmails();
      assert(
        filteredOrgs.length === 1 &&
          filteredOrgs[0] === "admin@hyperlearningtech.in" &&
          !filteredOrgs.includes("hyperlearningtech@gmail.com"),
        "Legacy hyperlearningtech@gmail.com env fallback is excluded and routed strictly to admin@hyperlearningtech.in"
      );

      // Zip bomb / >2000 entries check in PPTX validation
      const bloatedZip = new JSZip();
      bloatedZip.file("[Content_Types].xml", "<Types></Types>");
      bloatedZip.folder("ppt/slides")?.file("slide1.xml", "<p:sld/>");
      for (let i = 0; i < 2005; i++) {
        bloatedZip.file(`junk/f${i}.txt`, "x");
      }
      const bloatedBuffer = Buffer.from(await bloatedZip.generateAsync({ type: "nodebuffer" }));
      const zipGuard = await validateProposalBuffer(bloatedBuffer);
      assert(
        !zipGuard.valid && /too many entries/i.test(zipGuard.error || ""),
        "PPTX validator rejects archives with >2000 zip entries"
      );

      // Arbitrary zip without ppt/slides (e.g. docx/generic zip renamed to .pptx) is rejected
      const forgedZip = new JSZip();
      forgedZip.folder("word")?.file("document.xml", "<w:document/>");
      const forgedBuffer = Buffer.from(await forgedZip.generateAsync({ type: "nodebuffer" }));
      const forgedGuard = await validateProposalBuffer(forgedBuffer);
      assert(!forgedGuard.valid, "PPTX validator rejects non-PPTX zip archive lacking ppt/slides");
    } finally {
      globalThis.fetch = originalFetch;
      if (prevTurnstile !== undefined) process.env.TURNSTILE_SECRET_KEY = prevTurnstile;
      else delete process.env.TURNSTILE_SECRET_KEY;
      if (prevOrg !== undefined) process.env.ORGANIZER_EMAIL = prevOrg;
      else delete process.env.ORGANIZER_EMAIL;
      if (prevOrgs !== undefined) process.env.ORGANIZER_EMAILS = prevOrgs;
      else delete process.env.ORGANIZER_EMAILS;
      if (prevOwner !== undefined) process.env.OWNER_EMAIL = prevOwner;
      else delete process.env.OWNER_EMAIL;
      if (prevAdminOrg !== undefined) process.env.ADMIN_ORGANIZER_EMAIL = prevAdminOrg;
      else delete process.env.ADMIN_ORGANIZER_EMAIL;
    }
  }

  // SECTION 12: Vercel Preview vs Production vs Local Dev Database Isolation
  console.log("\nSection 12: Vercel Preview vs Production vs Local Dev Database Isolation");
  {
    const envKeys = [
      "VERCEL_ENV",
      "NODE_ENV",
      "DATABASE_URL",
      "EXPECTED_DATABASE_HOST",
      "DEV_DATABASE_URL",
      "DEV_EXPECTED_DATABASE_HOST",
      "PROD_EXPECTED_DATABASE_HOST",
    ] as const;
    const saved = new Map<string, string | undefined>();
    for (const k of envKeys) {
      saved.set(k, process.env[k]);
    }

    try {
      // 1. Vercel Preview selects isolated DEV_DATABASE_URL even when DATABASE_URL points to production
      process.env.VERCEL_ENV = "preview";
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      process.env.DATABASE_URL = "postgresql://u:p@ep-prod-branch-pooler.us-east-2.aws.neon.tech/db";
      process.env.EXPECTED_DATABASE_HOST = "ep-prod-branch.us-east-2.aws.neon.tech";
      process.env.DEV_DATABASE_URL = "postgresql://u:p@ep-dev-branch-pooler.us-east-2.aws.neon.tech/db";
      process.env.DEV_EXPECTED_DATABASE_HOST = "ep-dev-branch.us-east-2.aws.neon.tech";
      process.env.PROD_EXPECTED_DATABASE_HOST = "ep-prod-branch.us-east-2.aws.neon.tech";

      assert(
        getPrismaRuntimeEnvironment() === "preview" &&
          getValidatedDatabaseUrl().includes("ep-dev-branch"),
        "Vercel Preview selects isolated DEV_DATABASE_URL over shared production DATABASE_URL"
      );

      // 2. Vercel Preview blocks connecting to production branch if DEV_DATABASE_URL is absent
      delete process.env.DEV_DATABASE_URL;
      delete process.env.DEV_EXPECTED_DATABASE_HOST;
      let previewBlockedProd = false;
      try {
        getValidatedDatabaseUrl();
      } catch (err: any) {
        previewBlockedProd = /isolation|production/i.test(err?.message || "");
      }
      assert(
        previewBlockedProd,
        "Vercel Preview refuses to connect when preview DB resolves to PROD_EXPECTED_DATABASE_HOST"
      );

      // 3. Vercel Preview does not fall back silently when preview URLs are missing
      delete process.env.DATABASE_URL;
      let previewMissingCaught = false;
      try {
        getValidatedDatabaseUrl();
      } catch {
        previewMissingCaught = true;
      }
      assert(previewMissingCaught, "Vercel Preview fails explicitly when no preview DB URL is set");

      // 4. Vercel Production uses DATABASE_URL + EXPECTED_DATABASE_HOST and ignores DEV_DATABASE_URL
      process.env.VERCEL_ENV = "production";
      process.env.DATABASE_URL = "postgresql://u:p@ep-prod-branch-pooler.us-east-2.aws.neon.tech/db";
      process.env.EXPECTED_DATABASE_HOST = "ep-prod-branch.us-east-2.aws.neon.tech";
      process.env.DEV_DATABASE_URL = "postgresql://u:p@ep-dev-branch-pooler.us-east-2.aws.neon.tech/db";
      assert(
        getPrismaRuntimeEnvironment() === "production" &&
          getValidatedDatabaseUrl().includes("ep-prod-branch"),
        "Vercel Production strictly uses production DATABASE_URL and ignores DEV_DATABASE_URL"
      );
    } finally {
      for (const k of envKeys) {
        const val = saved.get(k);
        if (val !== undefined) {
          (process.env as Record<string, string | undefined>)[k] = val;
        } else {
          delete (process.env as Record<string, string | undefined>)[k];
        }
      }
    }
  }

  // SECTION 13: Real-Time Availability Enumeration Protection, Preflight & Safe Cleanup Classification
  console.log("\nSection 13: Real-Time Availability Protection, Preflight & Safe Cleanup Classification");
  {
    const crossSiteAvail = new Request("https://hackathon.hyperlearningtech.in/api/registrations/check-availability", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    assert(!verifySameOriginRequest(crossSiteAvail).allowed, "Blocks cross-site requests to availability endpoint");

    const mismatchedOriginAvail = new Request("https://hackathon.hyperlearningtech.in/api/registrations/check-availability", {
      method: "POST",
      headers: {
        host: "hackathon.hyperlearningtech.in",
        origin: "https://bot-enumerator.invalid",
      },
    });
    assert(!verifySameOriginRequest(mismatchedOriginAvail).allowed, "Blocks Origin/Host mismatch on availability & preflight endpoints");

    const sameOriginAvail = new Request("https://hackathon.hyperlearningtech.in/api/registrations/check-availability", {
      method: "POST",
      headers: {
        host: "hackathon.hyperlearningtech.in",
        origin: "https://hackathon.hyperlearningtech.in",
        "sec-fetch-site": "same-origin",
      },
    });
    assert(verifySameOriginRequest(sameOriginAvail).allowed, "Allows same-origin browser requests to availability & preflight endpoints");

    assert(
      !RegistrationAvailabilitySchema.safeParse({}).success &&
        RegistrationAvailabilitySchema.safeParse({ email: "user@example.com" }).success,
      "RegistrationAvailabilitySchema rejects empty requests and accepts valid identifier checks"
    );

    assert(
      RegistrationPreflightSchema.safeParse({
        type: "SQUAD",
        teamName: "Preflight Squad",
        participants: [
          {
            fullName: "Lead User",
            email: "lead@example.com",
            phone: "9876543210",
            college: "NIT Surathkal",
            githubUsername: "leaduser",
            role: "LEADER",
            sortOrder: 0,
          },
          {
            fullName: "Member Two",
            email: "m2@example.com",
            phone: "9876543211",
            college: "NIT Surathkal",
            githubUsername: null,
            role: "MEMBER",
            sortOrder: 1,
          },
        ],
      }).success,
      "RegistrationPreflightSchema validates leader + partial optional member details before payment"
    );

    assert(
      !RegistrationPreflightSchema.safeParse({
        type: "SQUAD",
        teamName: "Dup Preflight",
        participants: [
          {
            fullName: "Lead User",
            email: "dup@example.com",
            phone: "9876543210",
            college: "NIT",
            githubUsername: "leaduser",
            role: "LEADER",
            sortOrder: 0,
          },
          {
            fullName: "Member Two",
            email: "DUP@example.com",
            phone: "9876543211",
            college: "NIT",
            githubUsername: null,
            role: "MEMBER",
            sortOrder: 1,
          },
        ],
      }).success,
      "RegistrationPreflightSchema catches intra-squad duplicate email case-insensitively"
    );

    const mockRegs = [
      {
        id: "t1",
        registrationNumber: "HLT-TST-9991",
        teamName: "Test Team",
        status: "SUBMITTED",
        couponId: null,
        couponCode: null,
        ambassadorId: null,
        idempotencyKey: null,
        createdAt: new Date(),
        participants: [{ email: "lead@example.com", fullName: "Test Lead" }],
        payment: null,
        proposalFile: null,
        emailOutbox: [],
        commission: null,
      },
      {
        id: "g1",
        registrationNumber: "HLT-W26-REAL1",
        teamName: "Real Hackers",
        status: "CONFIRMED",
        couponId: null,
        couponCode: null,
        ambassadorId: null,
        idempotencyKey: "sub_real_123456",
        createdAt: new Date(),
        participants: [{ email: "real.participant@gmail.com", fullName: "Real Builder" }],
        payment: null,
        proposalFile: null,
        emailOutbox: [],
        commission: null,
      },
    ];
    const classified = classifyRegistrationsForCleanup(mockRegs);
    assert(
      classified.approvedTestRegistrations.map((r) => r.id).join(",") === "t1" &&
        classified.genuineRegistrations.map((r) => r.id).join(",") === "g1",
      "Safe cleanup classifier separates synthetic test registrations from genuine participants"
    );

    assert(
      isRealSentQuotaEmail({ id: "e1", status: "SENT", emailType: "PARTICIPANT_ACK", providerMessageId: "re_12345" }) &&
        !isRealSentQuotaEmail({ id: "e2", status: "SENT", emailType: "PARTICIPANT_ACK", providerMessageId: "mock_12345" }) &&
        !isRealSentQuotaEmail({ id: "e3", status: "PENDING", emailType: "OWNER_NOTICE", providerMessageId: null }),
      "Cleanup quota guard preserves real SENT Resend records while targeting mock/unsent test email jobs"
    );
  }

  // SECTION 14: Instant Campus Ambassador Activation Security & Templates
  console.log("\nSection 14: Instant Campus Ambassador Activation Security & Templates");
  {
    const codes = Array.from({ length: 10 }, () => generateAmbassadorReferralCode());
    assert(
      codes.every(
        (c) =>
          /^HLTCA[A-Z0-9]{4,}$/.test(c) &&
          !c.startsWith("HLTCA-APP-") &&
          ReferralCodeSchema.safeParse(c).success
      ),
      "generateAmbassadorReferralCode produces valid HLTCA referral codes (never HLTCA-APP-*)"
    );

    const shareUrl = buildAmbassadorRegistrationUrl(codes[0]);
    assert(
      shareUrl.startsWith("https://hackathon.hyperlearningtech.in/register?ref="),
      "buildAmbassadorRegistrationUrl formats personalised participant registration URL cleanly"
    );

    assert(
      AmbassadorApplySchema.safeParse({
        fullName: "Neha Kulkarni",
        email: "neha@example.com",
        whatsapp: "+91 98765 43210",
        background: "College / University Student",
        organization: "COEP Pune",
        consent: true,
      }).success &&
        !AmbassadorApplySchema.safeParse({
          fullName: "Neha Kulkarni",
          email: "neha@example.com",
          whatsapp: "+91 98765 43210",
          background: "College / University Student",
          organization: "",
          consent: true,
        }).success &&
        AmbassadorApplySchema.safeParse({
          fullName: "Neha Kulkarni",
          email: "neha@example.com",
          whatsapp: "9876543210",
          background: "Other",
          organization: "",
          consent: true,
        }).success,
      "AmbassadorApplySchema enforces organization for students and allows optional organization for Other"
    );

    assert(
      isSelfReferralParticipant(
        { email: "amb@example.com", normalizedWhatsapp: "+919876543210" },
        ["AMB@example.com"],
        ["+919999999999"]
      ) &&
        isSelfReferralParticipant(
          { email: "amb@example.com", normalizedWhatsapp: "+919876543210" },
          ["other@example.com"],
          ["9876543210"]
        ) &&
        !isSelfReferralParticipant(
          { email: "amb@example.com", normalizedWhatsapp: "+919876543210" },
          ["participant@example.com"],
          ["+919811111111"]
        ),
      "isSelfReferralParticipant detects email and normalized WhatsApp self-referrals accurately"
    );

    const xssPayload = '<script>alert("xss")</script>';
    const welcomeMail = renderAmbassadorWelcomeHtml({
      ambassadorName: xssPayload,
      referralCode: "HLTCA7K9M",
      registrationUrl: "https://hackathon.hyperlearningtech.in/register?ref=HLTCA7K9M",
    });
    assert(
      !welcomeMail.html.includes("<script>") &&
        welcomeMail.html.includes("HLTCA7K9M") &&
        welcomeMail.html.includes("https://hackathon.hyperlearningtech.in/register?ref=HLTCA7K9M") &&
        !welcomeMail.html.includes("commission") &&
        welcomeMail.html.includes(EMAIL_BRAND_ASSETS.bannerUrl) &&
        welcomeMail.html.includes(COMMUNITY_LINKS.whatsapp) &&
        welcomeMail.html.includes(COMMUNITY_LINKS.instagram) &&
        welcomeMail.html.includes(COMMUNITY_LINKS.linkedin) &&
        welcomeMail.html.includes('href="https://x.com/HLTechOfficial"') &&
        !welcomeMail.html.includes('href="#"'),
      "renderAmbassadorWelcomeHtml escapes XSS payloads, uses hosted banner/community footer, enables official X link, and hides private commission terms"
    );

    // 0. Official sender & Reply-To defaults (and no legacy registrations@mail / ramoo@hyperlearning.tech)
    const prevEmailFrom = process.env.EMAIL_FROM;
    const prevReplyTo = process.env.EMAIL_REPLY_TO;
    try {
      delete process.env.EMAIL_FROM;
      delete process.env.EMAIL_REPLY_TO;
      assert(
        getSenderEmail() === "HyperLearningTech <admin@hyperlearningtech.in>" &&
          getReplyToEmail() === "admin@hyperlearningtech.in" &&
          !getSenderEmail().includes("registrations@mail.hyperlearningtech.in"),
        "Default EMAIL_FROM and Reply-To point cleanly to admin@hyperlearningtech.in"
      );
    } finally {
      if (prevEmailFrom !== undefined) process.env.EMAIL_FROM = prevEmailFrom;
      else delete process.env.EMAIL_FROM;
      if (prevReplyTo !== undefined) process.env.EMAIL_REPLY_TO = prevReplyTo;
      else delete process.env.EMAIL_REPLY_TO;
    }

    // Email Security, All 5 Templates, Fallback Chain, Header Injection & Unstop Removal Tests
    console.log("\nSection 16: Transactional Email Security, Banner & 5-Template Verification");

    // 1. Ordered admin recipient fallback chain exact sequence & env override
    const prevFallbackEnv = process.env.ADMIN_FALLBACK_EMAILS;
    try {
      delete process.env.ADMIN_FALLBACK_EMAILS;
      const chain = getAdminFallbackChain();
      assert(
        chain.length === 5 &&
          chain[0] === "admin@hyperlearningtech.in" &&
          chain[1] === "hyperlearningtech@gmail.com" &&
          chain[2] === "singhshivraj89969@gmail.com" &&
          chain[3] === "mohannitin494@gmail.com" &&
          chain[4] === "ramookachhee@gmail.com",
        "getAdminFallbackChain preserves exact 5-tier priority order starting with admin@hyperlearningtech.in"
      );

      process.env.ADMIN_FALLBACK_EMAILS = "backup1@example.com, invalid-addr, backup2@example.org";
      const customChain = getAdminFallbackChain();
      assert(
        customChain[0] === "admin@hyperlearningtech.in" &&
          customChain[1] === "backup1@example.com" &&
          customChain[2] === "backup2@example.org" &&
          customChain.length === 3,
        "ADMIN_FALLBACK_EMAILS keeps primary admin first and filters malformed addresses"
      );
    } finally {
      if (prevFallbackEnv !== undefined) process.env.ADMIN_FALLBACK_EMAILS = prevFallbackEnv;
      else delete process.env.ADMIN_FALLBACK_EMAILS;
    }

    // 2. Email Header Injection & Strict Address Validation
    assert(
      validateStrictEmailAddress("user@example.com") === "user@example.com" &&
        validateStrictEmailAddress("bad@example.com\r\nBcc: evil@example.com") === null &&
        validateStrictEmailAddress("Name <user@example.com>") === null &&
        sanitizeHeaderText("Hello\r\nBcc: evil@attacker.com") === "Hello Bcc: evil@attacker.com",
      "Email header sanitization blocks CRLF/newline header injection"
    );

    const crlfSendResult = await sendViaGmailSmtp({
      to: "user@example.com\r\nBcc: attacker@evil.com",
      subject: "Test",
      html: "<p>Hi</p>",
      text: "Hi",
    });
    assert(
      !crlfSendResult.ok && crlfSendResult.isRecipientFailure,
      "sendViaGmailSmtp rejects CRLF injection in recipient header before transport"
    );

    // 3. Pricing variants (₹200, ₹180, ₹160), proposal uploaded/missing, XSS escaping & Unstop removal
    const ack160WithProposal = renderParticipantAckHtml({
      registrationNumber: "HLT-TEST-0160",
      type: "SQUAD",
      teamName: 'Team <img src=x onerror="alert(1)"> Alpha',
      leaderName: "Riya <script>alert(1)</script> Verma",
      feeFormatted: "₹160",
      originalFeeFormatted: "₹200",
      discountFormatted: "₹40",
      couponCode: "SIRT-20",
      referralCode: "HLTCA7K9M",
      transactionReference: "432109876543",
      proposalUploaded: true,
      proposalFileName: "architecture-v1.pdf",
    });
    const ack180NoProposal = renderParticipantAckHtml({
      registrationNumber: "HLT-TEST-0180",
      type: "SOLO",
      teamName: null,
      leaderName: "Karan Mehta",
      feeFormatted: "₹180",
      originalFeeFormatted: "₹200",
      discountFormatted: "₹20",
      referralCode: "HLTCA7K9M",
      transactionReference: "512345678901",
      proposalUploaded: false,
      proposalFileName: null,
    });
    const confirmed200 = renderSpotConfirmedHtml({
      registrationNumber: "HLT-TEST-0200",
      type: "SQUAD",
      teamName: "ByteBuilders",
      leaderName: "Ananya Rao",
      feeFormatted: "₹200",
      transactionReference: "612345678902",
    });
    const adminPartFull = renderOwnerNotificationHtml({
      registrationNumber: "HLT-TEST-0160",
      type: "SQUAD",
      teamName: "ByteBuilders",
      feeFormatted: "₹160",
      originalFeeFormatted: "₹200",
      discountFormatted: "₹40",
      couponCode: "SIRT-20",
      referralCode: "HLTCA7K9M",
      submittedAt: "2026-11-30T00:00:00.000Z",
      transactionReference: "432109876543",
      proposalFileName: "architecture-v1.pdf",
      participants: [
        {
          fullName: "Ananya Rao",
          email: "ananya.secret@example.com",
          phone: "+919876543210",
          college: "NIT Bhopal",
          githubUsername: "ananyarao",
          role: "LEADER",
        },
      ],
      adminUrl: "https://evil.attacker.example/steal",
    });
    const adminPartMinimized = renderOwnerNotificationHtml(
      {
        registrationNumber: "HLT-TEST-0160",
        type: "SQUAD",
        teamName: "ByteBuilders",
        feeFormatted: "₹160",
        originalFeeFormatted: "₹200",
        discountFormatted: "₹40",
        couponCode: "SIRT-20",
        submittedAt: "2026-11-30T00:00:00.000Z",
        transactionReference: "432109876543",
        proposalFileName: "architecture-v1.pdf",
        participants: [
          {
            fullName: "Ananya Rao",
            email: "ananya.secret@example.com",
            phone: "+919876543210",
            college: "NIT Bhopal",
            role: "LEADER",
          },
        ],
        adminUrl: "https://hackathon.hyperlearningtech.in/admin/registrations",
      },
      { minimized: true }
    );
    const adminAmbFull = renderAmbassadorNoticeHtml({
      ambassadorName: "Devika <script>x()</script> Joshi",
      email: "devika@example.com",
      whatsapp: "+919800011223",
      organization: "IIT Indore",
      background: "College / University Student",
      referralCode: "HLTCA9X2Q",
      registrationUrl: "https://malicious.site/phish",
      activatedAt: "2026-11-30T00:00:00.000Z",
      adminUrl: "https://hackathon.hyperlearningtech.in/admin/ambassadors",
    });
    const adminAmbMinimized = renderAmbassadorNoticeHtml(
      {
        ambassadorName: "Devika Joshi",
        email: "devika.private@example.com",
        whatsapp: "+919800011223",
        organization: "IIT Indore",
        referralCode: "HLTCA9X2Q",
        activatedAt: "2026-11-30T00:00:00.000Z",
      },
      { minimized: true }
    );

    const allRendered = [
      ack160WithProposal,
      ack180NoProposal,
      confirmed200,
      welcomeMail,
      adminPartFull,
      adminAmbFull,
    ];
    const allCleanOfUnstop = allRendered.every(
      (m) =>
        !/unstop|poweredby|unstoplogo|15,000|₹15000/i.test(m.html) &&
        m.html.includes('https://hackathon.hyperlearningtech.in/email/hackathon-banner.png') &&
        m.html.includes('width="600" height="174"') &&
        m.html.includes('bgcolor="#FFFFFF"') &&
        !m.html.includes("<script>") &&
        m.text.length > 80
    );
    assert(
      allCleanOfUnstop,
      "All 5 email templates include official 600x174 CDN banner, high-contrast ivory layout, plain text & zero Unstop/outdated ₹15,000 branding"
    );

    assert(
      ack160WithProposal.html.includes("₹160") &&
        ack160WithProposal.html.includes("SIRT-20") &&
        ack160WithProposal.html.includes("HLTCA7K9M") &&
        ack160WithProposal.html.includes("architecture-v1.pdf") &&
        ack160WithProposal.html.includes("Payment Verification Pending") &&
        ack160WithProposal.html.includes("Unverified") &&
        ack180NoProposal.html.includes("₹180") &&
        ack180NoProposal.html.includes("Not uploaded (Optional)") &&
        confirmed200.html.includes("₹200") &&
        confirmed200.html.includes("CONFIRMED") &&
        confirmed200.html.includes("https://hackathon.hyperlearningtech.in/rules"),
      "Participant templates render ₹200/₹180/₹160 amounts, proposal states, unverified pre-confirmation warning & verified rulebook CTA"
    );

    assert(
      adminPartFull.html.includes("IST") &&
        adminPartFull.html.includes("ananya.secret@example.com") &&
        !adminPartFull.html.includes("evil.attacker.example") &&
        adminPartMinimized.html.includes("****6543") &&
        !adminPartMinimized.html.includes("ananya.secret@example.com") &&
        !adminPartMinimized.html.includes("+919876543210") &&
        adminAmbFull.html.includes("IST") &&
        !adminAmbFull.html.includes("malicious.site") &&
        adminAmbFull.html.includes("https://hackathon.hyperlearningtech.in/register?ref=HLTCA9X2Q") &&
        !adminAmbMinimized.html.includes("devika.private@example.com") &&
        !adminAmbMinimized.html.includes("+919800011223"),
      "Admin templates format IST timestamps, enforce trusted origin URLs, and strip sensitive PII in fallback notices"
    );

    const quotaErr = classifyProviderError("Daily quota limit exceeded", 429);
    const ambigErr = classifyProviderError("ETIMEDOUT reading gateway response", 504);
    const rcptErr = classifyProviderError("550 Mailbox unavailable / user unknown recipient rejected", 422);
    assert(
      quotaErr.isQuotaError &&
        !quotaErr.isAmbiguous &&
        ambigErr.isAmbiguous &&
        !ambigErr.isRecipientFailure &&
        rcptErr.isRecipientFailure &&
        !rcptErr.isAmbiguous,
      "Provider error classifier separates quota limits, ambiguous timeouts, and definitive recipient bounces"
    );

    assert(
      formatTimestampIst("2026-11-30T00:00:00.000Z").endsWith("IST"),
      "IST timestamp formatter outputs Asia/Kolkata IST strings"
    );

    // Section 17: Problem Statement Catalogue Integrity, Static Safety & Client Filter Logic
    console.log("\nSection 17: Static Problem Statements Catalogue & Security");
    {
      const trackIds = ["CA", "WM", "EI", "WEB", "APP", "AG", "AUT", "FIN", "SEC", "HC", "OPEN"];
      const countsMatch =
        problemCatalogue.problems.length === 55 &&
        problemCatalogue.tracks.length === 11 &&
        problemCatalogue.sources.length === 41 &&
        problemCatalogue.participantGuide.length === 7 &&
        problemCatalogue.problems.every((p, idx) => p.serial === idx + 1) &&
        trackIds.every((tid) => problemCatalogue.problems.filter((p) => p.trackId === tid).length === 5);

      const sustAwards = problemCatalogue.tracks.filter((t) => t.group === "Sustainability");
      const sustSum = sustAwards.reduce((acc, t) => acc + (t.awardInr || 0), 0);
      assert(
        countsMatch &&
          sustAwards.length === 3 &&
          sustSum === 2097 &&
          problemCatalogue.sustainabilityAwardTotalInr === 2097,
        "Catalogue preserves 55 problems, 11 tracks (5 each), serials 01-55, 41 sources, 7 guidelines, and ₹2,097 sustainability awards"
      );

      assert(
        getSafeExternalUrl("https://www.pib.gov.in/index") === "https://www.pib.gov.in/index" &&
          getSafeExternalUrl("javascript:alert(1)") === null &&
          getSafeExternalUrl("data:text/html,<script>") === null &&
          getSafeExternalUrl("/relative-path") === null,
        "getSafeExternalUrl enforces http/https protocols and blocks XSS URI schemes"
      );

      const pdfAbsPath = resolve(process.cwd(), "public/documents/problem-statements.pdf");
      const pdfBytes = existsSync(pdfAbsPath) ? readFileSync(pdfAbsPath) : Buffer.alloc(0);
      assert(
        pdfBytes.length > 50000 &&
          pdfBytes.subarray(0, 5).toString("ascii") === "%PDF-" &&
          PDF_DOWNLOAD_FILENAME === "HyperLearningTech_Winter_Hackathon_2026_Problem_Statements.pdf",
        "Official static catalogue PDF exists at public/documents/problem-statements.pdf with valid PDF signature"
      );

      const pageCode = readFileSync(
        resolve(process.cwd(), "src/app/(public)/problem-statements/page.tsx"),
        "utf8"
      );
      const clientCode = readFileSync(
        resolve(process.cwd(), "src/components/problem-statements/ProblemCatalogueClient.tsx"),
        "utf8"
      );
      assert(
        !/dangerouslySetInnerHTML|prisma|@\/lib\/prisma|cookies\(|headers\(|force-dynamic|<select\b/i.test(
          pageCode + clientCode
        ) &&
          clientCode.includes("LuxurySelectDropdown") &&
          !clientCode.includes("Sort: Problem ID Ascending"),
        "Problem Statements page & client use accessible custom dropdowns without native selects, DB imports, dynamic request APIs, or dangerouslySetInnerHTML"
      );

      const p1 = problemCatalogue.problems[0]; // HLT-CA-01: heatwave workers weather shift planning
      assert(
        matchesProblemSearch(p1, "HLT-CA-01") &&
          matchesProblemSearch(p1, "ca-01") &&
          matchesProblemSearch(p1, "01") &&
          matchesProblemSearch(p1, "heatwave workers") &&
          !matchesProblemSearch(p1, "medical thresholds"),
        "Search matches exact/partial IDs and multi-keyword title/keywords only, excluding body prose"
      );

      const sustOnly = filterAndSortProblems(problemCatalogue.problems, problemCatalogue.tracks, {
        searchQuery: "",
        trackFilter: "SUSTAINABILITY",
        difficultyFilter: "ALL",
        sortMode: "id-asc",
      });
      const openOnly = filterAndSortProblems(problemCatalogue.problems, problemCatalogue.tracks, {
        searchQuery: "",
        trackFilter: "OPEN_ELECTIVES",
        difficultyFilter: "ALL",
        sortMode: "id-asc",
      });
      const easyToHard = filterAndSortProblems(problemCatalogue.problems, problemCatalogue.tracks, {
        searchQuery: "",
        trackFilter: "ALL",
        difficultyFilter: "ALL",
        sortMode: "easy-hard",
      });
      const partial09 = filterAndSortProblems(problemCatalogue.problems, problemCatalogue.tracks, {
        searchQuery: "09",
        trackFilter: "WM",
        difficultyFilter: "ALL",
        sortMode: "id-asc",
      });
      const idDesc = filterAndSortProblems(problemCatalogue.problems, problemCatalogue.tracks, {
        searchQuery: "",
        trackFilter: "ALL",
        difficultyFilter: "Hard",
        sortMode: "id-desc",
      });
      assert(
        sustOnly.length === 15 &&
          openOnly.length === 40 &&
          partial09.length === 1 &&
          partial09[0].id === "HLT-WM-09" &&
          easyToHard[0].difficulty === "Easy" &&
          easyToHard[easyToHard.length - 1].difficulty === "Hard" &&
          idDesc.every((p, idx) => p.difficulty === "Hard" && (idx === 0 || idDesc[idx - 1].serial > p.serial)),
        "Combined track group filters, difficulty filters, partial ID filter, and stable serial tie-break sorting behave accurately"
      );
    }

    // Section 18: Our Special Teams Integrity, Non-Duplication & Link Security
    console.log("\nSection 18: Our Special Teams Integrity & Security");
    {
      const coreNames = CORE_TEAM_MEMBERS.map((m) => m.name);
      const contribNames = SPECIAL_CONTRIBUTORS.map((m) => m.name);
      const allTeamNames = [...coreNames, ...contribNames];

      assert(
        JUDGES.length === 3 &&
          JUDGES.every((j) => j.name === "Revealing Soon" && j.status === "upcoming") &&
          CORE_TEAM_MEMBERS.length === 3 &&
          coreNames.includes("Shalini Ade") &&
          coreNames.includes("Rayush Bisen") &&
          coreNames.includes("Pragati Khare") &&
          SPECIAL_CONTRIBUTORS.length === 3 &&
          contribNames.includes("Darshan Sharma") &&
          contribNames.includes("Rohit Yadav") &&
          contribNames.includes("Mohit Baghel"),
        "Special Teams collections define exact 3 upcoming judges, 3 core members, and 3 special contributors"
      );

      assert(
        !allTeamNames.some((n) => /shiv\s+raj\s+singh|nitin\s+mohan|ramoo\s+kachhee/i.test(n)) &&
          existsSync(resolve(process.cwd(), "public/team/shiv.webp")) &&
          existsSync(resolve(process.cwd(), "public/team/nitin.webp")) &&
          existsSync(resolve(process.cwd(), "public/team/ramoo.webp")),
        "Existing Founder & Creators (Shiv, Nitin, Ramoo) and their .webp assets remain untouched and non-duplicated"
      );

      const allWithImages = [...JUDGES, ...CORE_TEAM_MEMBERS, ...SPECIAL_CONTRIBUTORS].filter(
        (entry) => Boolean(entry.image)
      );
      const noBrokenImages = allWithImages.every((entry) =>
        existsSync(resolve(process.cwd(), "public", entry.image!.replace(/^\/+/, "")))
      );
      assert(
        noBrokenImages,
        "Special Teams data never emits missing or broken image paths when WebP files are unavailable"
      );

      const pragati = CORE_TEAM_MEMBERS.find((m) => m.id === "pragati-khare");
      const rayush = CORE_TEAM_MEMBERS.find((m) => m.id === "rayush-bisen");
      const darshan = SPECIAL_CONTRIBUTORS.find((m) => m.id === "darshan-sharma");
      const rohit = SPECIAL_CONTRIBUTORS.find((m) => m.id === "rohit-yadav");
      const mohit = SPECIAL_CONTRIBUTORS.find((m) => m.id === "mohit-baghel");
      assert(
        pragati?.instagramHandle === "_pragati_khare" &&
          !pragati.socialLinks?.instagram &&
          rayush?.socialLinks?.instagram === "https://www.instagram.com/rayush_bisen_005/" &&
          !darshan?.socialLinks &&
          rohit?.socialLinks?.instagram === "https://www.instagram.com/rohit__yadav__1213/" &&
          mohit?.socialLinks?.instagram === "https://www.instagram.com/mohit_b__/",
        "Verified Instagram links are configured for Rayush, Rohit, and Mohit while Pragati keeps text handle and Darshan omits empty links"
      );

      assert(
        getSafeSocialHref("linkedin", "https://www.linkedin.com/in/shaliniade/") !== null &&
          getSafeSocialHref("email", "adeshalini8@gmail.com") === "mailto:adeshalini8@gmail.com" &&
          getSafeSocialHref("website", "javascript:alert(1)") === null &&
          getSafeSocialHref("email", "bad@example.com\r\nBcc:evil@x.com") === null,
        "getSafeSocialHref enforces https/mailto allowlists and blocks script/CRLF header injection"
      );

      const reordered = sortByDisplayOrder([
        { id: "b", displayOrder: 2 },
        { id: "a", displayOrder: 1 },
      ]);
      assert(
        reordered[0].id === "a" && reordered[1].id === "b",
        "sortByDisplayOrder enables data-driven team ordering without layout edits"
      );
    }
  }

  console.log("\n=======================================================");
  console.log(`  Security Test Results: ${passed} Passed, ${failed} Failed`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runSecurityTests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
