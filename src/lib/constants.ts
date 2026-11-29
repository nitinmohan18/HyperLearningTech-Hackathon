export const EVENT_DETAILS = {
  name: "HyperLearningTech Winter Hackathon '26",
  dates: "26–27 December 2026",
  duration: "24 Hours",
  registrationDeadline: "25 December 2026",
  soloFeePaise: 20000, // Unified flat ₹200 Squad fee
  squadFeePaise: 20000, // ₹200
  referralDiscountPercent: 10, // 10% instant discount (₹20 off ₹200 -> ₹180)
  soloFeeFormatted: "₹200",
  squadFeeFormatted: "₹200",
  minSquadSize: 1,
  maxSquadSize: 4,
} as const;

export const COOKIE_NAMES = {
  DRAFT_TOKEN: "hlt_draft_token",
  ADMIN_SESSION: "hlt_admin_session",
} as const;

export const PROPOSAL_LIMITS = {
  MAX_FILE_BYTES: 5 * 1024 * 1024, // 5MB
  MAX_PAGES: 7,
  ALLOWED_MIME_TYPES: [
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ],
  ALLOWED_EXTENSIONS: [".pdf", ".pptx"],
} as const;

export const RATE_LIMITS = {
  LOGIN_ATTEMPTS: { points: 5, windowSeconds: 15 * 60 }, // 5 attempts per 15 min
  DRAFT_SAVE: { points: 60, windowSeconds: 60 }, // 60 updates per min
  AVAILABILITY_CHECK: { points: 30, windowSeconds: 60 }, // 30 availability checks per min
  AVAILABILITY_WINDOW_15M: { points: 150, windowSeconds: 15 * 60 }, // Anti-enumeration 15m ceiling
  PREFLIGHT_CHECK: { points: 20, windowSeconds: 60 }, // 20 pre-payment preflights per min
  FINAL_SUBMIT: { points: 10, windowSeconds: 60 }, // 10 submit attempts per min
  UPLOAD_REQUEST: { points: 10, windowSeconds: 60 }, // 10 upload urls per min
  GITHUB_SEARCH: { points: 40, windowSeconds: 60 }, // 40 github lookups per min
  COUPON_VALIDATE: { points: 20, windowSeconds: 60 }, // 20 coupon validations per min
  REFERRAL_VALIDATE: { points: 20, windowSeconds: 60 }, // 20 referral validations per min
  AMBASSADOR_APPLY: { points: 5, windowSeconds: 10 * 60 }, // 5 instant ambassador registrations per 10 min
} as const;

export const EMAIL_QUOTA = {
  DAILY_LIMIT: 100, // Resend free tier: 100 emails/day
  MONTHLY_LIMIT: 3000, // Resend free tier: 3,000 emails/month
  PARTICIPANT_RESERVE: 10, // Reserve last 10 daily slots for participant-facing emails
} as const;
