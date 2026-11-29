import { z } from "zod";
import { PROPOSAL_LIMITS } from "./constants";

/**
 * Normalise email: lowercase and trim.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/**
 * Normalise GitHub username: lowercase, trim, strip leading @.
 */
export function normalizeGithub(username: string): string {
  return username.trim().replace(/^@+/, "").toLowerCase();
}

/**
 * Clean GitHub username for display/API lookup while preserving case.
 */
export function cleanGithubUsername(username: string): string {
  return username.trim().replace(/^@+/, "");
}

/**
 * Extract up to 10 Indian mobile digits from typed or pasted input (supports +91, 91, or leading 0).
 */
export function extractIndianMobileDigits(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus91 = /^\+91/.test(trimmed);
  const digits = trimmed.replace(/\D/g, "");

  if (hasPlus91) {
    return digits.slice(2, 12);
  }
  if (digits.length >= 12 && digits.startsWith("91")) {
    return digits.slice(2, 12);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1, 11);
  }
  return digits.slice(0, 10);
}

/**
 * Normalise phone number to standard international format (e.g. +91XXXXXXXXXX for Indian numbers).
 */
export function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/[^\d+]/g, "").trim();
  if (!cleaned) return "";

  // If already starts with +, clean internal non-digits
  if (cleaned.startsWith("+")) {
    const digits = cleaned.slice(1).replace(/\D/g, "");
    return `+${digits}`;
  }

  // If 10 digits starting with 6-9, assume Indian standard mobile
  if (/^[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }

  // If 12 digits starting with 91 and standard mobile
  if (/^91[6-9]\d{9}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  // If 11 digits starting with 0
  if (/^0[6-9]\d{9}$/.test(cleaned)) {
    return `+91${cleaned.slice(1)}`;
  }

  return `+${cleaned}`;
}

export const FullNameSchema = z
  .string()
  .trim()
  .min(2, "Full name must be at least 2 characters")
  .max(100, "Full name must be at most 100 characters")
  .refine(
    (val) => /[\p{L}]/u.test(val) && /^[\p{L}\p{M}\p{N}\s.'\-,()]+$/u.test(val),
    "Enter a valid full name using letters and standard punctuation"
  );

export const CollegeSchema = z
  .string()
  .trim()
  .min(2, "College / Organisation must be at least 2 characters")
  .max(150, "College / Organisation must be at most 150 characters")
  .refine(
    (val) => /[\p{L}\p{N}]/u.test(val),
    "Enter a valid college or organisation name"
  );

export const GithubUsernameSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/^@+/, ""))
  .pipe(
    z
      .string()
      .min(1, "GitHub username is required")
      .max(39, "GitHub username must be at most 39 characters")
      .regex(
        /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/,
        "Invalid GitHub username (letters, numbers, and single hyphens only)"
      )
  );

export const PhoneSchema = z
  .string()
  .trim()
  .min(10, "Enter a 10-digit Indian mobile number")
  .max(20, "Phone number is too long")
  .refine((val) => {
    const normalized = normalizePhone(val);
    return /^\+91[6-9]\d{9}$/.test(normalized);
  }, "Enter a valid 10-digit Indian mobile number starting with 6, 7, 8, or 9");

export const EmailSchema = z
  .string()
  .trim()
  .email("Enter a valid email address")
  .max(254, "Email address is too long");

export const TeamNameSchema = z
  .string()
  .trim()
  .min(2, "Team name must be at least 2 characters")
  .max(80, "Team name must be at most 80 characters")
  .refine(
    (val) => /[\p{L}\p{N}]/u.test(val),
    "Team name must contain at least one letter or number"
  );

export const ProjectTitleSchema = z
  .string()
  .trim()
  .min(3, "Project title must be at least 3 characters")
  .max(120, "Project title must be at most 120 characters")
  .refine(
    (val) => /[\p{L}\p{N}]/u.test(val),
    "Enter a valid project title"
  );

export const TechStackSchema = z
  .string()
  .trim()
  .min(2, "Planned technology stack must be at least 2 characters")
  .max(200, "Planned technology stack must be at most 200 characters");

export const ProblemStatementSchema = z
  .string()
  .trim()
  .min(10, "Problem statement must be at least 10 characters")
  .max(4000, "Problem statement must be at most 4000 characters");

export const DisclosureSchema = z
  .string()
  .trim()
  .min(1, "Please provide a disclosure ('None' if not applicable)")
  .max(2500, "Disclosure must be at most 2500 characters");

export const TransactionReferenceSchema = z
  .string()
  .trim()
  .min(8, "UPI UTR / Transaction Reference must be at least 8 characters")
  .max(40, "UPI UTR / Transaction Reference must be at most 40 characters")
  .regex(
    /^(?=.*\d)[A-Za-z0-9][A-Za-z0-9_-]{7,39}$/,
    "Enter a valid UPI UTR / transaction reference (8–40 characters, includes digits, no spaces)"
  );

export const CouponCodeSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(
    z
      .string()
      .min(3, "Coupon code must be at least 3 characters")
      .max(32, "Coupon code must be at most 32 characters")
      .regex(/^[A-Z0-9][A-Z0-9_-]*$/, "Coupon code can only contain letters, numbers, hyphens, and underscores")
  );

export const ReferralCodeSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .pipe(
    z
      .string()
      .min(4, "Referral code must be at least 4 characters")
      .max(32, "Referral code must be at most 32 characters")
      .regex(/^[A-Z0-9][A-Z0-9_-]*$/, "Referral code can only contain letters, numbers, hyphens, and underscores")
  );

const emptyStringToNull = (val: unknown) =>
  typeof val === "string" && val.trim() === "" ? null : val;

export const ParticipantInputSchema = z.object({
  fullName: FullNameSchema,
  email: EmailSchema,
  phone: PhoneSchema,
  college: CollegeSchema,
  githubUsername: z.preprocess(emptyStringToNull, GithubUsernameSchema.optional().nullable()),
  role: z.enum(["LEADER", "MEMBER"]).default("MEMBER"),
  sortOrder: z.number().int().min(0).max(4).default(0),
});

function validateTeamAndParticipants(
  data: {
    type: "SOLO" | "SQUAD";
    teamName: string;
    participants: Array<{
      email: string;
      phone: string;
      githubUsername?: string | null;
    }>;
  },
  ctx: z.RefinementCtx
) {
  if (!data.teamName || data.teamName.trim().length < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["teamName"],
      message: "Team name is required (at least 2 characters)",
    });
  }

  if (data.type === "SOLO") {
    if (data.participants.length !== 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participants"],
        message: "Registration must have at least 1 participant",
      });
    }
  } else if (data.participants.length < 1 || data.participants.length > 4) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["participants"],
      message: "Squad registration must have between 1 and 4 participants",
    });
  }

  // Check intra-registration duplicates & leader GitHub requirement
  const emails = new Set<string>();
  const phones = new Set<string>();
  const githubs = new Set<string>();

  data.participants.forEach((p, idx) => {
    const normEmail = normalizeEmail(p.email);
    const normPhone = normalizePhone(p.phone);
    const hasGithub =
      typeof p.githubUsername === "string" && p.githubUsername.trim().length > 0;

    if (idx === 0 && !hasGithub) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participants", 0, "githubUsername"],
        message: "Team Leader's GitHub username is required",
      });
    }

    if (emails.has(normEmail)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participants", idx, "email"],
        message: `Email '${p.email}' is duplicated within this registration`,
      });
    }
    emails.add(normEmail);

    if (phones.has(normPhone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["participants", idx, "phone"],
        message: `Phone number is duplicated within this registration`,
      });
    }
    phones.add(normPhone);

    if (hasGithub) {
      const normGithub = normalizeGithub(p.githubUsername!);
      if (githubs.has(normGithub)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["participants", idx, "githubUsername"],
          message: `GitHub username '${p.githubUsername}' is duplicated within this registration`,
        });
      }
      githubs.add(normGithub);
    }
  });
}

export const RegistrationAvailabilitySchema = z
  .object({
    email: z.preprocess(emptyStringToNull, z.string().trim().max(254).optional().nullable()),
    phone: z.preprocess(emptyStringToNull, z.string().trim().max(24).optional().nullable()),
    githubUsername: z.preprocess(emptyStringToNull, z.string().trim().max(42).optional().nullable()),
    transactionReference: z.preprocess(emptyStringToNull, z.string().trim().max(45).optional().nullable()),
  })
  .refine(
    (d) => Boolean(d.email || d.phone || d.githubUsername || d.transactionReference),
    "At least one identifier is required for availability checking"
  );

export const RegistrationPreflightSchema = z
  .object({
    type: z.enum(["SOLO", "SQUAD"]),
    teamName: TeamNameSchema,
    couponCode: z.preprocess(emptyStringToNull, CouponCodeSchema.optional().nullable()),
    referralCode: z.preprocess(emptyStringToNull, ReferralCodeSchema.optional().nullable()),
    participants: z.array(ParticipantInputSchema),
  })
  .superRefine(validateTeamAndParticipants);

export const RegistrationSubmitSchema = z.object({
  type: z.enum(["SOLO", "SQUAD"]),
  teamName: TeamNameSchema,
  projectTitle: z.preprocess(emptyStringToNull, ProjectTitleSchema.optional().nullable()),
  techStack: z.preprocess(emptyStringToNull, TechStackSchema.optional().nullable()),
  problemStatement: z.preprocess(emptyStringToNull, ProblemStatementSchema.optional().nullable()),
  existingCodeDisclosure: z.preprocess(emptyStringToNull, DisclosureSchema.optional().nullable()),
  aiUsageDisclosure: z.preprocess(emptyStringToNull, DisclosureSchema.optional().nullable()),
  couponCode: z.preprocess(emptyStringToNull, CouponCodeSchema.optional().nullable()),
  referralCode: z.preprocess(emptyStringToNull, ReferralCodeSchema.optional().nullable()),
  transactionReference: TransactionReferenceSchema,
  consentAccepted: z.literal(true, {
    error: "Please accept the integrity and consent declaration",
  }),
  proposalFileId: z.string().uuid().optional().nullable(),
  proposal: z.object({
    storageKey: z
      .string()
      .trim()
      .regex(/^proposals\/uploads\/[a-f0-9]{32,64}\.(pdf|pptx)$/i, "Invalid proposal storage key format"),
    originalName: z.string().trim().min(1).max(255),
  }).optional().nullable(),
  turnstileToken: z.preprocess(emptyStringToNull, z.string().trim().max(2048).optional().nullable()),
  idempotencyKey: z.string().trim().min(8).max(128).optional().nullable(),
  participants: z.array(ParticipantInputSchema),
}).superRefine(validateTeamAndParticipants);

export const DraftSaveSchema = z.object({
  type: z.enum(["SOLO", "SQUAD"]).optional(),
  teamName: z.string().trim().max(80).optional().nullable(),
  projectTitle: z.string().trim().max(120).optional().nullable(),
  techStack: z.string().trim().max(200).optional().nullable(),
  problemStatement: z.string().trim().max(4000).optional().nullable(),
  existingCodeDisclosure: z.string().trim().max(2500).optional().nullable(),
  aiUsageDisclosure: z.string().trim().max(2500).optional().nullable(),
  transactionReference: z.string().trim().max(100).optional().nullable(),
  draftStep: z.number().int().min(1).max(5).optional(),
  participants: z.array(
    z.object({
      fullName: z.string().trim().max(100).optional().nullable(),
      email: z.string().trim().max(254).optional().nullable(),
      phone: z.string().trim().max(30).optional().nullable(),
      college: z.string().trim().max(150).optional().nullable(),
      githubUsername: z.string().trim().max(50).optional().nullable(),
      role: z.enum(["LEADER", "MEMBER"]).optional(),
      sortOrder: z.number().int().min(0).max(4).optional(),
    })
  ).optional(),
});

export const AdminLoginSchema = z.object({
  secret: z.string().min(1, "Password is required"),
});

export const AdminPaymentVerifySchema = z.object({
  verifiedBy: z.string().trim().max(100).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const AdminPaymentRejectSchema = z.object({
  note: z.string().trim().max(1000).optional(),
});

export const UploadUrlRequestSchema = z.object({
  filename: z
    .string()
    .trim()
    .min(1, "Filename is required")
    .max(255, "Filename is too long")
    .refine((name) => !name.includes("\0") && !name.includes(".."), "Invalid filename"),
  mimeType: z.string().trim().max(100).optional(),
  sizeBytes: z
    .number()
    .int()
    .positive("File size must be positive")
    .max(PROPOSAL_LIMITS.MAX_FILE_BYTES, "File exceeds 5 MB limit")
    .optional(),
});

export const AmbassadorApplySchema = z
  .object({
    fullName: FullNameSchema,
    email: EmailSchema,
    whatsapp: PhoneSchema,
    background: z.enum(["College / University Student", "Other"]),
    organization: z.preprocess(
      emptyStringToNull,
      z.string().trim().min(2, "College / Organization must be at least 2 characters").max(150).optional().nullable()
    ),
    consent: z.literal(true, {
      error: "Please agree to the Campus Ambassador Terms & Privacy Notice",
    }),
    idempotencyKey: z.preprocess(
      emptyStringToNull,
      z.string().trim().min(8).max(128).optional().nullable()
    ),
  })
  .superRefine((data, ctx) => {
    if (data.background === "College / University Student" && !data.organization) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["organization"],
        message: "College / University name is required",
      });
    }
  });
