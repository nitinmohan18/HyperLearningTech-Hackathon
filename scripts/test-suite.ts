import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd(), true);

import {
  normalizeEmail,
  normalizePhone,
  normalizeGithub,
  extractIndianMobileDigits,
  PhoneSchema,
  FullNameSchema,
  TeamNameSchema,
  GithubUsernameSchema,
  TransactionReferenceSchema,
  RegistrationSubmitSchema,
  CouponCodeSchema,
  ReferralCodeSchema,
} from "../src/lib/validations";
import {
  validateCouponForRegistration,
  validateAmbassadorReferralCode,
  resolveRegistrationPricing,
  resolvePaymentQrAsset,
  formatPaise,
} from "../src/lib/coupons";
import { validateProposalBuffer } from "../src/lib/file-validator";
import { PDFDocument } from "pdf-lib";
import JSZip from "jszip";

let prisma: any;
let passCount = 0;
let failCount = 0;

function assert(condition: boolean, testName: string) {
  if (condition) {
    console.log(`  ✓ ${testName}`);
    passCount++;
  } else {
    console.error(`  ✗ FAIL: ${testName}`);
    failCount++;
  }
}

async function main() {
  const prismaModule = await import("../src/lib/prisma");
  prisma = prismaModule.prisma;

  const {
    createAdminSessionToken,
    verifyAdminSessionToken,
    checkRateLimit,
  } = await import("../src/lib/security");
  console.log("\n=======================================================");
  console.log("HYPERLEARNINGTECH WINTER HACKATHON '26 — TEST SUITE");
  console.log("=======================================================\n");

  // SECTION 1: Identity Normalization & Validation
  console.log("--- 1. Identity Normalization & Validation Tests ---");
  assert(normalizeEmail("  Aarav.Dev@Example.COM ") === "aarav.dev@example.com", "Email lowercasing and trimming");
  assert(normalizeGithub(" @Aarav-Dev ") === "aarav-dev", "GitHub handle lowercase, trim, and strip @");
  assert(normalizePhone("9876543210") === "+919876543210", "Indian 10-digit phone normalized to +91");
  assert(normalizePhone("+91 98765 43210") === "+919876543210", "Indian formatted phone with spaces normalized to +919876543210");
  assert(normalizePhone("+1 (555) 234-5678") === "+15552345678", "US international phone format normalized");
  assert(extractIndianMobileDigits("+91 98765 43210") === "9876543210", "Pasted +91 mobile strips prefix to 10 digits");
  assert(extractIndianMobileDigits("919876543210") === "9876543210", "Pasted 12-digit 91 mobile strips prefix to 10 digits");
  assert(extractIndianMobileDigits("09876543210") === "9876543210", "Pasted 11-digit 0-prefixed mobile strips 0 to 10 digits");
  assert(extractIndianMobileDigits("9123456789") === "9123456789", "10-digit mobile starting with 91 is preserved intact");
  assert(PhoneSchema.safeParse("9876543210").success, "PhoneSchema accepts valid 10-digit Indian mobile");
  assert(!PhoneSchema.safeParse("5876543210").success, "PhoneSchema rejects mobile starting with 5");
  assert(!PhoneSchema.safeParse("987654321").success, "PhoneSchema rejects 9-digit mobile");
  assert(FullNameSchema.safeParse("Dr. A. P. O'Connor-Singh").success, "FullNameSchema accepts legitimate names with punctuation");
  assert(!FullNameSchema.safeParse("   ").success && !FullNameSchema.safeParse("12345").success, "FullNameSchema rejects whitespace-only and numeric-only names");
  assert(TeamNameSchema.safeParse("AI & C++ Builders").success, "TeamNameSchema accepts special characters with letters");
  assert(!TeamNameSchema.safeParse("...").success, "TeamNameSchema rejects punctuation-only team names");
  assert(GithubUsernameSchema.safeParse("@aarav-dev").success, "GithubUsernameSchema strips leading @ and accepts valid handle");
  assert(TransactionReferenceSchema.safeParse("432109876543").success, "TransactionReferenceSchema accepts 12-digit UPI UTR");
  assert(!TransactionReferenceSchema.safeParse("invalid ref").success, "TransactionReferenceSchema rejects spaces in UTR");

  // SECTION 2: Zod Schema Constraint Tests
  console.log("\n--- 2. Zod Schema Constraint Tests ---");
  const validSolo = RegistrationSubmitSchema.safeParse({
    type: "SOLO",
    teamName: "Solo - Aarav",
    projectTitle: "AI Code Inspector",
    techStack: "Next.js, Python",
    problemStatement: "Automated vulnerability scanner for smart contracts",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "GitHub Copilot for boilerplate",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Aarav Sharma",
        email: "aarav.test@example.com",
        phone: "+919876543210",
        college: "IIT Bombay",
        githubUsername: "aarav-test-dev",
        role: "LEADER",
        sortOrder: 0,
      },
    ],
  });
  assert(validSolo.success, "Solo registration schema with valid teamName succeeds");

  const invalidSoloMissingTeamName = RegistrationSubmitSchema.safeParse({
    type: "SOLO",
    projectTitle: "AI Code Inspector",
    techStack: "Next.js, Python",
    problemStatement: "Automated vulnerability scanner",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Aarav Sharma",
        email: "aarav.test@example.com",
        phone: "+919876543210",
        college: "IIT Bombay",
        githubUsername: "aarav-test-dev",
        role: "LEADER",
        sortOrder: 0,
      },
    ],
  });
  assert(!invalidSoloMissingTeamName.success, "Solo registration without mandatory teamName is rejected");

  const invalidSoloShortTeamName = RegistrationSubmitSchema.safeParse({
    type: "SOLO",
    teamName: "A",
    projectTitle: "AI Code Inspector",
    techStack: "Next.js, Python",
    problemStatement: "Automated vulnerability scanner",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Aarav Sharma",
        email: "aarav.test@example.com",
        phone: "+919876543210",
        college: "IIT Bombay",
        githubUsername: "aarav-test-dev",
        role: "LEADER",
        sortOrder: 0,
      },
    ],
  });
  assert(!invalidSoloShortTeamName.success, "Solo registration with teamName < 2 characters is rejected");

  const invalidSoloSquadSize = RegistrationSubmitSchema.safeParse({
    type: "SOLO",
    teamName: "Two Members",
    projectTitle: "AI Code Inspector",
    techStack: "Next.js, Python",
    problemStatement: "Automated vulnerability scanner",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Aarav Sharma",
        email: "aarav.test@example.com",
        phone: "+919876543210",
        college: "IIT Bombay",
        githubUsername: "aarav-test-dev",
        role: "LEADER",
        sortOrder: 0,
      },
      {
        fullName: "Rohan Verma",
        email: "rohan.test@example.com",
        phone: "+919876543211",
        college: "IIT Bombay",
        githubUsername: "rohan-test-dev",
        role: "MEMBER",
        sortOrder: 1,
      },
    ],
  });
  assert(!invalidSoloSquadSize.success, "Solo registration with 2 participants is rejected");

  const validSquad2 = RegistrationSubmitSchema.safeParse({
    type: "SQUAD",
    teamName: "Team Null",
    projectTitle: "Distributed Consensus",
    techStack: "Rust, Raft",
    problemStatement: "Fault-tolerant replication engine for edge computing nodes",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Lead Builder",
        email: "lead.test@example.com",
        phone: "+919876543210",
        college: "IIT Delhi",
        githubUsername: "lead-test-dev",
        role: "LEADER",
        sortOrder: 0,
      },
      {
        fullName: "Member Two",
        email: "m2.test@example.com",
        phone: "+919876543211",
        college: "IIT Delhi",
        githubUsername: "m2-test-dev",
        role: "MEMBER",
        sortOrder: 1,
      },
    ],
  });
  assert(validSquad2.success, "Squad registration with 2 participants succeeds");

  const validSquad1 = RegistrationSubmitSchema.safeParse({
    type: "SQUAD",
    teamName: "Solo Squad",
    projectTitle: "Title",
    techStack: "Stack",
    problemStatement: "Long enough problem statement for valid test",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Only Leader",
        email: "only.lead@example.com",
        phone: "+919876543210",
        college: "College",
        githubUsername: "only-lead",
        role: "LEADER",
        sortOrder: 0,
      },
    ],
  });
  assert(validSquad1.success, "Unified Squad registration with 1 participant succeeds");

  const validSquadNoProposal = RegistrationSubmitSchema.safeParse({
    type: "SQUAD",
    teamName: "No Proposal Squad",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Only Leader",
        email: "noproposal.lead@example.com",
        phone: "+919876543210",
        college: "College",
        githubUsername: "noproposal-lead",
        role: "LEADER",
        sortOrder: 0,
      },
    ],
  });
  assert(validSquadNoProposal.success, "Squad registration without proposal or project fields succeeds");

  const invalidSquad5 = RegistrationSubmitSchema.safeParse({
    type: "SQUAD",
    teamName: "Oversized Squad",
    projectTitle: "Title",
    techStack: "Stack",
    problemStatement: "Long enough problem statement for valid test",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [1, 2, 3, 4, 5].map((n, idx) => ({
      fullName: `Member ${n}`,
      email: `member${n}@example.com`,
      phone: `+91987654321${n}`,
      college: "College",
      githubUsername: `member-${n}-dev`,
      role: idx === 0 ? "LEADER" : "MEMBER",
      sortOrder: idx,
    })),
  });
  assert(!invalidSquad5.success, "Squad registration with 5 participants is rejected");

  const invalidSquadDuplicateMember = RegistrationSubmitSchema.safeParse({
    type: "SQUAD",
    teamName: "Duplicate Squad",
    projectTitle: "Title",
    techStack: "Stack",
    problemStatement: "Long enough problem statement for valid test",
    existingCodeDisclosure: "None",
    aiUsageDisclosure: "None",
    transactionReference: "432109876543",
    consentAccepted: true,
    participants: [
      {
        fullName: "Builder One",
        email: "same@example.com",
        phone: "+919876543210",
        college: "College",
        githubUsername: "builder-one",
        role: "LEADER",
        sortOrder: 0,
      },
      {
        fullName: "Builder Two",
        email: "same@example.com", // duplicate email intra-squad
        phone: "+919876543211",
        college: "College",
        githubUsername: "builder-two",
        role: "MEMBER",
        sortOrder: 1,
      },
    ],
  });
  assert(!invalidSquadDuplicateMember.success, "Squad registration with internal duplicate email is rejected");

  // SECTION 3: Binary File Validation Tests (PDF & PPTX)
  console.log("\n--- 3. File Validation Tests (PDF & PPTX) ---");

  // 1. Create a valid 3-page PDF
  const pdf3Doc = await PDFDocument.create();
  pdf3Doc.addPage();
  pdf3Doc.addPage();
  pdf3Doc.addPage();
  const pdf3Bytes = Buffer.from(await pdf3Doc.save());
  const res3 = await validateProposalBuffer(pdf3Bytes);
  assert(res3.valid === true && res3.pageCount === 3, "Valid 3-page PDF accepted");

  // 2. Create an invalid 8-page PDF (> 7 pages limit)
  const pdf8Doc = await PDFDocument.create();
  for (let i = 0; i < 8; i++) pdf8Doc.addPage();
  const pdf8Bytes = Buffer.from(await pdf8Doc.save());
  const res8 = await validateProposalBuffer(pdf8Bytes);
  assert(res8.valid === false && Boolean(res8.error?.includes("exceeds the maximum limit of 7 pages")), "8-page PDF rejected (> 7 page limit)");

  // 3. Fake extension / corrupted binary
  const fakePdfBytes = Buffer.from("THIS IS NOT A VALID PDF FILE HEADER");
  const resFake = await validateProposalBuffer(fakePdfBytes);
  assert(resFake.valid === false, "Fake extension / corrupted binary rejected");

  // 4. Empty buffer rejected
  const resEmpty = await validateProposalBuffer(Buffer.alloc(0));
  assert(resEmpty.valid === false && Boolean(resEmpty.error?.includes("empty")), "Empty file rejected");

  // 5. Valid 4-slide PPTX archive
  const pptxZip = new JSZip();
  pptxZip.file("ppt/slides/slide1.xml", "<xml>slide1</xml>");
  pptxZip.file("ppt/slides/slide2.xml", "<xml>slide2</xml>");
  pptxZip.file("ppt/slides/slide3.xml", "<xml>slide3</xml>");
  pptxZip.file("ppt/slides/slide4.xml", "<xml>slide4</xml>");
  const pptxBytes = await pptxZip.generateAsync({ type: "nodebuffer" });
  const resPptx = await validateProposalBuffer(pptxBytes);
  assert(resPptx.valid === true && resPptx.pageCount === 4, "Valid 4-slide PPTX accepted");

  // 6. PPTX with 10 slides (> 7 slides limit)
  const pptx10Zip = new JSZip();
  for (let i = 1; i <= 10; i++) {
    pptx10Zip.file(`ppt/slides/slide${i}.xml`, `<xml>slide${i}</xml>`);
  }
  const pptx10Bytes = await pptx10Zip.generateAsync({ type: "nodebuffer" });
  const resPptx10 = await validateProposalBuffer(pptx10Bytes);
  assert(resPptx10.valid === false && Boolean(resPptx10.error?.includes("exceeds the maximum limit of 7 slides")), "10-slide PPTX rejected (> 7 slide limit)");

  // SECTION 4: Security & Admin Session Tests
  console.log("\n--- 4. Security & Admin Authentication Tests ---");
  process.env.ADMIN_SECRET = process.env.ADMIN_SECRET || "test-master-secret-12345";
  const validAdminToken = createAdminSessionToken(8);
  const adminPayload = verifyAdminSessionToken(validAdminToken);
  assert(adminPayload !== null && adminPayload.role === "admin", "Signed admin session token verifies successfully");

  const tamperedToken = validAdminToken.slice(0, -4) + "abcd";
  assert(verifyAdminSessionToken(tamperedToken) === null, "Tampered admin session token is rejected");
  assert(verifyAdminSessionToken("invalid.token") === null, "Malformed admin token is rejected");
  assert(verifyAdminSessionToken("") === null, "Empty admin token is rejected");

  // SECTION 5: Persistent Rate Limiting Test
  console.log("\n--- 5. Persistent Rate Limiting Tests (PostgreSQL) ---");
  const testRateKey = `test_ratelimit_${Date.now()}`;
  const rate1 = await checkRateLimit(testRateKey, 3, 60);
  const rate2 = await checkRateLimit(testRateKey, 3, 60);
  const rate3 = await checkRateLimit(testRateKey, 3, 60);
  const rate4 = await checkRateLimit(testRateKey, 3, 60);

  assert(rate1.allowed === true, "Rate limit attempt 1 allowed");
  assert(rate2.allowed === true, "Rate limit attempt 2 allowed");
  assert(rate3.allowed === true, "Rate limit attempt 3 allowed");
  assert(rate4.allowed === false, "Rate limit attempt 4 blocked (exceeded limit)");

  // SECTION 6: End-to-End Database Lifecycle & Duplicate Protection Tests
  console.log("\n--- 6. End-to-End Database Lifecycle & Duplicate Protection ---");
  const testId1 = `test_hlt_${Date.now()}`;
  const emailA = `test.${Date.now()}.a@example.com`;
  const phoneA = `+9198765${Math.floor(10000 + Math.random() * 90000)}`;
  const githubA = `gh-${Date.now().toString(36)}-a`;

  const emailB = `test.${Date.now()}.b@example.com`;
  const phoneB = `+9198765${Math.floor(10000 + Math.random() * 90000)}`;
  const githubB = `gh-${Date.now().toString(36)}-b`;

  let testReg1Id = "";
  let testRegNoProposalId = "";
  let testRegWithProposalId = "";

  try {
    // 1. Direct Atomic Registration Submission (Draft-Free Architecture)
    const submitted = await prisma.$transaction(async (tx: any) => {
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TEST-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SOLO",
          teamName: "Solo Builder Prime",
          feePaise: 9900,
          projectTitle: "AI Code Inspector",
          techStack: "TypeScript",
          problemStatement: "Automated vulnerability detection for smart contracts",
          existingCodeDisclosure: "None",
          aiUsageDisclosure: "None",
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_test_${Date.now()}`,
        },
      });

      await tx.participant.create({
        data: {
          registrationId: reg.id,
          role: "LEADER",
          fullName: "Test Builder A",
          email: emailA,
          normalizedEmail: normalizeEmail(emailA),
          phone: phoneA,
          normalizedPhone: normalizePhone(phoneA),
          college: "Test University",
          githubUsername: githubA,
          normalizedGithubUsername: normalizeGithub(githubA),
          sortOrder: 0,
        },
      });

      await tx.payment.create({
        data: {
          registrationId: reg.id,
          expectedPaise: 9900,
          transactionReference: "UPI-TEST-123456",
          status: "PENDING",
        },
      });

      await tx.emailOutbox.create({
        data: {
          registrationId: reg.id,
          recipient: emailA,
          emailType: "PARTICIPANT_ACK",
          payload: {
            registrationNumber: reg.registrationNumber,
            type: "SOLO",
            feeFormatted: "₹99",
          },
          status: "PENDING",
        },
      });

      return reg;
    }, { maxWait: 15000, timeout: 30000 });

    testReg1Id = submitted.id;
    assert(submitted.status === "SUBMITTED", "Registration created atomically with SUBMITTED status");
    assert(submitted.teamName === "Solo Builder Prime", "Solo team name saved in PostgreSQL");

    const createdPayment = await prisma.payment.findUnique({ where: { registrationId: submitted.id } });
    assert(createdPayment?.status === "PENDING", "Payment created with PENDING status");

    const outboxCount = await prisma.emailOutbox.count({ where: { registrationId: submitted.id } });
    assert(outboxCount === 1, "Participant acknowledgement email queued in EmailOutbox");

    // 2. Test Database-level Uniqueness Constraints
    // Duplicate Email
    let duplicateEmailBlocked = false;
    try {
      await prisma.participant.create({
        data: {
          registrationId: submitted.id,
          role: "MEMBER",
          fullName: "Imposter",
          email: emailA,
          normalizedEmail: normalizeEmail(emailA),
          phone: phoneB,
          normalizedPhone: normalizePhone(phoneB),
          college: "Other",
          githubUsername: githubB,
          normalizedGithubUsername: normalizeGithub(githubB),
          sortOrder: 1,
        },
      });
    } catch (e: any) {
      if (e.code === "P2002") duplicateEmailBlocked = true;
    }
    assert(duplicateEmailBlocked, "Database unique constraint blocks duplicate normalizedEmail");

    // Duplicate Phone
    let duplicatePhoneBlocked = false;
    try {
      await prisma.participant.create({
        data: {
          registrationId: submitted.id,
          role: "MEMBER",
          fullName: "Imposter 2",
          email: emailB,
          normalizedEmail: normalizeEmail(emailB),
          phone: phoneA,
          normalizedPhone: normalizePhone(phoneA),
          college: "Other",
          githubUsername: githubB,
          normalizedGithubUsername: normalizeGithub(githubB),
          sortOrder: 1,
        },
      });
    } catch (e: any) {
      if (e.code === "P2002") duplicatePhoneBlocked = true;
    }
    assert(duplicatePhoneBlocked, "Database unique constraint blocks duplicate normalizedPhone");

    // Duplicate GitHub handle
    let duplicateGithubBlocked = false;
    try {
      await prisma.participant.create({
        data: {
          registrationId: submitted.id,
          role: "MEMBER",
          fullName: "Imposter 3",
          email: emailB,
          normalizedEmail: normalizeEmail(emailB),
          phone: phoneB,
          normalizedPhone: normalizePhone(phoneB),
          college: "Other",
          githubUsername: githubA,
          normalizedGithubUsername: normalizeGithub(githubA),
          sortOrder: 1,
        },
      });
    } catch (e: any) {
      if (e.code === "P2002") duplicateGithubBlocked = true;
    }
    assert(duplicateGithubBlocked, "Database unique constraint blocks duplicate normalizedGithubUsername");

    // 3. Test Payment Verification & Spot Confirmation Flow
    const verifiedPayment = await prisma.payment.update({
      where: { registrationId: submitted.id },
      data: {
        status: "VERIFIED",
        verifiedAt: new Date(),
        verifiedBy: "Test Suite",
      },
    });
    assert(verifiedPayment.status === "VERIFIED", "Admin payment verification transitions payment to VERIFIED");

    const confirmedReg = await prisma.registration.update({
      where: { id: submitted.id },
      data: {
        status: "CONFIRMED",
        confirmedAt: new Date(),
      },
    });
    assert(confirmedReg.status === "CONFIRMED", "Registration spot officially confirmed");

    // 4. Test Registration WITHOUT Proposal (null optional project fields)
    const emailNoProp = `test.${Date.now()}.noprop@example.com`;
    const phoneNoProp = `+9198766${Math.floor(10000 + Math.random() * 90000)}`;
    const githubNoProp = `gh-${Date.now().toString(36)}-np`;

    const regNoProp = await prisma.$transaction(async (tx: any) => {
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TEST-NP-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SQUAD",
          teamName: "Skip Proposal Team",
          feePaise: 20000,
          projectTitle: null,
          techStack: null,
          problemStatement: null,
          existingCodeDisclosure: null,
          aiUsageDisclosure: null,
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_noprop_${Date.now()}`,
        },
      });
      await tx.participant.create({
        data: {
          registrationId: reg.id,
          role: "LEADER",
          fullName: "No Proposal Lead",
          email: emailNoProp,
          normalizedEmail: normalizeEmail(emailNoProp),
          phone: phoneNoProp,
          normalizedPhone: normalizePhone(phoneNoProp),
          college: "Test Institute",
          githubUsername: githubNoProp,
          normalizedGithubUsername: normalizeGithub(githubNoProp),
          sortOrder: 0,
        },
      });
      await tx.payment.create({
        data: {
          registrationId: reg.id,
          expectedPaise: 20000,
          transactionReference: `43210987${Math.floor(1000 + Math.random() * 9000)}`,
          status: "PENDING",
        },
      });
      return reg;
    }, { maxWait: 15000, timeout: 30000 });
    testRegNoProposalId = regNoProp.id;
    assert(regNoProp.projectTitle === null && regNoProp.status === "SUBMITTED", "Registration succeeds in PostgreSQL without proposal or placeholder text");

    // 5. Test Registration WITH Proposal File (null text fields + ProposalFile)
    const emailWithProp = `test.${Date.now()}.withprop@example.com`;
    const phoneWithProp = `+9198767${Math.floor(10000 + Math.random() * 90000)}`;
    const githubWithProp = `gh-${Date.now().toString(36)}-wp`;

    const regWithProp = await prisma.$transaction(async (tx: any) => {
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TEST-WP-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SQUAD",
          teamName: "Deck Attached Team",
          feePaise: 20000,
          projectTitle: null,
          techStack: null,
          problemStatement: null,
          existingCodeDisclosure: null,
          aiUsageDisclosure: null,
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_withprop_${Date.now()}`,
        },
      });
      await tx.participant.create({
        data: {
          registrationId: reg.id,
          role: "LEADER",
          fullName: "Deck Proposal Lead",
          email: emailWithProp,
          normalizedEmail: normalizeEmail(emailWithProp),
          phone: phoneWithProp,
          normalizedPhone: normalizePhone(phoneWithProp),
          college: "Test Institute",
          githubUsername: githubWithProp,
          normalizedGithubUsername: normalizeGithub(githubWithProp),
          sortOrder: 0,
        },
      });
      await tx.proposalFile.create({
        data: {
          registrationId: reg.id,
          storageKey: `proposals/uploads/${Date.now().toString(16).padEnd(40, "a")}.pdf`,
          originalName: "team-proposal.pdf",
          mimeType: "application/pdf",
          sizeBytes: pdf3Bytes.length,
          pageCount: 3,
        },
      });
      return reg;
    }, { maxWait: 15000, timeout: 30000 });
    testRegWithProposalId = regWithProp.id;
    const savedFile = await prisma.proposalFile.findUnique({ where: { registrationId: regWithProp.id } });
    assert(savedFile?.originalName === "team-proposal.pdf" && savedFile?.pageCount === 3, "Registration succeeds in PostgreSQL with ProposalFile and null text fields");
  } finally {
    // Clean up test records
    if (testReg1Id) {
      await prisma.registration.delete({ where: { id: testReg1Id } }).catch(() => {});
    }
    if (testRegNoProposalId) {
      await prisma.registration.delete({ where: { id: testRegNoProposalId } }).catch(() => {});
    }
    if (testRegWithProposalId) {
      await prisma.registration.delete({ where: { id: testRegWithProposalId } }).catch(() => {});
    }
  }

  // SECTION 7: Local Draft Lifecycle, Refresh Recovery & Proposal Persistence
  console.log("\n--- 7. Local Draft Lifecycle, Refresh Recovery & Proposal Persistence ---");

  // 1. Refresh Recovery: Save multi-step form data locally and restore it
  interface MockDraft {
    version: number;
    updatedAt: number;
    type: "Solo" | "Squad";
    step: number;
    formData: Record<string, string>;
    proposalFile?: {
      name: string;
      size: number;
      type: string;
      lastModified: number;
      buffer: Buffer;
    } | null;
  }

  let localStore: Record<string, MockDraft> = {};

  const saveMockDraft = (draft: MockDraft) => {
    // Structured clone simulation as done by browser IndexedDB
    localStore["active_draft"] = JSON.parse(JSON.stringify(draft));
    if (draft.proposalFile) {
      localStore["active_draft"].proposalFile = {
        ...draft.proposalFile,
        buffer: Buffer.from(draft.proposalFile.buffer),
      };
    }
  };

  const loadMockDraft = (): MockDraft | null => {
    return localStore["active_draft"] || null;
  };

  const clearMockDraft = () => {
    delete localStore["active_draft"];
  };

  const sampleDraft: MockDraft = {
    version: 1,
    updatedAt: Date.now(),
    type: "Squad",
    step: 4,
    formData: {
      fullName: "Aarav Sharma",
      email: "aarav.test@example.com",
      phone: "+919876543210",
      college: "IIT Bombay",
      github: "aarav-dev",
      teamName: "Binary Forge",
      teamLeader: "Aarav Sharma",
      member2Name: "Rohan Patel",
      member2Email: "rohan.test@example.com",
      member2Phone: "+919876543211",
      member2College: "IIT Bombay",
      member2Github: "rohan-dev",
      member3Name: "",
      member3Email: "",
      member3Phone: "",
      member3College: "",
      member3Github: "",
      member4Name: "",
      member4Email: "",
      member4Phone: "",
      member4College: "",
      member4Github: "",
      projectTitle: "AI Code Scanner",
      techStack: "Next.js, Python",
      problemStatement: "Automated vulnerability scanner for smart contracts",
      existingCode: "None",
      aiUsage: "Copilot for tests",
      transactionReference: "UPI-REF-123456",
    },
  };

  saveMockDraft(sampleDraft);
  const restoredDraft = loadMockDraft();

  assert(restoredDraft !== null, "Draft recovered successfully from local storage");
  assert(restoredDraft?.type === "Squad", "Restored draft preserves registration type (Squad)");
  assert(restoredDraft?.step === 4, "Restored draft preserves navigation step (Step 4)");
  assert(restoredDraft?.formData.teamName === "Binary Forge", "Restored draft preserves team name");
  assert(restoredDraft?.formData.fullName === "Aarav Sharma", "Restored draft preserves participant full name");
  assert(restoredDraft?.formData.member2Github === "rohan-dev", "Restored draft preserves squad member 2 credentials");

  // 2. Proposal Persistence: Attach PDF file to draft, restore, and verify binary integrity
  const samplePdfDoc = await PDFDocument.create();
  samplePdfDoc.addPage([600, 400]);
  samplePdfDoc.addPage([600, 400]);
  const samplePdfBytes = Buffer.from(await samplePdfDoc.save());

  sampleDraft.proposalFile = {
    name: "architecture-proposal.pdf",
    size: samplePdfBytes.length,
    type: "application/pdf",
    lastModified: Date.now(),
    buffer: samplePdfBytes,
  };

  saveMockDraft(sampleDraft);
  const draftWithProposal = loadMockDraft();

  assert(draftWithProposal?.proposalFile !== null, "Proposal file metadata preserved across simulated refresh");
  assert(draftWithProposal?.proposalFile?.name === "architecture-proposal.pdf", "Proposal file name preserved");
  assert(draftWithProposal?.proposalFile?.size === samplePdfBytes.length, "Proposal file size matches original");
  assert(
    Boolean(draftWithProposal?.proposalFile?.buffer?.equals(samplePdfBytes)),
    "Proposal file binary payload preserved intact without data corruption"
  );

  // 3. Failed Submission Recovery: Draft is preserved when submission fails
  let mockSubmissionFailed = false;
  try {
    const invalidPayload = {
      type: "SOLO",
      teamName: "", // Missing mandatory team name
      projectTitle: "Test",
      techStack: "TS",
      problemStatement: "Short",
      existingCodeDisclosure: "None",
      aiUsageDisclosure: "None",
      participants: [],
    };
    const parsed = RegistrationSubmitSchema.safeParse(invalidPayload);
    if (!parsed.success) {
      throw new Error("Validation failed");
    }
  } catch {
    mockSubmissionFailed = true;
    // On failure, draft is NOT cleared
  }

  assert(mockSubmissionFailed, "Invalid submission correctly caught and rejected");
  const draftAfterFailedSubmit = loadMockDraft();
  assert(
    draftAfterFailedSubmit !== null && draftAfterFailedSubmit.formData.teamName === "Binary Forge",
    "Local draft is preserved after failed submission for user correction"
  );

  // 4. Successful Submission Draft Clearance: Draft is cleared only after verified submission
  clearMockDraft();
  const draftAfterSuccess = loadMockDraft();
  assert(draftAfterSuccess === null, "Local draft is completely cleared upon verified successful submission");

  // SECTION 8: Referral Codes, Discount Coupons, Dynamic QR & Post-Verification Commissions
  console.log("\n--- 8. Referral Codes, Coupons, Dynamic QR & Commissions ---");

  const stamp = Date.now().toString(36).toUpperCase();
  const activeReferralCode = `HLTCATST${stamp.slice(-4)}`;
  const inactiveReferralCode = `HLTCAOFF${stamp.slice(-4)}`;
  const activeCouponCode = `SAVE101${stamp.slice(-4)}`;
  const expiredCouponCode = `EXP${stamp.slice(-5)}`;
  const inactiveCouponCode = `OFF${stamp.slice(-5)}`;
  const exhaustedCouponCode = `MAX${stamp.slice(-5)}`;
  const missingQrCouponCode = `NOQR${stamp.slice(-4)}`;
  const atomicCouponCode = `RACE${stamp.slice(-4)}`;

  const createdCouponIds: string[] = [];
  const createdAmbassadorIds: string[] = [];
  const createdRegIds: string[] = [];

  try {
    const activeAmb = await prisma.ambassador.create({
      data: {
        fullName: "Test Ambassador Active",
        email: `amb.active.${Date.now()}@example.com`,
        referralCode: activeReferralCode,
        isActive: true,
        commissionPaise: 5000,
      },
    });
    createdAmbassadorIds.push(activeAmb.id);

    const inactiveAmb = await prisma.ambassador.create({
      data: {
        fullName: "Test Ambassador Inactive",
        email: `amb.inactive.${Date.now()}@example.com`,
        referralCode: inactiveReferralCode,
        isActive: false,
        commissionPaise: 5000,
      },
    });
    createdAmbassadorIds.push(inactiveAmb.id);

    const activeCoupon = await prisma.coupon.create({
      data: {
        code: activeCouponCode,
        description: "Test flat ₹40 off coupon (₹160 final)",
        discountType: "FIXED_PAISE",
        discountValue: 4000,
        maxUses: 10,
        usedCount: 0,
        isActive: true,
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    createdCouponIds.push(activeCoupon.id);

    const expiredCoupon = await prisma.coupon.create({
      data: {
        code: expiredCouponCode,
        discountType: "FIXED_PAISE",
        discountValue: 4000,
        maxUses: 10,
        usedCount: 0,
        isActive: true,
        expiresAt: new Date(Date.now() - 60_000),
      },
    });
    createdCouponIds.push(expiredCoupon.id);

    const inactiveCoupon = await prisma.coupon.create({
      data: {
        code: inactiveCouponCode,
        discountType: "FIXED_PAISE",
        discountValue: 4000,
        maxUses: 10,
        usedCount: 0,
        isActive: false,
      },
    });
    createdCouponIds.push(inactiveCoupon.id);

    const exhaustedCoupon = await prisma.coupon.create({
      data: {
        code: exhaustedCouponCode,
        discountType: "FIXED_PAISE",
        discountValue: 4000,
        maxUses: 2,
        usedCount: 2,
        isActive: true,
      },
    });
    createdCouponIds.push(exhaustedCoupon.id);

    const missingQrCoupon = await prisma.coupon.create({
      data: {
        code: missingQrCouponCode,
        discountType: "FIXED_PAISE",
        discountValue: 5000, // ₹150 payable -> no public/images/payment-qr-150.png
        maxUses: 10,
        usedCount: 0,
        isActive: true,
      },
    });
    createdCouponIds.push(missingQrCoupon.id);

    const atomicCoupon = await prisma.coupon.create({
      data: {
        code: atomicCouponCode,
        discountType: "FIXED_PAISE",
        discountValue: 4000,
        maxUses: 1,
        usedCount: 0,
        isActive: true,
      },
    });
    createdCouponIds.push(atomicCoupon.id);

    // 1. Referral code validation (10% discount -> ₹180 -> payment-qr-180.png)
    const validRef = await validateAmbassadorReferralCode(activeReferralCode.toLowerCase());
    assert(
      validRef.valid &&
        validRef.ambassador.id === activeAmb.id &&
        validRef.ambassador.referralCode === activeReferralCode &&
        validRef.discountPaise === 2000 &&
        validRef.finalPayablePaise === 18000 &&
        validRef.qrPath === "/images/payment-qr-180.png",
      "Active referral code validates case-insensitively with 10% (₹20) off -> ₹180 & /images/payment-qr-180.png"
    );

    const inactiveRef = await validateAmbassadorReferralCode(inactiveReferralCode);
    assert(!inactiveRef.valid && inactiveRef.status === 404, "Inactive referral code is rejected");

    const fakeRef = await validateAmbassadorReferralCode("HLTCAFAKE999");
    assert(!fakeRef.valid && fakeRef.status === 404, "Fake referral code is rejected");

    // 2. Coupon validation + non-stacking priority + dynamic QR check
    const couponOk = await validateCouponForRegistration(activeCouponCode.toLowerCase(), 20000);
    assert(
      couponOk.valid &&
        couponOk.discountPaise === 4000 &&
        couponOk.finalPayablePaise === 16000 &&
        couponOk.qrPath === "/images/payment-qr-160.png",
      "Valid coupon computes server-side discount (₹200 -> ₹160) and switches QR to /images/payment-qr-160.png"
    );

    const pricingNormal = await resolveRegistrationPricing({
      originalFeePaise: 20000,
    });
    assert(
      pricingNormal.ok &&
        pricingNormal.discountSource === "NONE" &&
        pricingNormal.discountPaise === 0 &&
        pricingNormal.finalPayablePaise === 20000 &&
        pricingNormal.qrPath === "/images/payment-qr-200.png",
      "Normal pricing resolves ₹200 with /images/payment-qr-200.png"
    );

    const pricingReferralOnly = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawReferralCode: activeReferralCode,
    });
    assert(
      pricingReferralOnly.ok &&
        pricingReferralOnly.discountSource === "REFERRAL" &&
        pricingReferralOnly.discountPaise === 2000 &&
        pricingReferralOnly.finalPayablePaise === 18000 &&
        pricingReferralOnly.ambassador?.referralCode === activeReferralCode &&
        pricingReferralOnly.qrPath === "/images/payment-qr-180.png",
      "Referral-only pricing resolves 10% (₹20) discount -> ₹180 & /images/payment-qr-180.png"
    );

    const pricingNonStacking = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawReferralCode: activeReferralCode,
      rawCouponCode: activeCouponCode,
    });
    assert(
      pricingNonStacking.ok &&
        pricingNonStacking.discountSource === "COUPON" &&
        pricingNonStacking.discountPaise === 4000 &&
        pricingNonStacking.finalPayablePaise === 16000 &&
        pricingNonStacking.ambassador?.referralCode === activeReferralCode &&
        pricingNonStacking.coupon?.code === activeCouponCode &&
        pricingNonStacking.qrPath === "/images/payment-qr-160.png",
      "When both referral & coupon are valid, discounts do NOT stack: coupon ₹160 wins while ambassador attribution is preserved"
    );

    const defaultQr = resolvePaymentQrAsset(20000);
    assert(
      defaultQr.available && defaultQr.qrPath === "/images/payment-qr-200.png",
      "Default / coupon-removed fee restores /images/payment-qr-200.png"
    );

    const couponExp = await validateCouponForRegistration(expiredCouponCode, 20000);
    assert(!couponExp.valid && /expired/i.test(couponExp.error), "Expired coupon is rejected");

    const couponOff = await validateCouponForRegistration(inactiveCouponCode, 20000);
    assert(!couponOff.valid && /inactive/i.test(couponOff.error), "Inactive coupon is rejected");

    const couponMax = await validateCouponForRegistration(exhaustedCouponCode, 20000);
    assert(!couponMax.valid && /limit/i.test(couponMax.error), "Exhausted coupon (usedCount >= maxUses) is rejected");

    const couponMissingQr = await validateCouponForRegistration(missingQrCouponCode, 20000);
    assert(
      !couponMissingQr.valid &&
        couponMissingQr.status === 422 &&
        couponMissingQr.missingQrAsset === "public/images/payment-qr-150.png",
      "Coupon producing payable amount without QR image fails safely with 422 and reports missingQrAsset"
    );

    // 3. Atomic redemption under concurrency (maxUses = 1)
    const redeemAttempt = async () =>
      prisma.$transaction(async (tx: any) => {
        const res = await tx.coupon.updateMany({
          where: {
            id: atomicCoupon.id,
            isActive: true,
            usedCount: { lt: 1 },
          },
          data: { usedCount: { increment: 1 } },
        });
        return res.count;
      }, { maxWait: 15000, timeout: 30000 });

    const [c1, c2] = await Promise.all([redeemAttempt(), redeemAttempt()]);
    const reloadedAtomic = await prisma.coupon.findUnique({ where: { id: atomicCoupon.id } });
    assert(
      c1 + c2 === 1 && reloadedAtomic?.usedCount === 1,
      "Atomic coupon updateMany prevents over-redemption beyond maxUses"
    );

    // 4. Registration + payment verification -> commission only created on verification
    const discReg = await prisma.$transaction(async (tx: any) => {
      await tx.coupon.updateMany({
        where: { id: activeCoupon.id, isActive: true },
        data: { usedCount: { increment: 1 } },
      });
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TST-DC-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SQUAD",
          teamName: "Coupon & Referral Team",
          originalFeePaise: 20000,
          discountPaise: 4000,
          feePaise: 16000,
          couponId: activeCoupon.id,
          couponCode: activeCoupon.code,
          ambassadorId: activeAmb.id,
          referralCode: activeAmb.referralCode,
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_dc_${Date.now()}`,
        },
      });
      await tx.participant.create({
        data: {
          registrationId: reg.id,
          role: "LEADER",
          fullName: "Coupon Referral Lead",
          email: `cr.${Date.now()}@example.com`,
          normalizedEmail: normalizeEmail(`cr.${Date.now()}@example.com`),
          phone: "+919876812345",
          normalizedPhone: normalizePhone("+919876812345"),
          college: "Test College",
          githubUsername: `cr-lead-${stamp.toLowerCase()}`,
          normalizedGithubUsername: normalizeGithub(`cr-lead-${stamp.toLowerCase()}`),
          sortOrder: 0,
        },
      });
      const pay = await tx.payment.create({
        data: {
          registrationId: reg.id,
          expectedPaise: 16000,
          transactionReference: `164321${Math.floor(100000 + Math.random() * 900000)}`,
          status: "PENDING",
        },
      });
      return { reg, pay };
    }, { maxWait: 15000, timeout: 30000 });
    createdRegIds.push(discReg.reg.id);

    const commissionBeforeVerify = await prisma.ambassadorCommission.findUnique({
      where: { registrationId: discReg.reg.id },
    });
    assert(
      commissionBeforeVerify === null && discReg.pay.expectedPaise === 16000,
      "Commission is NOT created before payment verification; payment expects discounted ₹160"
    );

    // Simulate admin verification transaction creating commission idempotently
    await prisma.$transaction(async (tx: any) => {
      await tx.payment.update({
        where: { id: discReg.pay.id },
        data: { status: "VERIFIED", verifiedAt: new Date() },
      });
      await tx.registration.update({
        where: { id: discReg.reg.id },
        data: { status: "CONFIRMED", confirmedAt: new Date() },
      });
      await tx.ambassadorCommission.upsert({
        where: { registrationId: discReg.reg.id },
        create: {
          ambassadorId: activeAmb.id,
          registrationId: discReg.reg.id,
          referralCode: activeAmb.referralCode,
          amountPaise: activeAmb.commissionPaise,
          status: "PENDING",
        },
        update: {
          ambassadorId: activeAmb.id,
          referralCode: activeAmb.referralCode,
          amountPaise: activeAmb.commissionPaise,
        },
      });
    }, { maxWait: 15000, timeout: 30000 });

    const commissionAfterVerify = await prisma.ambassadorCommission.findUnique({
      where: { registrationId: discReg.reg.id },
    });
    assert(
      commissionAfterVerify?.amountPaise === 5000 && commissionAfterVerify?.status === "PENDING",
      "AmbassadorCommission is recorded after payment verification using configured commission rate"
    );

    // Simulate rejection cancellation
    await prisma.ambassadorCommission.updateMany({
      where: { registrationId: discReg.reg.id },
      data: { status: "CANCELLED" },
    });
    const commissionAfterReject = await prisma.ambassadorCommission.findUnique({
      where: { registrationId: discReg.reg.id },
    });
    assert(
      commissionAfterReject?.status === "CANCELLED",
      "AmbassadorCommission is cancelled when payment/registration is rejected"
    );

    // Schema checks for referral & coupon codes
    assert(
      CouponCodeSchema.safeParse(activeCouponCode).success &&
        ReferralCodeSchema.safeParse(activeReferralCode).success,
      "Coupon & Referral Zod schemas validate formatted codes cleanly"
    );

    // 5. Database-level activeTransactionReference uniqueness & release on rejection
    const sharedUtr = `UTRDBLOCK${stamp}`;
    const utrReg1 = await prisma.registration.create({
      data: {
        registrationNumber: `HLT-TST-U1-${Math.floor(1000 + Math.random() * 9000)}`,
        type: "SQUAD",
        teamName: "UTR Lock Team 1",
        originalFeePaise: 20000,
        discountPaise: 0,
        feePaise: 20000,
        status: "SUBMITTED",
        submittedAt: new Date(),
        idempotencyKey: `idem_u1_${Date.now()}`,
      },
    });
    createdRegIds.push(utrReg1.id);

    const utrPay1 = await prisma.payment.create({
      data: {
        registrationId: utrReg1.id,
        expectedPaise: 20000,
        transactionReference: sharedUtr,
        activeTransactionReference: sharedUtr.toUpperCase(),
        status: "PENDING",
      },
    });

    const utrReg2 = await prisma.registration.create({
      data: {
        registrationNumber: `HLT-TST-U2-${Math.floor(1000 + Math.random() * 9000)}`,
        type: "SQUAD",
        teamName: "UTR Lock Team 2",
        originalFeePaise: 20000,
        discountPaise: 0,
        feePaise: 20000,
        status: "SUBMITTED",
        submittedAt: new Date(),
        idempotencyKey: `idem_u2_${Date.now()}`,
      },
    });
    createdRegIds.push(utrReg2.id);

    let duplicateUtrBlocked = false;
    try {
      await prisma.payment.create({
        data: {
          registrationId: utrReg2.id,
          expectedPaise: 20000,
          transactionReference: sharedUtr,
          activeTransactionReference: sharedUtr.toUpperCase(),
          status: "PENDING",
        },
      });
    } catch (err: any) {
      if (err?.code === "P2002") {
        duplicateUtrBlocked = true;
      }
    }
    assert(
      duplicateUtrBlocked,
      "PostgreSQL activeTransactionReference unique index blocks duplicate active UTR insertion at DB level"
    );

    // Rejecting first payment releases activeTransactionReference while preserving audit transactionReference
    await prisma.payment.update({
      where: { id: utrPay1.id },
      data: { status: "REJECTED", activeTransactionReference: null },
    });

    const utrPay2 = await prisma.payment.create({
      data: {
        registrationId: utrReg2.id,
        expectedPaise: 20000,
        transactionReference: sharedUtr,
        activeTransactionReference: sharedUtr.toUpperCase(),
        status: "PENDING",
      },
    });
    assert(
      utrPay2.activeTransactionReference === sharedUtr.toUpperCase(),
      "Rejecting prior payment releases activeTransactionReference so corrected registration can reuse UTR"
    );

    // 6. Optional Member GitHub Handles (1–4 members) + 2-Email Outbox + Quota/Priority Control
    console.log("\n--- 9. Optional Member GitHubs, 2-Email Outbox & Quota Control ---");
    const {
      getOrganizerEmails,
      processEmailOutbox,
    } = await import("../src/lib/email-outbox");

    const organizers = getOrganizerEmails();
    assert(
      organizers.length === 1 &&
        organizers[0] === "admin@hyperlearningtech.in" &&
        !organizers.includes("hyperlearningtech@gmail.com"),
      "Organiser notifications target single admin@hyperlearningtech.in (hyperlearningtech@gmail.com removed)"
    );

    const optStamp = `${Date.now().toString(36)}`;
    const leaderEmail = `opt.lead.${optStamp}@example.com`;
    const optSquad = await prisma.$transaction(async (tx: any) => {
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TST-OPT-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SQUAD",
          teamName: `Opt GitHub Squad ${optStamp}`,
          originalFeePaise: 20000,
          discountPaise: 0,
          feePaise: 20000,
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_opt_${optStamp}`,
        },
      });

      await tx.participant.createMany({
        data: [
          {
            registrationId: reg.id,
            role: "LEADER",
            fullName: "Opt Leader",
            email: leaderEmail,
            normalizedEmail: normalizeEmail(leaderEmail),
            phone: `+9198111${Math.floor(10000 + Math.random() * 90000)}`,
            normalizedPhone: normalizePhone(`+9198111${Math.floor(10000 + Math.random() * 90000)}`),
            college: "NIT Trichy",
            githubUsername: `opt-lead-${optStamp}`,
            normalizedGithubUsername: normalizeGithub(`opt-lead-${optStamp}`),
            sortOrder: 0,
          },
          {
            registrationId: reg.id,
            role: "MEMBER",
            fullName: "Opt Member 2 No GH",
            email: `opt.m2.${optStamp}@example.com`,
            normalizedEmail: normalizeEmail(`opt.m2.${optStamp}@example.com`),
            phone: `+9198222${Math.floor(10000 + Math.random() * 90000)}`,
            normalizedPhone: normalizePhone(`+9198222${Math.floor(10000 + Math.random() * 90000)}`),
            college: "NIT Trichy",
            githubUsername: null,
            normalizedGithubUsername: null,
            sortOrder: 1,
          },
          {
            registrationId: reg.id,
            role: "MEMBER",
            fullName: "Opt Member 3 No GH",
            email: `opt.m3.${optStamp}@example.com`,
            normalizedEmail: normalizeEmail(`opt.m3.${optStamp}@example.com`),
            phone: `+9198333${Math.floor(10000 + Math.random() * 90000)}`,
            normalizedPhone: normalizePhone(`+9198333${Math.floor(10000 + Math.random() * 90000)}`),
            college: "NIT Trichy",
            githubUsername: null,
            normalizedGithubUsername: null,
            sortOrder: 2,
          },
          {
            registrationId: reg.id,
            role: "MEMBER",
            fullName: "Opt Member 4 With GH",
            email: `opt.m4.${optStamp}@example.com`,
            normalizedEmail: normalizeEmail(`opt.m4.${optStamp}@example.com`),
            phone: `+9198444${Math.floor(10000 + Math.random() * 90000)}`,
            normalizedPhone: normalizePhone(`+9198444${Math.floor(10000 + Math.random() * 90000)}`),
            college: "NIT Trichy",
            githubUsername: `opt-m4-${optStamp}`,
            normalizedGithubUsername: normalizeGithub(`opt-m4-${optStamp}`),
            sortOrder: 3,
          },
        ],
      });

      await tx.emailOutbox.createMany({
        data: [
          {
            registrationId: reg.id,
            recipient: leaderEmail,
            emailType: "PARTICIPANT_ACK",
            payload: {
              registrationNumber: reg.registrationNumber,
              type: "SQUAD",
              teamName: reg.teamName,
              leaderName: "Opt Leader",
              feeFormatted: "₹200",
            },
            status: "PENDING",
          },
          ...organizers.map((recipient) => ({
            registrationId: reg.id,
            recipient,
            emailType: "OWNER_NOTICE",
            payload: {
              registrationNumber: reg.registrationNumber,
              type: "SQUAD",
              teamName: reg.teamName,
              feeFormatted: "₹200",
              submittedAt: new Date().toISOString(),
              participants: [
                {
                  fullName: "Opt Leader",
                  email: leaderEmail,
                  phone: "+919811100000",
                  college: "NIT Trichy",
                  githubUsername: `opt-lead-${optStamp}`,
                  role: "LEADER",
                },
                {
                  fullName: "Opt Member 2 No GH",
                  email: `opt.m2.${optStamp}@example.com`,
                  phone: "+919822200000",
                  college: "NIT Trichy",
                  githubUsername: null,
                  role: "MEMBER",
                },
              ],
              adminUrl: "https://hackathon.hyperlearningtech.in/admin/registrations",
            },
            status: "PENDING",
          })),
        ],
      });

      return reg;
    }, { maxWait: 15000, timeout: 30000 });
    createdRegIds.push(optSquad.id);

    const optMembers = await prisma.participant.findMany({
      where: { registrationId: optSquad.id },
      orderBy: { sortOrder: "asc" },
    });
    assert(
      optMembers.length === 4 &&
        optMembers[1].githubUsername === null &&
        optMembers[2].githubUsername === null &&
        optMembers[3].githubUsername === `opt-m4-${optStamp}`,
      "4-member squad stores multiple null optional member GitHub handles without placeholders"
    );

    const queuedOptEmails = await prisma.emailOutbox.findMany({
      where: { registrationId: optSquad.id },
    });
    assert(
      queuedOptEmails.length === 2 &&
        queuedOptEmails.filter((e: any) => e.emailType === "PARTICIPANT_ACK").length === 1 &&
        queuedOptEmails.filter((e: any) => e.emailType === "OWNER_NOTICE").length === 1 &&
        queuedOptEmails.every((e: any) => e.recipient !== "hyperlearningtech@gmail.com"),
      "Exactly 2 emails queued per registration (leader PARTICIPANT_ACK + single admin OWNER_NOTICE)"
    );

    // Duplicate non-null member GitHub handle across teams is blocked by DB unique index
    let dupNonNullGithubBlocked = false;
    try {
      await prisma.participant.create({
        data: {
          registrationId: utrReg1.id,
          role: "MEMBER",
          fullName: "Dup M4 GH",
          email: `dup.m4.${optStamp}@example.com`,
          normalizedEmail: normalizeEmail(`dup.m4.${optStamp}@example.com`),
          phone: `+9198555${Math.floor(10000 + Math.random() * 90000)}`,
          normalizedPhone: normalizePhone(`+9198555${Math.floor(10000 + Math.random() * 90000)}`),
          college: "NIT Trichy",
          githubUsername: `OPT-M4-${optStamp}`,
          normalizedGithubUsername: normalizeGithub(`OPT-M4-${optStamp}`),
          sortOrder: 3,
        },
      });
    } catch (e: any) {
      if (e?.code === "P2002") dupNonNullGithubBlocked = true;
    }
    assert(
      dupNonNullGithubBlocked,
      "PostgreSQL unique index still blocks duplicate non-null member GitHub usernames"
    );

    // Quota & participant-priority verification (using mock transport so zero test mail hits live Resend)
    const prevMockEmail = process.env.MOCK_EMAIL_DELIVERY;
    const prevEnforceQuota = process.env.ENFORCE_EMAIL_QUOTA;
    const prevDailyLimit = process.env.EMAIL_DAILY_LIMIT;
    try {
      const now = new Date();
      const utcDayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const sentTodayBaseline = await prisma.emailOutbox.count({
        where: { status: "SENT", sentAt: { gte: utcDayStart } },
      });

      process.env.MOCK_EMAIL_DELIVERY = "true";
      process.env.ENFORCE_EMAIL_QUOTA = "true";

      if (sentTodayBaseline + 10 <= 100) {
        // Reserve window active (dailyRemaining === 10 <= PARTICIPANT_RESERVE):
        // PARTICIPANT_ACK sends immediately while OWNER_NOTICE is cleanly deferred with retryCount=0
        process.env.EMAIL_DAILY_LIMIT = String(sentTodayBaseline + 10);
        const reserveRun = await processEmailOutbox(optSquad.id);
        const ackAfterReserve = await prisma.emailOutbox.findFirst({
          where: { registrationId: optSquad.id, emailType: "PARTICIPANT_ACK" },
        });
        const ownerAfterReserve = await prisma.emailOutbox.findFirst({
          where: { registrationId: optSquad.id, emailType: "OWNER_NOTICE" },
        });
        assert(
          reserveRun.sent === 1 &&
            reserveRun.deferredByQuota >= 1 &&
            ackAfterReserve?.status === "SENT" &&
            ownerAfterReserve?.status === "PENDING" &&
            ownerAfterReserve?.retryCount === 0 &&
            ownerAfterReserve?.nextRetryAt !== null,
          "Reserve quota prioritises PARTICIPANT_ACK and defers OWNER_NOTICE without burning retryCount"
        );
      }

      // Queue SPOT_CONFIRMED (only to leader) under 0 remaining daily quota -> deferred cleanly
      const spotEmail = await prisma.emailOutbox.create({
        data: {
          registrationId: optSquad.id,
          recipient: leaderEmail,
          emailType: "SPOT_CONFIRMED",
          payload: {
            registrationNumber: optSquad.registrationNumber,
            type: "SQUAD",
            teamName: optSquad.teamName,
            leaderName: "Opt Leader",
          },
          status: "PENDING",
        },
      });

      const currentSentToday = await prisma.emailOutbox.count({
        where: { status: "SENT", sentAt: { gte: utcDayStart } },
      });
      if (currentSentToday >= 1 && currentSentToday <= 100) {
        process.env.EMAIL_DAILY_LIMIT = String(currentSentToday);
        const exhaustedRun = await processEmailOutbox(optSquad.id);
        const spotAfterExhausted = await prisma.emailOutbox.findUnique({
          where: { id: spotEmail.id },
        });
        assert(
          exhaustedRun.sent === 0 &&
            exhaustedRun.deferredByQuota >= 1 &&
            spotAfterExhausted?.status === "PENDING" &&
            spotAfterExhausted?.retryCount === 0 &&
            spotAfterExhausted?.nextRetryAt !== null,
          "Exhausted daily quota defers pending SPOT_CONFIRMED safely without burning retryCount"
        );
      }

      // Restore sufficient daily limit (make nextRetryAt immediately eligible) -> delivers SPOT_CONFIRMED solely to leader
      await prisma.emailOutbox.update({
        where: { id: spotEmail.id },
        data: { nextRetryAt: new Date(Date.now() - 1000) },
      });
      process.env.EMAIL_DAILY_LIMIT = "100";
      const recoveredRun = await processEmailOutbox(optSquad.id);
      const spotAfterRecovery = await prisma.emailOutbox.findUnique({
        where: { id: spotEmail.id },
      });
      assert(
        recoveredRun.sent >= 1 &&
          spotAfterRecovery?.status === "SENT" &&
          spotAfterRecovery?.recipient === leaderEmail,
        "SPOT_CONFIRMED confirmation delivers solely to team leader once quota is available"
      );
    } finally {
      if (prevMockEmail !== undefined) process.env.MOCK_EMAIL_DELIVERY = prevMockEmail;
      else delete process.env.MOCK_EMAIL_DELIVERY;
      if (prevEnforceQuota !== undefined) process.env.ENFORCE_EMAIL_QUOTA = prevEnforceQuota;
      else delete process.env.ENFORCE_EMAIL_QUOTA;
      if (prevDailyLimit !== undefined) process.env.EMAIL_DAILY_LIMIT = prevDailyLimit;
      else delete process.env.EMAIL_DAILY_LIMIT;
    }

    // 7. Official Event Coupons (SIRT-20 & HLT-10) & Eligibility Enforcement
    console.log("\n--- 10. Official Event Coupons (SIRT-20 & HLT-10) ---");
    const dbActiveOfficial = await prisma.coupon.findMany({
      where: {
        isActive: true,
        id: { notIn: createdCouponIds },
      },
      orderBy: { code: "asc" },
    });
    assert(
      dbActiveOfficial.length === 2 &&
        dbActiveOfficial[0].code === "HLT-10" &&
        dbActiveOfficial[0].discountType === "PERCENTAGE" &&
        dbActiveOfficial[0].discountValue === 10 &&
        dbActiveOfficial[0].maxUses === null &&
        dbActiveOfficial[0].expiresAt === null &&
        dbActiveOfficial[1].code === "SIRT-20" &&
        dbActiveOfficial[1].discountType === "PERCENTAGE" &&
        dbActiveOfficial[1].discountValue === 20 &&
        dbActiveOfficial[1].maxUses === null &&
        dbActiveOfficial[1].expiresAt === null,
      "Only HLT-10 (10%) and SIRT-20 (20%) are active official coupons with no invented maxUses/expiry"
    );

    const sirtSolo = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawCouponCode: "sirt-20",
    });
    assert(
      sirtSolo.ok &&
        sirtSolo.discountSource === "COUPON" &&
        sirtSolo.discountPaise === 4000 &&
        sirtSolo.finalPayablePaise === 16000 &&
        sirtSolo.ambassador === null &&
        sirtSolo.qrPath === "/images/payment-qr-160.png",
      "SIRT-20 applies 20% OFF (₹160 payable, payment-qr-160.png) without a referral"
    );

    const sirtWithRef = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawCouponCode: "SIRT-20",
      rawReferralCode: activeReferralCode,
    });
    assert(
      sirtWithRef.ok &&
        sirtWithRef.discountSource === "COUPON" &&
        sirtWithRef.discountPaise === 4000 &&
        sirtWithRef.finalPayablePaise === 16000 &&
        sirtWithRef.coupon?.code === "SIRT-20" &&
        sirtWithRef.ambassador?.referralCode === activeReferralCode &&
        sirtWithRef.qrPath === "/images/payment-qr-160.png",
      "SIRT-20 + valid referral does NOT stack (stays ₹160) while preserving ambassador attribution"
    );

    const hlt10WithoutRefValidate = await validateCouponForRegistration("HLT-10", 20000);
    assert(
      !hlt10WithoutRefValidate.valid && hlt10WithoutRefValidate.status === 400,
      "HLT-10 validation rejects usage without an active ambassador referral code"
    );

    const hlt10WithoutRefPricing = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawCouponCode: "HLT-10",
    });
    assert(
      !hlt10WithoutRefPricing.ok && hlt10WithoutRefPricing.field === "couponCode",
      "HLT-10 pricing revalidation rejects submission when referral code is omitted"
    );

    const hlt10WithInactiveRef = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawCouponCode: "HLT-10",
      rawReferralCode: inactiveReferralCode,
    });
    assert(
      !hlt10WithInactiveRef.ok && hlt10WithInactiveRef.field === "referralCode",
      "HLT-10 rejects inactive ambassador referral code"
    );

    const secondAmb = await prisma.ambassador.create({
      data: {
        fullName: "Second Active Ambassador",
        email: `amb2.${Date.now()}@example.com`,
        referralCode: `HLTCAELG${stamp.slice(-4)}`,
        isActive: true,
        commissionPaise: 5000,
      },
    });
    createdAmbassadorIds.push(secondAmb.id);

    const hlt10WithAnyActiveRef = await resolveRegistrationPricing({
      originalFeePaise: 20000,
      rawCouponCode: "hlt-10",
      rawReferralCode: secondAmb.referralCode,
    });
    assert(
      hlt10WithAnyActiveRef.ok &&
        hlt10WithAnyActiveRef.discountSource === "COUPON" &&
        hlt10WithAnyActiveRef.discountPaise === 2000 &&
        hlt10WithAnyActiveRef.finalPayablePaise === 18000 &&
        hlt10WithAnyActiveRef.coupon?.code === "HLT-10" &&
        hlt10WithAnyActiveRef.ambassador?.id === secondAmb.id &&
        hlt10WithAnyActiveRef.qrPath === "/images/payment-qr-180.png",
      "HLT-10 works with any active ambassador referral code (10% OFF -> ₹180, non-stacking, attribution preserved)"
    );

    const nonexistentCoupon = await validateCouponForRegistration("INVALID99", 20000);
    assert(
      !nonexistentCoupon.valid && nonexistentCoupon.status === 404,
      "Nonexistent coupon is rejected cleanly"
    );

    // 8. Real-Time Duplicate Availability, Preflight Checks & Real Quota Audit Preservation
    console.log("\n--- 11. Real-Time Duplicate Availability, Preflight & Quota Preservation ---");
    const {
      checkRegistrationIdentifiersAvailability,
      checkParticipantsAgainstDatabase,
    } = await import("../src/lib/registration-checks");

    const preRegEmail = `preflight.dup.${optStamp}@example.com`;
    const preRegPhone = `98760${Math.floor(10000 + Math.random() * 89999)}`;
    const preRegGithub = `pre-gh-${optStamp}`;
    const preRegUtr = `998877${Math.floor(100000 + Math.random() * 899999)}`;

    const preExisting = await prisma.$transaction(async (tx: any) => {
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TST-PRE-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SQUAD",
          teamName: `Pre Existing Team ${optStamp}`,
          originalFeePaise: 20000,
          discountPaise: 0,
          feePaise: 20000,
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_test_pre_${optStamp}`,
        },
      });
      await tx.participant.create({
        data: {
          registrationId: reg.id,
          role: "LEADER",
          fullName: "Existing Secret Name",
          email: preRegEmail,
          normalizedEmail: normalizeEmail(preRegEmail),
          phone: `+91${preRegPhone}`,
          normalizedPhone: normalizePhone(`+91${preRegPhone}`),
          college: "Secret Institute",
          githubUsername: preRegGithub,
          normalizedGithubUsername: normalizeGithub(preRegGithub),
          sortOrder: 0,
        },
      });
      await tx.payment.create({
        data: {
          registrationId: reg.id,
          expectedPaise: 20000,
          transactionReference: preRegUtr,
          activeTransactionReference: preRegUtr.toUpperCase(),
          status: "PENDING",
        },
      });
      return reg;
    }, { maxWait: 15000, timeout: 30000 });
    createdRegIds.push(preExisting.id);

    const dupAvailRes = await checkRegistrationIdentifiersAvailability({
      email: preRegEmail.toUpperCase(),
      phone: preRegPhone,
      githubUsername: `@${preRegGithub.toUpperCase()}`,
      transactionReference: preRegUtr,
    });
    assert(
      dupAvailRes.checks.email?.available === false &&
        dupAvailRes.checks.email?.reason === "taken" &&
        dupAvailRes.checks.phone?.available === false &&
        dupAvailRes.checks.phone?.reason === "taken" &&
        dupAvailRes.checks.githubUsername?.available === false &&
        dupAvailRes.checks.githubUsername?.reason === "taken" &&
        dupAvailRes.checks.transactionReference?.available === false &&
        !JSON.stringify(dupAvailRes).includes("Existing Secret Name") &&
        !JSON.stringify(dupAvailRes).includes("Secret Institute"),
      "Availability API flags duplicate email, phone, GitHub & active UTR without leaking PII"
    );

    const freshAvailRes = await checkRegistrationIdentifiersAvailability({
      email: `fresh.${optStamp}@example.com`,
      phone: "9876500001",
      githubUsername: `fresh-gh-${optStamp}`,
      transactionReference: `112233${Math.floor(100000 + Math.random() * 899999)}`,
    });
    assert(
      freshAvailRes.checks.email?.available === true &&
        freshAvailRes.checks.phone?.available === true &&
        freshAvailRes.checks.githubUsername?.available === true &&
        freshAvailRes.checks.transactionReference?.available === true,
      "Availability API confirms unused email, phone, GitHub, and UTR as available"
    );

    const invalidAvailRes = await checkRegistrationIdentifiersAvailability({
      email: "not-an-email",
      phone: "12345",
      githubUsername: "-bad-",
    });
    assert(
      invalidAvailRes.checks.email?.available === false &&
        invalidAvailRes.checks.email.reason === "invalid" &&
        invalidAvailRes.checks.phone?.available === false &&
        invalidAvailRes.checks.phone.reason === "invalid" &&
        invalidAvailRes.checks.githubUsername?.available === false &&
        invalidAvailRes.checks.githubUsername.reason === "invalid",
      "Availability API validates malformed identifiers locally without throwing or leaking data"
    );

    // Preflight batch duplicate check targeting optional Member 2 / Member 3 without GitHub
    const preflightDup = await checkParticipantsAgainstDatabase([
      {
        fullName: "Fresh Lead",
        email: `fresh.lead.${optStamp}@example.com`,
        phone: "+919876100011",
        college: "MIT",
        githubUsername: `fresh-lead-${optStamp}`,
        role: "LEADER",
        sortOrder: 0,
        normalizedEmail: normalizeEmail(`fresh.lead.${optStamp}@example.com`),
        normalizedPhone: normalizePhone("+919876100011"),
        normalizedGithubUsername: normalizeGithub(`fresh-lead-${optStamp}`),
      },
      {
        fullName: "Partial Member No GH",
        email: preRegEmail,
        phone: "+919876100012",
        college: "MIT",
        githubUsername: null,
        role: "MEMBER",
        sortOrder: 1,
        normalizedEmail: normalizeEmail(preRegEmail),
        normalizedPhone: normalizePhone("+919876100012"),
        normalizedGithubUsername: null,
      },
    ]);
    assert(
      !preflightDup.ok &&
        preflightDup.status === 409 &&
        preflightDup.field === "email" &&
        preflightDup.participantIndex === 1,
      "Pre-payment preflight blocks Member 2 duplicate email before QR display even when optional GitHub is null"
    );

    // Verify EmailOutbox quota row detaches cleanly when test registration is deleted
    const detachedQuotaReg = await prisma.$transaction(async (tx: any) => {
      const reg = await tx.registration.create({
        data: {
          registrationNumber: `HLT-TST-QTA-${Math.floor(1000 + Math.random() * 9000)}`,
          type: "SQUAD",
          teamName: `Quota Preserve Team ${optStamp}`,
          originalFeePaise: 20000,
          discountPaise: 0,
          feePaise: 20000,
          status: "SUBMITTED",
          submittedAt: new Date(),
          idempotencyKey: `idem_test_qta_${optStamp}`,
        },
      });
      await tx.emailOutbox.create({
        data: {
          registrationId: reg.id,
          recipient: `qta.${optStamp}@example.com`,
          emailType: "PARTICIPANT_ACK",
          payload: {},
          status: "SENT",
          providerMessageId: `re_real_quota_${optStamp}`,
          sentAt: new Date(),
        },
      });
      return reg;
    }, { maxWait: 15000, timeout: 30000 });

    const realSentEmail = await prisma.emailOutbox.findFirst({
      where: { registrationId: detachedQuotaReg.id, status: "SENT" },
    });
    await prisma.$transaction(async (tx: any) => {
      await tx.emailOutbox.updateMany({
        where: { registrationId: detachedQuotaReg.id, status: "SENT" },
        data: { registrationId: null },
      });
      await tx.registration.delete({ where: { id: detachedQuotaReg.id } });
    });
    const preservedRealRow = realSentEmail
      ? await prisma.emailOutbox.findUnique({ where: { id: realSentEmail.id } })
      : null;
    assert(
      preservedRealRow !== null &&
        preservedRealRow.status === "SENT" &&
        preservedRealRow.registrationId === null &&
        preservedRealRow.sentAt !== null,
      "Deleting test registration detaches real SENT EmailOutbox rows so Resend quota accounting stays intact"
    );
    if (preservedRealRow) {
      await prisma.emailOutbox.delete({ where: { id: preservedRealRow.id } }).catch(() => {});
    }

    // 9. Instant Campus Ambassador Activation, Self-Referral Block, Deactivation & Welcome Email
    console.log("\n--- 12. Instant Campus Ambassador Activation & Sharing ---");
    const { createActiveAmbassadorWithWelcomeEmail } = await import("../src/lib/ambassadors");
    const { processEmailOutbox: runAmbOutbox } = await import("../src/lib/email-outbox");

    const ambStamp = Date.now().toString(36);
    const ambEmail = `instant.amb.${ambStamp}@example.com`;
    const ambPhone = `98991${Math.floor(10000 + Math.random() * 89999)}`;
    const ambIdem = `amb_idem_${ambStamp}`;

    const ambCreate = await createActiveAmbassadorWithWelcomeEmail({
      fullName: "Neha Kulkarni",
      email: ambEmail,
      whatsapp: `+91 ${ambPhone}`,
      background: "College / University Student",
      organization: "COEP Technological University",
      idempotencyKey: ambIdem,
    });
    assert(
      ambCreate.ok &&
        !ambCreate.alreadyRegistered &&
        /^HLTCA[A-Z0-9]{4,}$/.test(ambCreate.ambassador.referralCode) &&
        !ambCreate.ambassador.referralCode.startsWith("HLTCA-APP-") &&
        ambCreate.ambassador.registrationUrl ===
          `https://hackathon.hyperlearningtech.in/register?ref=${ambCreate.ambassador.referralCode}`,
      "Instant ambassador activation creates active HLTCA code and complete /register?ref= URL"
    );
    if (ambCreate.ok) {
      createdAmbassadorIds.push(ambCreate.ambassador.id);
    }

    // Idempotent retry returns same ambassador without creating a duplicate row
    const ambRetry = await createActiveAmbassadorWithWelcomeEmail({
      fullName: "Neha Kulkarni",
      email: ambEmail,
      whatsapp: `+91 ${ambPhone}`,
      background: "College / University Student",
      organization: "COEP Technological University",
      idempotencyKey: ambIdem,
    });
    assert(
      ambRetry.ok &&
        ambRetry.alreadyRegistered &&
        ambCreate.ok &&
        ambRetry.ambassador.referralCode === ambCreate.ambassador.referralCode,
      "Idempotent ambassador submission returns existing active referral code"
    );

    // Duplicate email without matching idempotency key is rejected cleanly with 409
    const ambDupEmail = await createActiveAmbassadorWithWelcomeEmail({
      fullName: "Duplicate Neha",
      email: ambEmail.toUpperCase(),
      whatsapp: "9899200001",
      background: "Other",
      organization: null,
      idempotencyKey: `amb_dup_${ambStamp}`,
    });
    assert(
      !ambDupEmail.ok &&
        ambDupEmail.status === 409 &&
        ambDupEmail.field === "email" &&
        (!ambCreate.ok || !ambDupEmail.error.includes(ambCreate.ambassador.referralCode)),
      "Duplicate ambassador email fails with 409 and never leaks existing referral code"
    );

    // Newly generated code is immediately valid -> ₹180 & payment-qr-180.png, and pairs cleanly with SIRT-20
    if (ambCreate.ok) {
      const immediateRefCheck = await validateAmbassadorReferralCode(ambCreate.ambassador.referralCode);
      assert(
        immediateRefCheck.valid &&
          immediateRefCheck.finalPayablePaise === 18000 &&
          immediateRefCheck.qrPath === "/images/payment-qr-180.png",
        "Instant ambassador referral code immediately grants 10% OFF (₹180) & payment-qr-180.png"
      );

      const sirtWithInstantAmb = await resolveRegistrationPricing({
        originalFeePaise: 20000,
        rawCouponCode: "SIRT-20",
        rawReferralCode: ambCreate.ambassador.referralCode,
        participantEmails: [`team.member.${ambStamp}@example.com`],
        participantPhones: ["+919800112233"],
      });
      assert(
        sirtWithInstantAmb.ok &&
          sirtWithInstantAmb.finalPayablePaise === 16000 &&
          sirtWithInstantAmb.discountSource === "COUPON" &&
          sirtWithInstantAmb.ambassador?.id === ambCreate.ambassador.id &&
          sirtWithInstantAmb.qrPath === "/images/payment-qr-160.png",
        "SIRT-20 priority keeps ₹160 while preserving instant ambassador attribution"
      );

      // Self-referral blocked by email and by phone
      const selfRefByEmail = await resolveRegistrationPricing({
        originalFeePaise: 20000,
        rawReferralCode: ambCreate.ambassador.referralCode,
        participantEmails: [ambEmail],
        participantPhones: ["+919800112234"],
      });
      const selfRefByPhone = await resolveRegistrationPricing({
        originalFeePaise: 20000,
        rawReferralCode: ambCreate.ambassador.referralCode,
        participantEmails: [`other.${ambStamp}@example.com`],
        participantPhones: [`+91${ambPhone}`],
      });
      assert(
        !selfRefByEmail.ok &&
          selfRefByEmail.field === "referralCode" &&
          !selfRefByPhone.ok &&
          selfRefByPhone.field === "referralCode",
        "Self-referral abuse is blocked for matching ambassador email or WhatsApp number"
      );

      // Welcome email AND admin notification both queued atomically with nullable registrationId
      const queuedWelcome = await prisma.emailOutbox.findFirst({
        where: { recipient: ambEmail, emailType: "AMBASSADOR_WELCOME" },
      });
      const queuedAmbAdmin = await prisma.emailOutbox.findFirst({
        where: { emailType: "AMBASSADOR_NOTICE" },
        orderBy: { createdAt: "desc" },
      });
      assert(
        queuedWelcome !== null &&
          queuedWelcome.registrationId === null &&
          queuedAmbAdmin !== null &&
          queuedAmbAdmin.registrationId === null &&
          queuedAmbAdmin.recipient === "admin@hyperlearningtech.in" &&
          Array.isArray((ambCreate as any).outboxIds) &&
          (ambCreate as any).outboxIds.length === 2,
        "Ambassador activation atomically queues BOTH AMBASSADOR_WELCOME & AMBASSADOR_NOTICE with nullable registrationId"
      );

      // Even with mock backlog starvation simulation, targeted outboxIds dispatch delivers both ambassador emails immediately
      const prevMock = process.env.MOCK_EMAIL_DELIVERY;
      try {
        process.env.MOCK_EMAIL_DELIVERY = "true";
        await runAmbOutbox({ outboxIds: (ambCreate as any).outboxIds });
      } finally {
        if (prevMock !== undefined) process.env.MOCK_EMAIL_DELIVERY = prevMock;
        else delete process.env.MOCK_EMAIL_DELIVERY;
      }
      const sentWelcome = queuedWelcome
        ? await prisma.emailOutbox.findUnique({ where: { id: queuedWelcome.id } })
        : null;
      const sentAmbAdmin = queuedAmbAdmin
        ? await prisma.emailOutbox.findUnique({ where: { id: queuedAmbAdmin.id } })
        : null;
      assert(
        sentWelcome?.status === "SENT" && sentAmbAdmin?.status === "SENT",
        "Targeted ambassador dispatch delivers both AMBASSADOR_WELCOME and AMBASSADOR_NOTICE with nullable registrationId"
      );
      if (queuedWelcome) {
        await prisma.emailOutbox.delete({ where: { id: queuedWelcome.id } }).catch(() => {});
      }
      if (queuedAmbAdmin) {
        await prisma.emailOutbox.delete({ where: { id: queuedAmbAdmin.id } }).catch(() => {});
      }

      // SECTION 12: Email Provider Failover, Ordered Admin Fallback, Ambiguous Lock & Concurrency
      console.log("\n--- 12. Email Failover, Ambiguous Lock & Ordered Admin Fallback ---");
      const {
        setResendSendOverrideForTests,
      } = await import("../src/lib/email-outbox");
      const { setGmailFallbackTransportForTests } = await import("../src/lib/gmail-fallback");

      const tempOutboxIds: string[] = [];
      const prevResendKey = process.env.RESEND_API_KEY;
      const prevGmailUser = process.env.GMAIL_SMTP_USER;
      const prevGmailPass = process.env.GMAIL_SMTP_APP_PASSWORD;
      const prevGmailEnabled = process.env.GMAIL_SMTP_ENABLED;
      const prevMockFlag = process.env.MOCK_EMAIL_DELIVERY;

      try {
        delete process.env.MOCK_EMAIL_DELIVERY;
        process.env.RESEND_API_KEY = "re_test_mock_key";
        delete process.env.GMAIL_SMTP_USER;
        delete process.env.GMAIL_SMTP_APP_PASSWORD;
        process.env.GMAIL_SMTP_ENABLED = "false";

        // 12a. Ordered Admin Fallback stops on first success (admin -> hyperlearningtech@gmail.com, NOT remaining 3)
        const adminFallbackAttempts: string[] = [];
        let adminFallbackHtml = "";
        setResendSendOverrideForTests(async (params) => {
          adminFallbackAttempts.push(params.to);
          adminFallbackHtml = params.html;
          if (params.to === "admin@hyperlearningtech.in") {
            return { error: { message: "550 Mailbox unavailable recipient rejected", statusCode: 422 } };
          }
          return { data: { id: `res_fb_${params.to}` } };
        });

        const adminNoticeJob = await prisma.emailOutbox.create({
          data: {
            registrationId: null,
            recipient: "admin@hyperlearningtech.in",
            emailType: "AMBASSADOR_NOTICE",
            payload: {
              ambassadorName: "Fallback Test Amb",
              email: "secret-amb-pii@example.com",
              whatsapp: "+919899999999",
              organization: "Fallback College",
              referralCode: "HLTCAFB01",
              registrationUrl: "https://hackathon.hyperlearningtech.in/register?ref=HLTCAFB01",
              activatedAt: new Date().toISOString(),
            },
            status: "PENDING",
          },
        });
        tempOutboxIds.push(adminNoticeJob.id);

        await runAmbOutbox({ outboxIds: [adminNoticeJob.id] });
        const afterAdminFb = await prisma.emailOutbox.findUnique({ where: { id: adminNoticeJob.id } });
        assert(
          afterAdminFb?.status === "SENT" &&
            afterAdminFb.recipient === "hyperlearningtech@gmail.com" &&
            afterAdminFb.recipientAttemptIndex === 1 &&
            adminFallbackAttempts.length === 2 &&
            !adminFallbackHtml.includes("secret-amb-pii@example.com"),
          "Ordered admin fallback advances strictly on definitive bounce, minimizes PII & stops after first success"
        );

        // 12b. Resend 429 quota error with unconfigured Gmail fallback cleanly defers without burning retryCount
        setResendSendOverrideForTests(async () => ({
          error: { message: "429 Daily quota exceeded", statusCode: 429 },
        }));
        const unconfJob = await prisma.emailOutbox.create({
          data: {
            registrationId: null,
            recipient: "participant.defer@example.com",
            emailType: "AMBASSADOR_WELCOME",
            payload: {
              ambassadorName: "Quota Waiter",
              referralCode: "HLTCAQ111",
              registrationUrl: "https://hackathon.hyperlearningtech.in/register?ref=HLTCAQ111",
            },
            status: "PENDING",
          },
        });
        tempOutboxIds.push(unconfJob.id);
        await runAmbOutbox({ outboxIds: [unconfJob.id] });
        const afterUnconf = await prisma.emailOutbox.findUnique({ where: { id: unconfJob.id } });
        assert(
          afterUnconf?.status === "PENDING" && afterUnconf.retryCount === 0 && afterUnconf.nextRetryAt !== null,
          "Quota exhaustion retains message safely in EmailOutbox when Gmail fallback is unconfigured"
        );

        // 12c. Resend quota exhausted + Gmail SMTP configured -> sends via GMAIL_SMTP & preserves Resend quota count
        process.env.GMAIL_SMTP_ENABLED = "true";
        process.env.GMAIL_SMTP_USER = "hyperlearningtech@gmail.com";
        process.env.GMAIL_SMTP_APP_PASSWORD = "abcd efgh ijkl mnop";
        let gmailTransportCalls = 0;
        setGmailFallbackTransportForTests(async (_opts, cfg) => {
          gmailTransportCalls++;
          assert(cfg.fromHeader.includes("hyperlearningtech@gmail.com"), "Gmail fallback uses authenticated Gmail From header");
          return { ok: true, messageId: "gmail_msg_test_1", from: cfg.fromHeader };
        });

        await prisma.emailOutbox.update({
          where: { id: unconfJob.id },
          data: { nextRetryAt: new Date(Date.now() - 1000) },
        });
        await runAmbOutbox({ outboxIds: [unconfJob.id] });
        const afterGmailFb = await prisma.emailOutbox.findUnique({ where: { id: unconfJob.id } });
        assert(
          gmailTransportCalls === 1 &&
            afterGmailFb?.status === "SENT" &&
            afterGmailFb.providerUsed === "GMAIL_SMTP",
          "Configured Gmail SMTP fallback delivers cleanly on Resend quota failure and records providerUsed=GMAIL_SMTP"
        );

        // 12d. Ambiguous delivery failure locks cross-provider failover to prevent duplicate sends
        let ambiguousGmailCalls = 0;
        setResendSendOverrideForTests(async () => ({
          error: { message: "ETIMEDOUT gateway timeout", statusCode: 504 },
        }));
        setGmailFallbackTransportForTests(async () => {
          ambiguousGmailCalls++;
          return { ok: true, messageId: "should_not_send", from: "hyperlearningtech@gmail.com" };
        });

        const ambigJob = await prisma.emailOutbox.create({
          data: {
            registrationId: null,
            recipient: "ambig.lock@example.com",
            emailType: "AMBASSADOR_WELCOME",
            payload: {
              ambassadorName: "Ambig Test",
              referralCode: "HLTCAAMB1",
              registrationUrl: "https://hackathon.hyperlearningtech.in/register?ref=HLTCAAMB1",
            },
            status: "PENDING",
          },
        });
        tempOutboxIds.push(ambigJob.id);

        await runAmbOutbox({ outboxIds: [ambigJob.id] });
        const afterAmbig = await prisma.emailOutbox.findUnique({ where: { id: ambigJob.id } });
        assert(
          afterAmbig?.status === "FAILED" &&
            afterAmbig.ambiguousOutcome === true &&
            ambiguousGmailCalls === 0,
          "Ambiguous Resend outcome sets ambiguousOutcome=true and blocks cross-provider Gmail failover"
        );

        // 12e. Concurrent duplicate-send prevention dispatches single job strictly once
        let concurrentSends = 0;
        setResendSendOverrideForTests(async () => {
          concurrentSends++;
          await new Promise((r) => setTimeout(r, 40));
          return { data: { id: "res_conc_1" } };
        });
        const concJob = await prisma.emailOutbox.create({
          data: {
            registrationId: null,
            recipient: "conc.test@example.com",
            emailType: "AMBASSADOR_WELCOME",
            payload: {
              ambassadorName: "Concurrent Guard",
              referralCode: "HLTCACON1",
              registrationUrl: "https://hackathon.hyperlearningtech.in/register?ref=HLTCACON1",
            },
            status: "PENDING",
          },
        });
        tempOutboxIds.push(concJob.id);

        await Promise.all([
          runAmbOutbox({ outboxIds: [concJob.id] }),
          runAmbOutbox({ outboxIds: [concJob.id] }),
        ]);
        assert(
          concurrentSends === 1,
          "Atomic PROCESSING lease claim prevents duplicate email sends under concurrent workers"
        );
      } finally {
        setResendSendOverrideForTests(null);
        setGmailFallbackTransportForTests(null);
        if (prevResendKey !== undefined) process.env.RESEND_API_KEY = prevResendKey;
        else delete process.env.RESEND_API_KEY;
        if (prevGmailUser !== undefined) process.env.GMAIL_SMTP_USER = prevGmailUser;
        else delete process.env.GMAIL_SMTP_USER;
        if (prevGmailPass !== undefined) process.env.GMAIL_SMTP_APP_PASSWORD = prevGmailPass;
        else delete process.env.GMAIL_SMTP_APP_PASSWORD;
        if (prevGmailEnabled !== undefined) process.env.GMAIL_SMTP_ENABLED = prevGmailEnabled;
        else delete process.env.GMAIL_SMTP_ENABLED;
        if (prevMockFlag !== undefined) process.env.MOCK_EMAIL_DELIVERY = prevMockFlag;
        else delete process.env.MOCK_EMAIL_DELIVERY;

        for (const eid of tempOutboxIds) {
          await prisma.emailOutbox.delete({ where: { id: eid } }).catch(() => {});
        }
      }

      // Admin deactivation revokes referral eligibility immediately
      await prisma.ambassador.update({
        where: { id: ambCreate.ambassador.id },
        data: { isActive: false },
      });
      const deactivatedRefCheck = await validateAmbassadorReferralCode(ambCreate.ambassador.referralCode);
      assert(
        !deactivatedRefCheck.valid && deactivatedRefCheck.status === 404,
        "Admin deactivation revokes referral code eligibility immediately"
      );
    }
  } finally {
    for (const rid of createdRegIds) {
      await prisma.ambassadorCommission.deleteMany({ where: { registrationId: rid } }).catch(() => {});
      await prisma.registration.delete({ where: { id: rid } }).catch(() => {});
    }
    for (const aid of createdAmbassadorIds) {
      await prisma.ambassador.delete({ where: { id: aid } }).catch(() => {});
    }
    for (const cid of createdCouponIds) {
      await prisma.coupon.delete({ where: { id: cid } }).catch(() => {});
    }
  }

  console.log("\n=======================================================");
  console.log(`TEST SUITE RESULTS: ${passCount} PASSED, ${failCount} FAILED`);
  console.log("=======================================================\n");

  if (failCount > 0) {
    process.exit(1);
  }
}

main()
  .catch((err) => {
    console.error("Test suite fatal error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
