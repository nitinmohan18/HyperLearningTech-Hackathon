"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Users,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Copy,
  X,
} from "lucide-react";
import { event } from "@/data/event";
import {
  saveLocalDraft,
  getLocalDraft,
  clearLocalDraft,
} from "@/lib/idb-draft";
import {
  CollegeSchema,
  CouponCodeSchema,
  EmailSchema,
  FullNameSchema,
  GithubUsernameSchema,
  PhoneSchema,
  ReferralCodeSchema,
  RegistrationSubmitSchema,
  TeamNameSchema,
  TransactionReferenceSchema,
  cleanGithubUsername,
  extractIndianMobileDigits,
  normalizeEmail,
  normalizeGithub,
  normalizePhone,
} from "@/lib/validations";
import {
  GitHubUsernameInput,
  type GithubVerificationState,
} from "@/components/registration/GitHubUsernameInput";
import { ProposalUploadField } from "@/components/registration/ProposalUploadField";

const steps = [
  { id: 1, title: "Type", label: "Entry Type" },
  { id: 2, title: "Lead", label: "Participant" },
  { id: 3, title: "Squad", label: "Members" },
  { id: 4, title: "Proposal", label: "Proposal" },
  { id: 5, title: "Review", label: "Summary" },
];

type FieldKey =
  | "fullName"
  | "email"
  | "phone"
  | "college"
  | "github"
  | "teamName"
  | "member2Name"
  | "member2Email"
  | "member2Phone"
  | "member2Github"
  | "member3Name"
  | "member3Email"
  | "member3Phone"
  | "member3Github"
  | "member4Name"
  | "member4Email"
  | "member4Phone"
  | "member4Github"
  | "proposalPdf"
  | "referralCode"
  | "couponCode"
  | "transactionReference"
  | "consentAccepted";

type GithubFieldKey = "github" | "member2Github" | "member3Github" | "member4Github";
type FieldErrors = Partial<Record<FieldKey, string>>;

type ReferralValidationState =
  | { status: "idle" }
  | { status: "checking" }
  | {
      status: "valid";
      code: string;
      ambassadorName: string;
      originalFeePaise: number;
      discountPaise: number;
      finalPayablePaise: number;
      originalFeeFormatted: string;
      discountFormatted: string;
      finalPayableFormatted: string;
      qrPath: string;
    }
  | { status: "invalid"; code: string; message: string };

type CouponValidationState =
  | { status: "idle" }
  | { status: "checking" }
  | {
      status: "applied";
      code: string;
      description: string | null;
      originalFeePaise: number;
      discountPaise: number;
      finalPayablePaise: number;
      originalFeeFormatted: string;
      discountFormatted: string;
      finalPayableFormatted: string;
      qrPath: string;
    }
  | { status: "invalid"; code: string; message: string };

const FIELD_STEP: Record<FieldKey, number> = {
  fullName: 2,
  email: 2,
  phone: 2,
  college: 2,
  github: 2,
  teamName: 3,
  member2Name: 3,
  member2Email: 3,
  member2Phone: 3,
  member2Github: 3,
  member3Name: 3,
  member3Email: 3,
  member3Phone: 3,
  member3Github: 3,
  member4Name: 3,
  member4Email: 3,
  member4Phone: 3,
  member4Github: 3,
  proposalPdf: 4,
  referralCode: 5,
  couponCode: 5,
  transactionReference: 5,
  consentAccepted: 5,
};

const PHONE_FIELDS = new Set<FieldKey>([
  "phone",
  "member2Phone",
  "member3Phone",
  "member4Phone",
]);

function mapBackendFieldToKey(
  field: string,
  participantIndex?: number
): FieldKey | null {
  if (typeof participantIndex === "number" && participantIndex >= 0 && participantIndex <= 3) {
    if (participantIndex === 0) {
      if (field === "fullName") return "fullName";
      if (field === "email") return "email";
      if (field === "phone") return "phone";
      if (field === "college") return "college";
      if (field === "githubUsername") return "github";
    } else {
      const prefix = `member${participantIndex + 1}` as "member2" | "member3" | "member4";
      if (field === "fullName") return `${prefix}Name` as FieldKey;
      if (field === "email") return `${prefix}Email` as FieldKey;
      if (field === "phone") return `${prefix}Phone` as FieldKey;
      if (field === "githubUsername") return `${prefix}Github` as FieldKey;
    }
  }

  const directMap: Record<string, FieldKey> = {
    fullName: "fullName",
    email: "email",
    phone: "phone",
    college: "college",
    githubUsername: "github",
    teamName: "teamName",
    proposal: "proposalPdf",
    referralCode: "referralCode",
    couponCode: "couponCode",
    transactionReference: "transactionReference",
    consentAccepted: "consentAccepted",
  };
  return directMap[field] ?? null;
}

function uploadFileWithProgress(
  uploadUrl: string,
  file: File,
  contentType: string,
  onProgress: (percent: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        reject(new Error("Failed to upload proposal deck to private storage. Please try again."));
      }
    };
    xhr.onerror = () => {
      reject(new Error("Network error while uploading proposal deck. Please try again."));
    };
    xhr.send(file);
  });
}

type AvailabilityFieldKind =
  | "email"
  | "phone"
  | "githubUsername"
  | "transactionReference";

const AVAILABILITY_FIELD_KIND: Partial<Record<FieldKey, AvailabilityFieldKind>> = {
  email: "email",
  phone: "phone",
  github: "githubUsername",
  member2Email: "email",
  member2Phone: "phone",
  member2Github: "githubUsername",
  member3Email: "email",
  member3Phone: "phone",
  member3Github: "githubUsername",
  member4Email: "email",
  member4Phone: "phone",
  member4Github: "githubUsername",
  transactionReference: "transactionReference",
};

type AvailabilityState =
  | { status: "checking"; normalizedValue: string }
  | { status: "available"; normalizedValue: string }
  | { status: "taken"; normalizedValue: string; message: string }
  | { status: "error"; normalizedValue: string };

type PreflightState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "verified"; signature: string }
  | { status: "blocked"; message: string };

const AVAILABILITY_CACHE_TTL_MS = 90_000;

function getNormalizedAvailabilityValue(
  kind: AvailabilityFieldKind,
  rawValue: string
): string {
  if (kind === "email") return normalizeEmail(rawValue);
  if (kind === "phone") return normalizePhone(rawValue);
  if (kind === "githubUsername") return normalizeGithub(rawValue);
  return rawValue.trim().toUpperCase();
}

function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs text-red-400">
      {message}
    </p>
  );
}

function FieldAvailabilityHint({
  state,
  hasError,
  availableText = "Available",
}: {
  state?: AvailabilityState;
  hasError?: boolean;
  availableText?: string;
}) {
  if (hasError || !state) return null;
  if (state.status === "checking") {
    return (
      <p className="mt-1 flex items-center gap-1 text-[11px] text-[#9e8e7c]">
        <Loader2 size={11} className="animate-spin" /> Checking availability...
      </p>
    );
  }
  if (state.status === "available") {
    return (
      <p className="mt-1 flex items-center gap-1 text-[11px] text-emerald-400/90">
        <Check size={11} /> {availableText}
      </p>
    );
  }
  return null;
}

export default function RegisterPage() {
  const [step, setStep] = useState(1);
  const [type, setType] = useState<"Squad">("Squad");
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [submittedData, setSubmittedData] = useState<{
    registrationNumber: string;
    teamName: string;
    paymentStatus: string;
    emailStatus: "SENT" | "QUEUED" | "RETRY_SCHEDULED";
  } | null>(null);

  const [loadingDraft, setLoadingDraft] = useState(true);
  const [savingDraft, setSavingDraft] = useState(false);
  const [advancingStep, setAdvancingStep] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [availabilityStates, setAvailabilityStates] = useState<
    Partial<Record<FieldKey, AvailabilityState>>
  >({});
  const [preflightState, setPreflightState] = useState<PreflightState>({
    status: "idle",
  });
  const [githubStates, setGithubStates] = useState<
    Partial<Record<GithubFieldKey, GithubVerificationState>>
  >({});

  const availabilityCacheRef = useRef<
    Map<string, { available: boolean; message?: string; expiresAt: number }>
  >(new Map());
  const availabilityTimersRef = useRef<Partial<Record<FieldKey, number>>>({});
  const availabilityAbortRefs = useRef<Partial<Record<FieldKey, AbortController>>>({});
  const availabilityReqIdRefs = useRef<Partial<Record<FieldKey, number>>>({});
  const availabilityLatestRef = useRef(availabilityStates);
  availabilityLatestRef.current = availabilityStates;

  // Referral & coupon state (Step 5)
  const [referralState, setReferralState] = useState<ReferralValidationState>({
    status: "idle",
  });
  const [couponInput, setCouponInput] = useState("");
  const [couponState, setCouponState] = useState<CouponValidationState>({
    status: "idle",
  });
  const [qrLoadError, setQrLoadError] = useState<string | null>(null);
  const [paymentAmountNotice, setPaymentAmountNotice] = useState<string | null>(null);
  const [showCheckoutDetails, setShowCheckoutDetails] = useState(false);
  const [showReferralInput, setShowReferralInput] = useState(false);
  const [showCouponInput, setShowCouponInput] = useState(false);
  const [copiedUpi, setCopiedUpi] = useState(false);

  // Proposal upload state
  const [proposalFile, setProposalFile] = useState<File | null>(null);
  const [proposalFileInfo, setProposalFileInfo] = useState<{
    id?: string;
    originalName: string;
    sizeBytes: number;
    pageCount?: number;
  } | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

  const [formData, setFormData] = useState({
    fullName: "",
    email: "",
    phone: "",
    college: "",
    github: "",
    teamName: "",
    teamLeader: "",
    // Member 2
    member2Name: "",
    member2Email: "",
    member2Phone: "",
    member2College: "",
    member2Github: "",
    // Member 3 (Optional)
    member3Name: "",
    member3Email: "",
    member3Phone: "",
    member3College: "",
    member3Github: "",
    // Member 4 (Optional)
    member4Name: "",
    member4Email: "",
    member4Phone: "",
    member4College: "",
    member4Github: "",
    // Step 5 referral, coupon & payment
    referralCode: "",
    couponCode: "",
    transactionReference: "",
  });

  const txRefLatest = useRef(formData.transactionReference);
  txRefLatest.current = formData.transactionReference;

  const activePayablePaiseCurrent =
    couponState.status === "applied"
      ? couponState.finalPayablePaise
      : referralState.status === "valid"
      ? referralState.finalPayablePaise
      : 20000;
  const activePayablePaiseRef = useRef(activePayablePaiseCurrent);
  activePayablePaiseRef.current = activePayablePaiseCurrent;

  const formatRupeesLabel = (paise: number) => `₹${Math.round(paise / 100)}`;

  const handleCopyUpi = () => {
    void navigator.clipboard?.writeText("singhshivraj89969@okaxis");
    setCopiedUpi(true);
    window.setTimeout(() => setCopiedUpi(false), 2000);
  };

  const handlePayableTransition = (
    prevPaise: number,
    nextPaise: number,
    isInitialLoad?: boolean
  ) => {
    if (isInitialLoad || prevPaise === nextPaise) return;
    const previousUtr = txRefLatest.current.trim();
    if (previousUtr.length > 0) {
      setFormData((prev) => ({ ...prev, transactionReference: "" }));
      setFieldErrors((prev) => {
        if (!prev.transactionReference) return prev;
        const next = { ...prev };
        delete next.transactionReference;
        return next;
      });
      setPaymentAmountNotice(
        `Your payable amount changed from ${formatRupeesLabel(prevPaise)} to ${formatRupeesLabel(
          nextPaise
        )}, so your entered UTR (${previousUtr}) was cleared. Verify you are paying ${formatRupeesLabel(
          nextPaise
        )} before entering a new UTR. If you already paid ${formatRupeesLabel(
          prevPaise
        )} with UTR ${previousUtr}, do not pay again — contact support at admin@hyperlearningtech.in with that UTR for reconciliation.`
      );
    }
  };

  const clearReferralDependentCoupon = (): boolean => {
    if (
      couponState.status === "applied" &&
      couponState.code === "HLT-10"
    ) {
      const msg = "Coupon HLT-10 requires an active Campus Ambassador referral code.";
      setShowCouponInput(true);
      setCouponState({ status: "invalid", code: couponState.code, message: msg });
      setFormData((prev) => ({ ...prev, couponCode: "" }));
      setFieldErrors((prev) => ({ ...prev, couponCode: msg }));
      return true;
    }
    return false;
  };

  const validateReferralWithServer = async (
    rawCode: string,
    options?: { isInitialLoad?: boolean }
  ): Promise<boolean> => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      const prevPayable = activePayablePaiseRef.current;
      const clearedDependent = clearReferralDependentCoupon();
      const nextPayable =
        couponState.status === "applied" && !clearedDependent
          ? couponState.finalPayablePaise
          : 20000;
      setReferralState({ status: "idle" });
      handlePayableTransition(prevPayable, nextPayable, options?.isInitialLoad);
      setFieldErrors((prev) => {
        if (!prev.referralCode) return prev;
        const next = { ...prev };
        delete next.referralCode;
        return next;
      });
      return true;
    }

    const parsed = ReferralCodeSchema.safeParse(cleaned);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Invalid referral code format.";
      const clearedDependent = clearReferralDependentCoupon();
      if (clearedDependent) {
        handlePayableTransition(activePayablePaiseRef.current, 20000, options?.isInitialLoad);
      }
      setReferralState({ status: "invalid", code: cleaned, message: msg });
      setFieldErrors((prev) => ({ ...prev, referralCode: msg }));
      return false;
    }

    setReferralState({ status: "checking" });
    setQrLoadError(null);
    setFieldErrors((prev) => {
      if (!prev.referralCode) return prev;
      const next = { ...prev };
      delete next.referralCode;
      return next;
    });

    try {
      const prevPayable = activePayablePaiseRef.current;
      const res = await fetch("/api/referrals/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referralCode: cleaned }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.valid) {
        const nextReferralPayable =
          typeof data.finalPayablePaise === "number" ? data.finalPayablePaise : 18000;
        const effectiveNextPayable =
          couponState.status === "applied"
            ? couponState.finalPayablePaise
            : nextReferralPayable;

        setFormData((prev) => ({ ...prev, referralCode: data.referralCode }));
        setReferralState({
          status: "valid",
          code: data.referralCode,
          ambassadorName: data.ambassadorName,
          originalFeePaise: data.originalFeePaise ?? 20000,
          discountPaise: data.discountPaise ?? 2000,
          finalPayablePaise: nextReferralPayable,
          originalFeeFormatted: data.originalFeeFormatted ?? "₹200",
          discountFormatted: data.discountFormatted ?? "₹20",
          finalPayableFormatted: data.finalPayableFormatted ?? "₹180",
          qrPath: data.qrPath ?? "/images/payment-qr-180.png",
        });
        handlePayableTransition(
          prevPayable,
          effectiveNextPayable,
          options?.isInitialLoad
        );
        setFieldErrors((prev) => {
          if (!prev.referralCode) return prev;
          const next = { ...prev };
          delete next.referralCode;
          return next;
        });
        return true;
      }

      const msg = data?.error || "Invalid or inactive referral code.";
      const clearedDependent = clearReferralDependentCoupon();
      if (clearedDependent) {
        handlePayableTransition(prevPayable, 20000, options?.isInitialLoad);
      }
      setReferralState({ status: "invalid", code: cleaned, message: msg });
      setFieldErrors((prev) => ({ ...prev, referralCode: msg }));
      return false;
    } catch {
      const msg = "Unable to verify referral code right now. Please try again.";
      setReferralState({ status: "invalid", code: cleaned, message: msg });
      setFieldErrors((prev) => ({ ...prev, referralCode: msg }));
      return false;
    }
  };

  const handleRemoveReferral = () => {
    const prevPayable = activePayablePaiseRef.current;
    const clearedDependent = clearReferralDependentCoupon();
    const nextPayable =
      couponState.status === "applied" && !clearedDependent
        ? couponState.finalPayablePaise
        : 20000;
    const nextFormData = {
      ...formData,
      referralCode: "",
      ...(clearedDependent ? { couponCode: "" } : {}),
    };
    setReferralState({ status: "idle" });
    setQrLoadError(null);
    setShowReferralInput(false);
    setFormData(nextFormData);
    setFieldErrors((prev) => {
      if (!prev.referralCode && !clearedDependent) return prev;
      const next = { ...prev };
      delete next.referralCode;
      return next;
    });
    handlePayableTransition(prevPayable, nextPayable);
    if (step === 5) {
      void runPrePaymentPreflight(nextFormData, {
        referralOverride: null,
        ...(clearedDependent ? { couponOverride: null } : {}),
      });
    }
  };

  const applyCouponWithServer = async (
    rawCode: string,
    options?: { isInitialLoad?: boolean; referralCodeOverride?: string }
  ): Promise<boolean> => {
    const cleaned = rawCode.trim().toUpperCase();
    if (!cleaned) {
      setFieldErrors((prev) => ({
        ...prev,
        couponCode: "Enter a coupon code to apply.",
      }));
      return false;
    }

    const parsed = CouponCodeSchema.safeParse(cleaned);
    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message || "Invalid coupon code format.";
      setCouponState({ status: "invalid", code: cleaned, message: msg });
      setFieldErrors((prev) => ({ ...prev, couponCode: msg }));
      return false;
    }

    setCouponState({ status: "checking" });
    setQrLoadError(null);
    setFieldErrors((prev) => {
      if (!prev.couponCode) return prev;
      const next = { ...prev };
      delete next.couponCode;
      return next;
    });

    const activeReferralForCheck =
      options?.referralCodeOverride !== undefined
        ? options.referralCodeOverride.trim().toUpperCase()
        : referralState.status === "valid"
          ? referralState.code
          : formData.referralCode.trim().toUpperCase();

    try {
      const prevPayable = activePayablePaiseRef.current;
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: cleaned,
          ...(activeReferralForCheck ? { referralCode: activeReferralForCheck } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.valid) {
        setCouponInput(data.code);
        setFormData((prev) => ({ ...prev, couponCode: data.code }));
        setCouponState({
          status: "applied",
          code: data.code,
          description: data.description ?? null,
          originalFeePaise: data.originalFeePaise,
          discountPaise: data.discountPaise,
          finalPayablePaise: data.finalPayablePaise,
          originalFeeFormatted: data.originalFeeFormatted,
          discountFormatted: data.discountFormatted,
          finalPayableFormatted: data.finalPayableFormatted,
          qrPath: data.qrPath,
        });
        handlePayableTransition(
          prevPayable,
          data.finalPayablePaise,
          options?.isInitialLoad
        );
        setFieldErrors((prev) => {
          if (!prev.couponCode) return prev;
          const next = { ...prev };
          delete next.couponCode;
          return next;
        });
        return true;
      }

      const msg = data?.error || "Unable to apply this coupon code.";
      setFormData((prev) => ({ ...prev, couponCode: "" }));
      setCouponState({ status: "invalid", code: cleaned, message: msg });
      setFieldErrors((prev) => ({ ...prev, couponCode: msg }));
      return false;
    } catch {
      const msg = "Unable to validate coupon right now. Please try again.";
      setCouponState({ status: "invalid", code: cleaned, message: msg });
      setFieldErrors((prev) => ({ ...prev, couponCode: msg }));
      return false;
    }
  };

  const handleRemoveCoupon = () => {
    const prevPayable = activePayablePaiseRef.current;
    const nextPayable =
      referralState.status === "valid" ? referralState.finalPayablePaise : 20000;
    const nextFormData = { ...formData, couponCode: "" };
    setCouponInput("");
    setCouponState({ status: "idle" });
    setQrLoadError(null);
    setShowCouponInput(false);
    setFormData(nextFormData);
    setFieldErrors((prev) => {
      if (!prev.couponCode) return prev;
      const next = { ...prev };
      delete next.couponCode;
      return next;
    });
    handlePayableTransition(prevPayable, nextPayable);
    if (step === 5) {
      void runPrePaymentPreflight(nextFormData, { couponOverride: null });
    }
  };

  // Load active draft from IndexedDB and query-param referral code (?ref=...) on mount
  useEffect(() => {
    async function loadDraft() {
      let effectiveRef = "";
      let draftCoupon = "";

      try {
        const urlParams = new URLSearchParams(window.location.search);
        const refFromQuery = urlParams.get("ref")?.trim().toUpperCase() || "";
        const d = await getLocalDraft();
        const draftRef = d?.formData?.referralCode?.trim().toUpperCase() || "";
        draftCoupon = d?.formData?.couponCode?.trim().toUpperCase() || "";
        effectiveRef = refFromQuery || draftRef;

        if (d) {
          setType("Squad");
          const restoredFormData = {
            ...formData,
            ...(d.formData
              ? {
                  fullName: d.formData.fullName ?? formData.fullName,
                  email: d.formData.email ?? formData.email,
                  phone: extractIndianMobileDigits(d.formData.phone || ""),
                  college: d.formData.college ?? formData.college,
                  github: cleanGithubUsername(d.formData.github || ""),
                  teamName: d.formData.teamName ?? formData.teamName,
                  teamLeader: d.formData.teamLeader ?? formData.teamLeader,
                  member2Name: d.formData.member2Name ?? formData.member2Name,
                  member2Email: d.formData.member2Email ?? formData.member2Email,
                  member2Phone: extractIndianMobileDigits(d.formData.member2Phone || ""),
                  member2College: d.formData.member2College ?? formData.member2College,
                  member2Github: cleanGithubUsername(d.formData.member2Github || ""),
                  member3Name: d.formData.member3Name ?? formData.member3Name,
                  member3Email: d.formData.member3Email ?? formData.member3Email,
                  member3Phone: extractIndianMobileDigits(d.formData.member3Phone || ""),
                  member3College: d.formData.member3College ?? formData.member3College,
                  member3Github: cleanGithubUsername(d.formData.member3Github || ""),
                  member4Name: d.formData.member4Name ?? formData.member4Name,
                  member4Email: d.formData.member4Email ?? formData.member4Email,
                  member4Phone: extractIndianMobileDigits(d.formData.member4Phone || ""),
                  member4College: d.formData.member4College ?? formData.member4College,
                  member4Github: cleanGithubUsername(d.formData.member4Github || ""),
                  referralCode: effectiveRef,
                  couponCode: draftCoupon,
                  transactionReference:
                    d.formData.transactionReference ?? formData.transactionReference,
                }
              : effectiveRef
                ? { referralCode: effectiveRef }
                : {}),
          };

          if (d.formData) {
            setFormData(restoredFormData);
          } else if (effectiveRef) {
            setFormData((prev) => ({ ...prev, referralCode: effectiveRef }));
          }
          // Opening a referral URL (?ref=...) always lands directly on Step 1 while keeping saved draft fields
          if (refFromQuery) {
            setStep(1);
          } else if (d.step && d.step >= 1 && d.step <= 5) {
            setStep(d.step);
          }

          if (d.proposalFile?.blob) {
            const reconstructed = new File(
              [d.proposalFile.blob],
              d.proposalFile.name,
              {
                type: d.proposalFile.type,
                lastModified: d.proposalFile.lastModified || Date.now(),
              }
            );
            setProposalFile(reconstructed);
            setProposalFileInfo({
              originalName: d.proposalFile.name,
              sizeBytes: d.proposalFile.size,
              pageCount: d.proposalFile.pageCount,
            });
          }

          if (effectiveRef) {
            setShowReferralInput(true);
          }
          if (draftCoupon) {
            setCouponInput(draftCoupon);
            setShowCouponInput(true);
          }

          setLoadingDraft(false);

          if (effectiveRef) {
            await validateReferralWithServer(effectiveRef, { isInitialLoad: true });
          }
          if (draftCoupon) {
            await applyCouponWithServer(draftCoupon, {
              isInitialLoad: true,
              referralCodeOverride: effectiveRef || undefined,
            });
          }

          if (d.step === 5 && !refFromQuery) {
            await runPrePaymentPreflight(restoredFormData, {
              couponOverride: draftCoupon || null,
              referralOverride: effectiveRef || null,
            });
          }
          return;
        } else if (effectiveRef) {
          setFormData((prev) => ({ ...prev, referralCode: effectiveRef }));
        }

        if (effectiveRef) {
          setShowReferralInput(true);
        }
        if (draftCoupon) {
          setCouponInput(draftCoupon);
          setShowCouponInput(true);
        }
      } catch (err) {
        console.warn("Failed to load local IndexedDB draft:", err);
      } finally {
        setLoadingDraft(false);
      }

      if (effectiveRef) {
        await validateReferralWithServer(effectiveRef, { isInitialLoad: true });
      }
      if (draftCoupon) {
        await applyCouponWithServer(draftCoupon, {
          isInitialLoad: true,
          referralCodeOverride: effectiveRef || undefined,
        });
      }
    }
    loadDraft();

    return () => {
      for (const timer of Object.values(availabilityTimersRef.current)) {
        if (timer) window.clearTimeout(timer);
      }
      for (const controller of Object.values(availabilityAbortRefs.current)) {
        controller?.abort();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Save draft locally to IndexedDB helper
  const persistLocalDraft = (
    customStep?: number,
    customFile?: File | null
  ) => {
    const fileToPersist = customFile !== undefined ? customFile : proposalFile;
    setSavingDraft(true);
    saveLocalDraft({
      type,
      step: customStep ?? step,
      formData,
      proposalFile: fileToPersist
        ? {
            name: fileToPersist.name,
            size: fileToPersist.size,
            type: fileToPersist.type,
            lastModified: fileToPersist.lastModified,
            blob: fileToPersist,
            pageCount: proposalFileInfo?.pageCount,
          }
        : null,
    }).finally(() => {
      setTimeout(() => setSavingDraft(false), 400);
    });
  };

  // Debounced auto-persist on form changes (purely local, zero network calls)
  useEffect(() => {
    if (loadingDraft) return;
    const timer = setTimeout(() => {
      persistLocalDraft();
    }, 300);
    return () => clearTimeout(timer);
  }, [formData, type, step, proposalFile, loadingDraft]);

  const inputClass = (field: FieldKey, extra = "") =>
    `input mt-1.5 ${
      fieldErrors[field]
        ? "border-red-500/75 focus:border-red-400 focus:ring-red-500/30"
        : ""
    } ${extra}`.trim();

  const validateSingleField = (
    field: FieldKey,
    data: typeof formData,
    consent: boolean,
    ghVerifyStates: Partial<Record<GithubFieldKey, GithubVerificationState>>,
    availStates: Partial<Record<FieldKey, AvailabilityState>> = availabilityLatestRef.current
  ): string | undefined => {
    const isMemberActive = (prefix: "member2" | "member3" | "member4") =>
      [
        data[`${prefix}Name`],
        data[`${prefix}Email`],
        data[`${prefix}Phone`],
        data[`${prefix}Github`],
      ].some((v) => v.trim().length > 0);

    const checkSchema = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: Array<{ message: string }> } } }, val: unknown) => {
      const r = schema.safeParse(val);
      return r.success ? undefined : r.error?.issues[0]?.message || "Invalid value";
    };

    const getFormStringValue = (source: typeof formData, key: FieldKey): string =>
      key in source ? String(source[key as keyof typeof formData] ?? "") : "";

    const checkRemoteAvailabilityError = (targetField: FieldKey): string | undefined => {
      const kind = AVAILABILITY_FIELD_KIND[targetField];
      if (!kind) return undefined;
      const st = availStates[targetField];
      if (!st || st.status !== "taken") return undefined;
      const norm = getNormalizedAvailabilityValue(kind, getFormStringValue(data, targetField));
      return st.normalizedValue === norm ? st.message : undefined;
    };

    switch (field) {
      case "fullName":
        return checkSchema(FullNameSchema, data.fullName);
      case "email": {
        const fmtErr = checkSchema(EmailSchema, data.email);
        if (fmtErr) return fmtErr;
        return checkRemoteAvailabilityError("email");
      }
      case "phone": {
        const fmtErr = checkSchema(PhoneSchema, data.phone);
        if (fmtErr) return fmtErr;
        return checkRemoteAvailabilityError("phone");
      }
      case "college":
        return checkSchema(CollegeSchema, data.college);
      case "github": {
        const fmtErr = checkSchema(GithubUsernameSchema, data.github);
        if (fmtErr) return fmtErr;
        if (ghVerifyStates.github?.status === "not_found") {
          return ghVerifyStates.github.message || `GitHub account '@${data.github}' was not found.`;
        }
        return checkRemoteAvailabilityError("github");
      }
      case "teamName":
        return checkSchema(TeamNameSchema, data.teamName);
      case "referralCode": {
        const cleaned = data.referralCode.trim().toUpperCase();
        if (!cleaned) return undefined;
        const fmtErr = checkSchema(ReferralCodeSchema, cleaned);
        if (fmtErr) return fmtErr;
        if (referralState.status === "invalid" && referralState.code === cleaned) {
          return referralState.message;
        }
        return undefined;
      }
      case "couponCode":
        return couponState.status === "invalid" ? couponState.message : undefined;
      case "transactionReference": {
        const fmtErr = checkSchema(TransactionReferenceSchema, data.transactionReference);
        if (fmtErr) return fmtErr;
        return checkRemoteAvailabilityError("transactionReference");
      }
      case "consentAccepted":
        return consent
          ? undefined
          : "Please accept the integrity and consent declaration to submit your registration.";
      case "proposalPdf":
        return fieldErrors.proposalPdf;
      default:
        break;
    }

    // Optional squad members (2, 3, 4)
    const memberMatch = /^(member2|member3|member4)(Name|Email|Phone|Github)$/.exec(field);
    if (memberMatch) {
      const prefix = memberMatch[1] as "member2" | "member3" | "member4";
      const suffix = memberMatch[2] as "Name" | "Email" | "Phone" | "Github";
      if (!isMemberActive(prefix)) return undefined;

      if (suffix === "Name") return checkSchema(FullNameSchema, data[`${prefix}Name`]);
      if (suffix === "Email") {
        const err = checkSchema(EmailSchema, data[`${prefix}Email`]);
        if (err) return err;
        const currentNorm = normalizeEmail(data[`${prefix}Email`]);
        const priorEmails = [
          normalizeEmail(data.email),
          ...(prefix !== "member2" ? [normalizeEmail(data.member2Email)] : []),
          ...(prefix === "member4" ? [normalizeEmail(data.member3Email)] : []),
        ].filter(Boolean);
        if (priorEmails.includes(currentNorm)) {
          return "This email is already entered for another member in your squad.";
        }
        return checkRemoteAvailabilityError(field);
      }
      if (suffix === "Phone") {
        const err = checkSchema(PhoneSchema, data[`${prefix}Phone`]);
        if (err) return err;
        const currentNorm = normalizePhone(data[`${prefix}Phone`]);
        const priorPhones = [
          normalizePhone(data.phone),
          ...(prefix !== "member2" ? [normalizePhone(data.member2Phone)] : []),
          ...(prefix === "member4" ? [normalizePhone(data.member3Phone)] : []),
        ].filter(Boolean);
        if (priorPhones.includes(currentNorm)) {
          return "This mobile number is already entered for another member in your squad.";
        }
        return checkRemoteAvailabilityError(field);
      }
      if (suffix === "Github") {
        const ghField = `${prefix}Github` as GithubFieldKey;
        const ghVal = data[ghField].trim();
        if (!ghVal) return undefined;
        const fmtErr = checkSchema(GithubUsernameSchema, ghVal);
        if (fmtErr) return fmtErr;
        const currentNorm = normalizeGithub(ghVal);
        const priorGithubs = [
          normalizeGithub(data.github),
          ...(prefix !== "member2" && data.member2Github.trim() ? [normalizeGithub(data.member2Github)] : []),
          ...(prefix === "member4" && data.member3Github.trim() ? [normalizeGithub(data.member3Github)] : []),
        ].filter(Boolean);
        if (priorGithubs.includes(currentNorm)) {
          return "This GitHub username is already entered for another member in your squad.";
        }
        return checkRemoteAvailabilityError(field);
      }
    }

    return undefined;
  };

  const getStepFieldKeys = (targetStep: number): FieldKey[] => {
    if (targetStep === 2) return ["fullName", "email", "phone", "college", "github"];
    if (targetStep === 3) {
      return [
        "teamName",
        "member2Name",
        "member2Email",
        "member2Phone",
        "member2Github",
        "member3Name",
        "member3Email",
        "member3Phone",
        "member3Github",
        "member4Name",
        "member4Email",
        "member4Phone",
        "member4Github",
      ];
    }
    if (targetStep === 4) {
      return ["proposalPdf"];
    }
    if (targetStep === 5) {
      return ["referralCode", "couponCode", "transactionReference", "consentAccepted"];
    }
    return [];
  };

  const validateStepFields = (
    targetStep: number,
    data = formData,
    consent = consentAccepted,
    ghVerifyStates = githubStates
  ): FieldErrors => {
    const errors: FieldErrors = {};
    for (const key of getStepFieldKeys(targetStep)) {
      const msg = validateSingleField(key, data, consent, ghVerifyStates);
      if (msg) errors[key] = msg;
    }
    return errors;
  };

  const focusAndScrollField = (field: FieldKey) => {
    const targetStep = FIELD_STEP[field];
    if (targetStep !== step) {
      setStep(targetStep);
      persistLocalDraft(targetStep);
    }
    setTimeout(() => {
      const el = document.getElementById(field);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "center" });
        el.focus({ preventScroll: true });
      }
    }, 60);
  };

  const buildParticipantsList = (data = formData) => {
    const list: Array<{
      fullName: string;
      email: string;
      phone: string;
      college: string;
      githubUsername: string | null;
      role: "LEADER" | "MEMBER";
      sortOrder: number;
    }> = [
      {
        fullName: data.fullName.trim(),
        email: data.email.trim(),
        phone: normalizePhone(data.phone),
        college: data.college.trim(),
        githubUsername: cleanGithubUsername(data.github),
        role: "LEADER",
        sortOrder: 0,
      },
    ];

    const memberConfigs = [
      { prefix: "member2" as const, sortOrder: 1 },
      { prefix: "member3" as const, sortOrder: 2 },
      { prefix: "member4" as const, sortOrder: 3 },
    ];

    for (const { prefix, sortOrder } of memberConfigs) {
      const mName = data[`${prefix}Name`].trim();
      const mEmail = data[`${prefix}Email`].trim();
      const mPhone = data[`${prefix}Phone`].trim();
      const mGithub = cleanGithubUsername(data[`${prefix}Github`]);
      if ([mName, mEmail, mPhone, mGithub].some((v) => v.length > 0)) {
        list.push({
          fullName: mName,
          email: mEmail,
          phone: normalizePhone(mPhone),
          college: (data[`${prefix}College`] || data.college).trim(),
          githubUsername: mGithub || null,
          role: "MEMBER",
          sortOrder,
        });
      }
    }
    return list;
  };

  const executeAvailabilityCheck = async (
    field: FieldKey,
    dataSnapshot: typeof formData
  ): Promise<{ ok: boolean; aborted?: boolean; message?: string }> => {
    const kind = AVAILABILITY_FIELD_KIND[field];
    if (!kind) return { ok: true };

    const rawValue = (
      field in dataSnapshot
        ? String(dataSnapshot[field as keyof typeof formData] ?? "")
        : ""
    ).trim();
    if (!rawValue) {
      availabilityAbortRefs.current[field]?.abort();
      setAvailabilityStates((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return { ok: true };
    }

    // Validate local syntax and intra-squad duplicates before hitting database
    const localErr = validateSingleField(
      field,
      dataSnapshot,
      consentAccepted,
      githubStates,
      {}
    );
    if (localErr) {
      availabilityAbortRefs.current[field]?.abort();
      setAvailabilityStates((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return { ok: false, message: localErr };
    }

    const normVal = getNormalizedAvailabilityValue(kind, rawValue);
    const cacheKey = `${kind}:${normVal}`;
    const cached = availabilityCacheRef.current.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      const cachedState: AvailabilityState = cached.available
        ? { status: "available", normalizedValue: normVal }
        : {
            status: "taken",
            normalizedValue: normVal,
            message: cached.message || "Already registered for this hackathon.",
          };
      setAvailabilityStates((prev) => ({ ...prev, [field]: cachedState }));
      setFieldErrors((prev) => {
        const next = { ...prev };
        if (!cached.available && cached.message) next[field] = cached.message;
        else if (next[field] && next[field] === cached.message) delete next[field];
        return next;
      });
      return { ok: cached.available, message: cached.message };
    }

    availabilityAbortRefs.current[field]?.abort();
    const controller = new AbortController();
    availabilityAbortRefs.current[field] = controller;
    const reqId = (availabilityReqIdRefs.current[field] ?? 0) + 1;
    availabilityReqIdRefs.current[field] = reqId;

    setAvailabilityStates((prev) => ({
      ...prev,
      [field]: { status: "checking", normalizedValue: normVal },
    }));

    try {
      const res = await fetch("/api/registrations/check-availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [kind]: rawValue }),
        signal: controller.signal,
      });

      if (controller.signal.aborted || availabilityReqIdRefs.current[field] !== reqId) {
        return { ok: true, aborted: true };
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAvailabilityStates((prev) => ({
          ...prev,
          [field]: { status: "error", normalizedValue: normVal },
        }));
        return { ok: true };
      }

      const check = data?.checks?.[kind];
      if (!check) {
        return { ok: true };
      }

      if (check.available === true) {
        if (availabilityCacheRef.current.size > 200) {
          availabilityCacheRef.current.clear();
        }
        availabilityCacheRef.current.set(cacheKey, {
          available: true,
          expiresAt: Date.now() + AVAILABILITY_CACHE_TTL_MS,
        });
        setAvailabilityStates((prev) => ({
          ...prev,
          [field]: { status: "available", normalizedValue: normVal },
        }));
        setFieldErrors((prev) => {
          if (!prev[field]) return prev;
          const next = { ...prev };
          const recheckErr = validateSingleField(field, dataSnapshot, consentAccepted, githubStates, {
            ...availabilityLatestRef.current,
            [field]: { status: "available", normalizedValue: normVal },
          });
          if (recheckErr) next[field] = recheckErr;
          else delete next[field];
          return next;
        });
        return { ok: true };
      }

      const takenMsg =
        check.message || "This value is already registered for this hackathon.";
      if (check.reason === "taken") {
        availabilityCacheRef.current.set(cacheKey, {
          available: false,
          message: takenMsg,
          expiresAt: Date.now() + AVAILABILITY_CACHE_TTL_MS,
        });
      }
      setAvailabilityStates((prev) => ({
        ...prev,
        [field]: {
          status: "taken",
          normalizedValue: normVal,
          message: takenMsg,
        },
      }));
      setFieldErrors((prev) => ({ ...prev, [field]: takenMsg }));
      return { ok: false, message: takenMsg };
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return { ok: true, aborted: true };
      }
      if (availabilityReqIdRefs.current[field] === reqId) {
        setAvailabilityStates((prev) => ({
          ...prev,
          [field]: { status: "error", normalizedValue: normVal },
        }));
      }
      return { ok: true };
    }
  };

  const scheduleAvailabilityCheck = (
    field: FieldKey,
    dataSnapshot: typeof formData,
    immediate = false
  ) => {
    const kind = AVAILABILITY_FIELD_KIND[field];
    if (!kind) return;

    const existingTimer = availabilityTimersRef.current[field];
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      delete availabilityTimersRef.current[field];
    }

    const rawValue = (
      field in dataSnapshot
        ? String(dataSnapshot[field as keyof typeof formData] ?? "")
        : ""
    ).trim();
    if (!rawValue) {
      availabilityAbortRefs.current[field]?.abort();
      setAvailabilityStates((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return;
    }

    const localErr = validateSingleField(
      field,
      dataSnapshot,
      consentAccepted,
      githubStates,
      {}
    );
    if (localErr) {
      availabilityAbortRefs.current[field]?.abort();
      setAvailabilityStates((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
      return;
    }

    const normVal = getNormalizedAvailabilityValue(kind, rawValue);
    const currentAvail = availabilityLatestRef.current[field];
    if (
      currentAvail &&
      currentAvail.normalizedValue === normVal &&
      (currentAvail.status === "available" || currentAvail.status === "taken")
    ) {
      return;
    }

    if (immediate) {
      void executeAvailabilityCheck(field, dataSnapshot);
      return;
    }

    availabilityTimersRef.current[field] = window.setTimeout(() => {
      delete availabilityTimersRef.current[field];
      void executeAvailabilityCheck(field, dataSnapshot);
    }, 600);
  };

  const ensureStepAvailabilityChecked = async (
    targetStep: number,
    dataSnapshot = formData
  ): Promise<FieldKey | null> => {
    const candidateKeys = getStepFieldKeys(targetStep).filter((k) => {
      const kind = AVAILABILITY_FIELD_KIND[k];
      if (!kind) return false;
      const val = (
        k in dataSnapshot
          ? String(dataSnapshot[k as keyof typeof formData] ?? "")
          : ""
      ).trim();
      return val.length > 0;
    });

    const results = await Promise.all(
      candidateKeys.map(async (k) => {
        const pendingTimer = availabilityTimersRef.current[k];
        if (pendingTimer) {
          window.clearTimeout(pendingTimer);
          delete availabilityTimersRef.current[k];
        }
        const kind = AVAILABILITY_FIELD_KIND[k]!;
        const rawFieldVal =
          k in dataSnapshot
            ? String(dataSnapshot[k as keyof typeof formData] ?? "")
            : "";
        const normVal = getNormalizedAvailabilityValue(kind, rawFieldVal);
        const currentAvail = availabilityLatestRef.current[k];
        if (
          currentAvail &&
          currentAvail.normalizedValue === normVal &&
          currentAvail.status === "taken"
        ) {
          return { key: k, ok: false };
        }
        if (
          currentAvail &&
          currentAvail.normalizedValue === normVal &&
          currentAvail.status === "available"
        ) {
          return { key: k, ok: true };
        }
        const checkRes = await executeAvailabilityCheck(k, dataSnapshot);
        return { key: k, ok: checkRes.ok };
      })
    );

    const firstFailed = results.find((r) => !r.ok);
    return firstFailed ? firstFailed.key : null;
  };

  const runPrePaymentPreflight = async (
    dataSnapshot = formData,
    overrides?: {
      couponOverride?: string | null;
      referralOverride?: string | null;
    }
  ): Promise<boolean> => {
    setGeneralError(null);
    const rosterErrs: FieldErrors = {
      ...validateStepFields(2, dataSnapshot, consentAccepted, githubStates),
      ...validateStepFields(3, dataSnapshot, consentAccepted, githubStates),
    };
    const rosterKeys = [...getStepFieldKeys(2), ...getStepFieldKeys(3)];
    const firstRosterInvalid = rosterKeys.find((k) => Boolean(rosterErrs[k]));
    if (firstRosterInvalid) {
      setFieldErrors((prev) => ({ ...prev, ...rosterErrs }));
      setPreflightState({
        status: "blocked",
        message: rosterErrs[firstRosterInvalid] || "Complete all required details first.",
      });
      focusAndScrollField(firstRosterInvalid);
      return false;
    }

    const participantsList = buildParticipantsList(dataSnapshot);
    const couponToUse =
      overrides?.couponOverride !== undefined
        ? overrides.couponOverride
        : couponState.status === "applied"
          ? couponState.code
          : dataSnapshot.couponCode.trim().toUpperCase() || null;
    const referralToUse =
      overrides?.referralOverride !== undefined
        ? overrides.referralOverride
        : referralState.status === "valid"
          ? referralState.code
          : dataSnapshot.referralCode.trim().toUpperCase() || null;

    const signature = JSON.stringify({
      teamName: dataSnapshot.teamName.trim(),
      participants: participantsList,
      coupon: couponToUse,
      referral: referralToUse,
    });

    if (
      preflightState.status === "verified" &&
      preflightState.signature === signature
    ) {
      return true;
    }

    setPreflightState({ status: "checking" });

    try {
      const res = await fetch("/api/registrations/preflight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "SQUAD",
          teamName: dataSnapshot.teamName.trim(),
          couponCode: couponToUse,
          referralCode: referralToUse,
          participants: participantsList,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok || !data?.valid) {
        const mappedErrors: FieldErrors = {};
        let firstBackendField: FieldKey | null = null;

        if (Array.isArray(data?.fieldErrors)) {
          for (const item of data.fieldErrors) {
            const fk = mapBackendFieldToKey(item.field, item.participantIndex);
            if (fk && item.message && !mappedErrors[fk]) {
              mappedErrors[fk] = item.message;
              const availKind = AVAILABILITY_FIELD_KIND[fk];
              if (availKind && res.status === 409) {
                const rawTarget =
                  fk in dataSnapshot
                    ? String(dataSnapshot[fk as keyof typeof formData] ?? "")
                    : "";
                const norm = getNormalizedAvailabilityValue(availKind, rawTarget);
                setAvailabilityStates((prev) => ({
                  ...prev,
                  [fk]: { status: "taken", normalizedValue: norm, message: item.message },
                }));
              }
              if (!firstBackendField) firstBackendField = fk;
            }
          }
        }

        if (data?.field) {
          const fk = mapBackendFieldToKey(data.field, data.participantIndex);
          if (fk && data.error) {
            mappedErrors[fk] = data.error;
            if (!firstBackendField) firstBackendField = fk;
          }
        }

        if (mappedErrors.couponCode) {
          setShowCouponInput(true);
          setCouponState({
            status: "invalid",
            code: couponToUse || "",
            message: mappedErrors.couponCode,
          });
          setFormData((prev) => ({ ...prev, couponCode: "" }));
        }
        if (mappedErrors.referralCode) {
          setShowReferralInput(true);
          setReferralState({
            status: "invalid",
            code: referralToUse || "",
            message: mappedErrors.referralCode,
          });
        }

        if (Object.keys(mappedErrors).length > 0) {
          setFieldErrors((prev) => ({ ...prev, ...mappedErrors }));
        }
        const errMsg =
          data?.error ||
          "Please resolve duplicate or invalid registration details before proceeding to payment.";
        setPreflightState({ status: "blocked", message: errMsg });

        if (firstBackendField) {
          focusAndScrollField(firstBackendField);
        } else {
          setGeneralError(errMsg);
        }
        return false;
      }

      if (data?.warnings?.referralCode) {
        setShowReferralInput(true);
        setReferralState({
          status: "invalid",
          code: referralToUse || "",
          message: data.warnings.referralCode,
        });
        setFieldErrors((prev) => ({
          ...prev,
          referralCode: data.warnings.referralCode,
        }));
      }
      if (data?.warnings?.couponCode) {
        setShowCouponInput(true);
        setCouponState({
          status: "invalid",
          code: couponToUse || "",
          message: data.warnings.couponCode,
        });
        setFormData((prev) => ({ ...prev, couponCode: "" }));
        setFieldErrors((prev) => ({
          ...prev,
          couponCode: data.warnings.couponCode,
        }));
      }

      setPreflightState({ status: "verified", signature });
      return true;
    } catch {
      const msg =
        "Unable to verify registration eligibility right now. Please check your connection and try again.";
      setPreflightState({ status: "blocked", message: msg });
      setGeneralError(msg);
      return false;
    }
  };

  const navigateToStep5 = async () => {
    setAdvancingStep(true);
    try {
      const ok = await runPrePaymentPreflight();
      if (!ok) return;
      setStep(5);
      persistLocalDraft(5);
    } finally {
      setAdvancingStep(false);
    }
  };

  const updateField = (field: FieldKey, rawValue: string) => {
    const nextValue = PHONE_FIELDS.has(field)
      ? extractIndianMobileDigits(rawValue)
      : field === "referralCode"
      ? rawValue.toUpperCase()
      : rawValue;

    const nextFormData = { ...formData, [field]: nextValue };
    setFormData(nextFormData);
    setGeneralError(null);
    if (preflightState.status === "verified" && field !== "transactionReference") {
      setPreflightState({ status: "idle" });
    }

    if (field === "referralCode") {
      setReferralState({ status: "idle" });
      setFieldErrors((prev) => {
        if (!prev.referralCode) return prev;
        const next = { ...prev };
        delete next.referralCode;
        return next;
      });
      return;
    }

    // Reset outdated remote availability badge if field value changed away from previous check
    const availKind = AVAILABILITY_FIELD_KIND[field];
    if (availKind) {
      const nextNorm = getNormalizedAvailabilityValue(availKind, nextValue);
      const prevAvail = availabilityLatestRef.current[field];
      if (prevAvail && prevAvail.normalizedValue !== nextNorm) {
        setAvailabilityStates((prev) => {
          const next = { ...prev };
          delete next[field];
          return next;
        });
      }
      scheduleAvailabilityCheck(field, nextFormData, false);
    }

    // Revalidate the edited field (and coupled member fields if any errors currently exist)
    setFieldErrors((prev) => {
      const hasExisting = Boolean(prev[field]);
      const isMemberField = /^(member2|member3|member4)/.test(field);
      if (!hasExisting && !isMemberField) return prev;

      const next = { ...prev };
      if (hasExisting) {
        const msg = validateSingleField(field, nextFormData, consentAccepted, githubStates);
        if (msg) next[field] = msg;
        else delete next[field];
      }

      if (isMemberField) {
        const prefix = field.slice(0, 7) as "member2" | "member3" | "member4";
        for (const key of [
          `${prefix}Name`,
          `${prefix}Email`,
          `${prefix}Phone`,
          `${prefix}Github`,
        ] as FieldKey[]) {
          if (next[key]) {
            const msg = validateSingleField(key, nextFormData, consentAccepted, githubStates);
            if (msg) next[key] = msg;
            else delete next[key];
          }
        }
      }
      return next;
    });
  };

  const handleBlur = (field: FieldKey) => {
    const msg = validateSingleField(field, formData, consentAccepted, githubStates);
    setFieldErrors((prev) => {
      const next = { ...prev };
      if (msg) next[field] = msg;
      else delete next[field];
      return next;
    });
    if (!msg && AVAILABILITY_FIELD_KIND[field]) {
      scheduleAvailabilityCheck(field, formData, true);
    }
  };

  const handleGithubVerification = (
    field: GithubFieldKey,
    state: GithubVerificationState
  ) => {
    const nextStates = { ...githubStates, [field]: state };
    setGithubStates(nextStates);

    setFieldErrors((prev) => {
      const next = { ...prev };
      if (state.status === "not_found") {
        next[field] =
          state.message || "GitHub account was not found. Please check the spelling.";
      } else if (state.status === "verified" || state.status === "degraded") {
        // Re-run duplicate/format checks cleanly now that existence is resolved
        const msg = validateSingleField(field, formData, consentAccepted, nextStates);
        if (msg) next[field] = msg;
        else delete next[field];
        if (!msg && field === "github") {
          scheduleAvailabilityCheck("github", formData, true);
        }
      }
      return next;
    });
  };

  const next = async () => {
    if (advancingStep) return;
    setGeneralError(null);
    const stepErrs = validateStepFields(step);
    const stepKeys = getStepFieldKeys(step);

    setFieldErrors((prev) => {
      const updated = { ...prev };
      for (const k of stepKeys) {
        delete updated[k];
      }
      return { ...updated, ...stepErrs };
    });

    const firstInvalid = stepKeys.find((k) => Boolean(stepErrs[k]));
    if (firstInvalid) {
      focusAndScrollField(firstInvalid);
      return;
    }

    if (step === 2 || step === 3) {
      setAdvancingStep(true);
      try {
        const dupKey = await ensureStepAvailabilityChecked(step, formData);
        if (dupKey) {
          focusAndScrollField(dupKey);
          return;
        }
      } finally {
        setAdvancingStep(false);
      }
    }

    const nextStep = Math.min(5, step + 1);
    if (nextStep === 5) {
      await navigateToStep5();
      return;
    }
    setStep(nextStep);
    persistLocalDraft(nextStep);
  };

  const back = () => {
    setGeneralError(null);
    const prevStep = Math.max(1, step - 1);
    setStep(prevStep);
    persistLocalDraft(prevStep);
  };

  // Local proposal file selection (Saved to IndexedDB, uploaded only on final submission)
  const handleSelectFile = (file: File) => {
    setGeneralError(null);
    setUploadProgress(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.proposalPdf;
      return next;
    });

    if (file.size > 5 * 1024 * 1024) {
      setFieldErrors((prev) => ({
        ...prev,
        proposalPdf: "File exceeds 5 MB limit. Please select a smaller PDF or PPTX deck.",
      }));
      return;
    }

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext !== "pdf" && ext !== "pptx") {
      setFieldErrors((prev) => ({
        ...prev,
        proposalPdf: "Unsupported file type. Please upload a PDF (.pdf) or PowerPoint (.pptx) file.",
      }));
      return;
    }

    setProposalFile(file);
    setProposalFileInfo({
      originalName: file.name,
      sizeBytes: file.size,
    });
    persistLocalDraft(step, file);
  };

  const handleRemoveFile = () => {
    setProposalFile(null);
    setProposalFileInfo(null);
    setUploadProgress(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.proposalPdf;
      return next;
    });
    persistLocalDraft(step, null);
  };

  const handleSkipProposal = async () => {
    setGeneralError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.proposalPdf;
      return next;
    });
    await navigateToStep5();
  };

  // Final submission: validates, uploads proposal to B2, and creates records in Neon
  const handleSubmit = async () => {
    setGeneralError(null);

    if (referralState.status === "checking" || couponState.status === "checking") {
      setGeneralError("Please wait for code verification to finish before submitting.");
      return;
    }

    if (qrLoadError) {
      setGeneralError(qrLoadError);
      return;
    }

    const allErrors: FieldErrors = {
      ...validateStepFields(2),
      ...validateStepFields(3),
      ...validateStepFields(4),
      ...validateStepFields(5),
    };

    const orderedKeys: FieldKey[] = [
      ...getStepFieldKeys(2),
      ...getStepFieldKeys(3),
      ...getStepFieldKeys(4),
      ...getStepFieldKeys(5),
    ];

    const firstInvalid = orderedKeys.find((k) => Boolean(allErrors[k]));
    if (firstInvalid) {
      setFieldErrors(allErrors);
      focusAndScrollField(firstInvalid);
      return;
    }

    // Ensure typed referral code is server-verified if user submitted directly without blurring
    const trimmedRef = formData.referralCode.trim().toUpperCase();
    let verifiedReferralCode: string | null = null;
    if (trimmedRef) {
      if (referralState.status === "valid" && referralState.code === trimmedRef) {
        verifiedReferralCode = referralState.code;
      } else {
        const refOk = await validateReferralWithServer(trimmedRef);
        if (!refOk) {
          focusAndScrollField("referralCode");
          return;
        }
        verifiedReferralCode = trimmedRef;
      }
    }

    const appliedCouponCode =
      couponState.status === "applied" ? couponState.code : null;

    // Assemble participants with normalized phone & clean GitHub username
    const participantsList = buildParticipantsList(formData);

    const idempotencyKey = `sub_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const basePayload = {
      type: "SQUAD" as const,
      teamName: formData.teamName.trim(),
      transactionReference: formData.transactionReference.trim(),
      couponCode: appliedCouponCode,
      referralCode: verifiedReferralCode,
      consentAccepted: true as const,
      idempotencyKey,
      proposal: null as { storageKey: string; originalName: string } | null,
      participants: participantsList,
    };

    // Shared Zod verification before network calls
    const clientParsed = RegistrationSubmitSchema.safeParse(basePayload);
    if (!clientParsed.success) {
      const mapped: FieldErrors = {};
      let firstKey: FieldKey | null = null;
      for (const issue of clientParsed.error.issues) {
        const p = issue.path;
        let mappedKey: FieldKey | null = null;
        if (p[0] === "participants" && typeof p[1] === "number") {
          mappedKey = mapBackendFieldToKey(String(p[2] || ""), p[1]);
        } else {
          mappedKey = mapBackendFieldToKey(String(p[0] || ""));
        }
        if (mappedKey && !mapped[mappedKey]) {
          mapped[mappedKey] = issue.message;
          if (!firstKey) firstKey = mappedKey;
        }
      }
      if (firstKey) {
        setFieldErrors((prev) => ({ ...prev, ...mapped }));
        focusAndScrollField(firstKey);
      } else {
        setGeneralError(clientParsed.error.issues[0]?.message || "Validation failed.");
      }
      return;
    }

    setSubmitting(true);

    try {
      let proposalPayload: { storageKey: string; originalName: string } | null = null;

      // 1. Upload proposal deck to Backblaze B2 on final submission only
      if (proposalFile) {
        const resolvedMime = proposalFile.name.toLowerCase().endsWith(".pptx")
          ? "application/vnd.openxmlformats-officedocument.presentationml.presentation"
          : "application/pdf";

        const urlRes = await fetch("/api/registrations/upload-url", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            filename: proposalFile.name,
            mimeType: resolvedMime,
            sizeBytes: proposalFile.size,
          }),
        });

        const urlData = await urlRes.json().catch(() => ({}));
        if (!urlRes.ok) {
          if (urlRes.status === 400) {
            setFieldErrors((prev) => ({
              ...prev,
              proposalPdf: urlData.error || "Invalid proposal file.",
            }));
            focusAndScrollField("proposalPdf");
            return;
          }
          throw new Error(urlData.error || "Failed to generate storage upload URL.");
        }

        setUploadProgress(0);
        await uploadFileWithProgress(
          urlData.uploadUrl,
          proposalFile,
          resolvedMime,
          (pct) => setUploadProgress(pct)
        );

        proposalPayload = {
          storageKey: urlData.storageKey,
          originalName: proposalFile.name,
        };
      }

      const res = await fetch("/api/registrations/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...basePayload,
          proposal: proposalPayload,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const mappedErrors: FieldErrors = {};
        let firstBackendField: FieldKey | null = null;

        if (Array.isArray(data?.fieldErrors)) {
          for (const item of data.fieldErrors) {
            const fk = mapBackendFieldToKey(item.field, item.participantIndex);
            if (fk && item.message && !mappedErrors[fk]) {
              mappedErrors[fk] = item.message;
              if (!firstBackendField) firstBackendField = fk;
            }
          }
        }

        if (data?.field) {
          const fk = mapBackendFieldToKey(data.field, data.participantIndex);
          if (fk && data.error) {
            mappedErrors[fk] = data.error;
            if (!firstBackendField) firstBackendField = fk;
          }
        }

        if (firstBackendField) {
          const preservedUtr = formData.transactionReference.trim();
          if (res.status === 409 && preservedUtr) {
            setGeneralError(
              `Your UTR (${preservedUtr}) is preserved — please DO NOT pay again. ${
                data?.error || "A registration conflict occurred."
              } If you have already completed payment, contact support at admin@hyperlearningtech.in with your UTR and team details for manual reconciliation.`
            );
          }
          if (mappedErrors.couponCode) {
            if (preservedUtr) {
              mappedErrors.couponCode = `${mappedErrors.couponCode} If you already paid the discounted amount, do not pay again — contact support at admin@hyperlearningtech.in with your UTR for manual reconciliation.`;
            }
            setCouponState({
              status: "invalid",
              code: appliedCouponCode || couponInput.trim().toUpperCase(),
              message: mappedErrors.couponCode,
            });
            setFormData((prev) => ({ ...prev, couponCode: "" }));
          }
          if (mappedErrors.referralCode) {
            setReferralState({
              status: "invalid",
              code: verifiedReferralCode || "",
              message: mappedErrors.referralCode,
            });
          }
          setFieldErrors((prev) => ({ ...prev, ...mappedErrors }));
          focusAndScrollField(firstBackendField);
          return;
        }

        const preservedUtr = formData.transactionReference.trim();
        if (res.status === 409 && preservedUtr) {
          throw new Error(
            `Your UTR (${preservedUtr}) is preserved — please DO NOT pay again. ${
              data.error || "A registration conflict occurred."
            } Contact support at admin@hyperlearningtech.in with your UTR for reconciliation.`
          );
        }

        throw new Error(data.error || "Failed to submit registration");
      }

      // Clear local IndexedDB draft ONLY after verified submission
      await clearLocalDraft();

      setSubmittedData({
        registrationNumber: data.registrationNumber,
        teamName: data.teamName || basePayload.teamName,
        paymentStatus: data.paymentStatus || "PENDING",
        emailStatus:
          data.emailStatus === "SENT" || data.emailStatus === "RETRY_SCHEDULED"
            ? data.emailStatus
            : "QUEUED",
      });
    } catch (err: any) {
      // Preserve local IndexedDB draft on failure so user doesn't lose data
      setGeneralError(err.message || "Network or server error while submitting. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const activeOriginalFeeFormatted =
    couponState.status === "applied"
      ? couponState.originalFeeFormatted
      : referralState.status === "valid"
      ? referralState.originalFeeFormatted
      : event.squadFee;
  const activeDiscountFormatted =
    couponState.status === "applied"
      ? couponState.discountFormatted
      : referralState.status === "valid"
      ? referralState.discountFormatted
      : null;
  const activeDiscountLabel =
    couponState.status === "applied"
      ? `Coupon (${couponState.code})`
      : referralState.status === "valid"
      ? `Referral (${referralState.code} · 10% OFF)`
      : null;
  const activeFinalPayableFormatted =
    couponState.status === "applied"
      ? couponState.finalPayableFormatted
      : referralState.status === "valid"
      ? referralState.finalPayableFormatted
      : event.squadFee;
  const activeQrPath =
    couponState.status === "applied"
      ? couponState.qrPath
      : referralState.status === "valid"
      ? referralState.qrPath
      : "/images/payment-qr-200.png";
  const isReferralExpanded =
    showReferralInput ||
    referralState.status !== "idle" ||
    Boolean(fieldErrors.referralCode) ||
    formData.referralCode.trim().length > 0;
  const isCouponExpanded =
    showCouponInput ||
    couponState.status !== "idle" ||
    Boolean(fieldErrors.couponCode) ||
    couponInput.trim().length > 0;

  return (
    <div className="bg-cream min-h-[calc(100vh-140px)] py-16">
      {submittedData && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="registration-success-title"
        >
          <div className="w-full max-w-md rounded-2xl border border-[#c89f6d]/30 bg-[#140e0a] p-6 sm:p-8 text-center shadow-card">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl border border-[#c89f6d]/30 bg-[#c89f6d]/10 text-[#c89f6d]">
              <Check size={24} />
            </div>

            <h2
              id="registration-success-title"
              className="mt-4 font-serif text-2xl font-normal text-[#f0eae1]"
            >
              Registration Submitted Successfully
            </h2>
            <p className="mt-1.5 text-xs text-[#9e8e7c]">
              Participation is confirmed only after admin payment verification.
            </p>

            <div className="mt-5 divide-y divide-sand-border/15 rounded-xl border border-sand-border/15 bg-[#120d09]/70 px-4 text-left font-mono text-xs">
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[#8e7a68]">Team Name</span>
                <span className="text-right font-semibold text-[#f0eae1] truncate">
                  {submittedData.teamName}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[#8e7a68]">Registration ID</span>
                <span className="font-bold tracking-wider text-[#c89f6d]">
                  {submittedData.registrationNumber}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[#8e7a68]">Payment Status</span>
                <span className="font-semibold text-amber-400">
                  {submittedData.paymentStatus === "VERIFIED"
                    ? "Verified"
                    : "Pending Verification"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <span className="text-[#8e7a68]">Confirmation Email</span>
                <span
                  className={
                    submittedData.emailStatus === "SENT"
                      ? "font-semibold text-emerald-400"
                      : "font-semibold text-[#f0eae1]"
                  }
                >
                  {submittedData.emailStatus === "SENT"
                    ? "Sent"
                    : submittedData.emailStatus === "RETRY_SCHEDULED"
                    ? "Scheduled for Retry"
                    : "Queued"}
                </span>
              </div>
            </div>

            <Link
              href="/"
              className="btn-primary mt-6 w-full justify-center"
            >
              Done
            </Link>
          </div>
        </div>
      )}
      <div className="container-site max-w-3xl">
        <div className="text-center sm:text-left">
          <div className="flex items-center justify-between">
            <p className="font-mono text-xs uppercase tracking-[0.3em] text-[#8e7a68]">
              Registration · 1st Edition
            </p>
            {savingDraft && (
              <span className="font-mono text-[10px] text-[#c89f6d] flex items-center gap-1">
                <Loader2 size={10} className="animate-spin" /> Saving draft...
              </span>
            )}
          </div>
          <h1 className="mt-4 font-serif text-4xl sm:text-6xl font-normal leading-tight text-[#f0eae1]">
            Register for <span className="font-serif italic font-normal text-[#c89f6d]">Winter Hackathon ’26</span>
          </h1>
          <p className="mt-3 text-sm text-[#9e8e7c]">
            Complete the 5-step application to register your project proposal and reserve your build slot.
          </p>
        </div>

        {/* Stepper Progress Bar */}
        <div className="mt-8 grid grid-cols-5 gap-2">
          {steps.map((s) => {
            const isCurrent = s.id === step;
            const isCompleted = s.id < step;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setGeneralError(null);
                  if (s.id === 5) {
                    void navigateToStep5();
                    return;
                  }
                  setStep(s.id);
                  persistLocalDraft(s.id);
                }}
                className="group flex flex-col items-center gap-2 text-left"
              >
                <div
                  className={`h-1.5 w-full rounded-full transition-colors ${isCompleted
                    ? "bg-[#c89f6d]"
                    : isCurrent
                      ? "bg-[#f0eae1]"
                      : "bg-sand-border/20"
                    }`}
                />
                <span
                  className={`hidden font-mono text-[11px] sm:inline uppercase tracking-wider transition ${isCurrent
                    ? "text-[#f0eae1] font-semibold"
                    : isCompleted
                      ? "text-[#c89f6d]"
                      : "text-[#8e7a68]"
                    }`}
                >
                  {s.id}. {s.title}
                </span>
              </button>
            );
          })}
        </div>

        {/* Non-field general notification (server / network failures only) */}
        {generalError && (
          <div
            role="alert"
            className="mt-6 flex items-center gap-3 rounded-xl border border-red-500/30 bg-red-950/40 p-4 text-xs text-red-200"
          >
            <AlertCircle size={18} className="shrink-0 text-red-400" />
            <span>{generalError}</span>
          </div>
        )}

        {/* Step Container */}
        <div className="mt-8 rounded-2xl border border-sand-border/15 bg-[#120d09]/45 p-6 backdrop-blur-xl sm:p-10 shadow-card">
          {/* STEP 1: Entry Type */}
          {step === 1 && (
            <div>
              <div className="border-b border-sand-border/15 pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
                  Participation Format
                </h2>
                <p className="text-xs text-[#9e8e7c] mt-1">
                  Unified Squad format for 1 to 4 builders at a flat ₹200 entry fee—whether competing alone or as a team.
                </p>
              </div>

              <div className="mt-6">
                {/* Squad Option (Single Unified Format) */}
                <button
                  type="button"
                  onClick={() => setType("Squad")}
                  className="flex w-full flex-col justify-between rounded-xl border border-[#c89f6d]/50 bg-[#1c140d]/80 p-6 text-left shadow-card transition-all"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="grid h-10 w-10 place-items-center rounded-xl border border-sand-border/25 bg-[#1c140d] text-[#c89f6d] shadow-sm">
                        <Users size={18} />
                      </div>
                      <span className="font-mono text-xs text-[#c89f6d]">Selected</span>
                    </div>
                    <h3 className="mt-4 font-serif text-2xl font-normal text-[#f0eae1]">Squad Entry (1–4 Members)</h3>
                    <p className="mt-1 font-mono text-xs text-[#c89f6d] font-semibold">{event.squadFee} flat entry fee</p>
                    <p className="mt-3 text-xs leading-relaxed text-[#9e8e7c]">
                      Participate individually (1 member) or as a team of up to 4 collaborators for the same flat ₹200 fee. One unified project repository, and every team member receives an individual ranking credential.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {/* STEP 2: Lead Participant Details */}
          {step === 2 && (
            <div>
              <div className="border-b border-sand-border/15 pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
                  Team Leader Information
                </h2>
                <p className="text-xs text-[#9e8e7c] mt-1">
                  Primary contact for repo collaboration invites and official updates.
                </p>
              </div>

              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="fullName">
                    Full Name *
                  </label>
                  <input
                    id="fullName"
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={fieldErrors.fullName ? "fullName-error" : undefined}
                    className={inputClass("fullName")}
                    placeholder="e.g. Aarav Sharma"
                    value={formData.fullName}
                    onChange={(e) => updateField("fullName", e.target.value)}
                    onBlur={() => handleBlur("fullName")}
                  />
                  <FieldError id="fullName" message={fieldErrors.fullName} />
                </div>

                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="email">
                    Email Address *
                  </label>
                  <input
                    id="email"
                    type="email"
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "email-error" : undefined}
                    className={inputClass("email")}
                    placeholder="e.g. aarav@example.com"
                    value={formData.email}
                    onChange={(e) => updateField("email", e.target.value)}
                    onBlur={() => handleBlur("email")}
                  />
                  <FieldError id="email" message={fieldErrors.email} />
                  <FieldAvailabilityHint
                    state={availabilityStates.email}
                    hasError={Boolean(fieldErrors.email)}
                  />
                </div>

                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="phone">
                    Mobile Number *
                  </label>
                  <div className="relative">
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 mt-[3px] -translate-y-1/2 border-r border-sand-border/25 pr-2.5 font-mono text-sm text-[#e0b885]"
                    >
                      +91
                    </span>
                    <input
                      id="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      maxLength={18}
                      aria-invalid={Boolean(fieldErrors.phone)}
                      aria-describedby={fieldErrors.phone ? "phone-error" : undefined}
                      className={inputClass("phone", "pl-16 font-mono")}
                      placeholder="9876543210"
                      value={formData.phone}
                      onChange={(e) => updateField("phone", e.target.value)}
                      onBlur={() => handleBlur("phone")}
                    />
                  </div>
                  <FieldError id="phone" message={fieldErrors.phone} />
                  <FieldAvailabilityHint
                    state={availabilityStates.phone}
                    hasError={Boolean(fieldErrors.phone)}
                  />
                </div>

                <div>
                  <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="college">
                    College / Organisation *
                  </label>
                  <input
                    id="college"
                    aria-invalid={Boolean(fieldErrors.college)}
                    aria-describedby={fieldErrors.college ? "college-error" : undefined}
                    className={inputClass("college")}
                    placeholder="e.g. IIT Bombay / Independent"
                    value={formData.college}
                    onChange={(e) => updateField("college", e.target.value)}
                    onBlur={() => handleBlur("college")}
                  />
                  <FieldError id="college" message={fieldErrors.college} />
                </div>

                <div className="sm:col-span-2">
                  <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="github">
                    GitHub Username *
                  </label>
                  <GitHubUsernameInput
                    id="github"
                    required
                    value={formData.github}
                    onChange={(val) => updateField("github", val)}
                    onBlur={() => handleBlur("github")}
                    onVerificationChange={(st) => handleGithubVerification("github", st)}
                    error={fieldErrors.github}
                    placeholder="e.g. aarav-dev (Will own the hackathon repository)"
                  />
                  <FieldAvailabilityHint
                    state={availabilityStates.github}
                    hasError={Boolean(fieldErrors.github)}
                    availableText="Available for registration"
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: Squad Details */}
          {step === 3 && (
            <div>
              <div className="border-b border-sand-border/15 pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
                  Squad Configuration
                </h2>
                <p className="text-xs text-[#9e8e7c] mt-1">
                  Define your squad name and add optional collaborators (1–4 members total). Leave member slots blank if participating alone.
                </p>
              </div>

              <div className="mt-6 space-y-6">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="teamName">
                      Team Name *
                    </label>
                    <input
                      id="teamName"
                      aria-invalid={Boolean(fieldErrors.teamName)}
                      aria-describedby={fieldErrors.teamName ? "teamName-error" : undefined}
                      className={inputClass("teamName")}
                      placeholder="e.g. Team Null"
                      value={formData.teamName}
                      onChange={(e) => updateField("teamName", e.target.value)}
                      onBlur={() => handleBlur("teamName")}
                    />
                    <FieldError id="teamName" message={fieldErrors.teamName} />
                  </div>

                  <div>
                    <label className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]" htmlFor="teamLeader">
                      Team Leader Name
                    </label>
                    <input
                      id="teamLeader"
                      className="input mt-1.5"
                      placeholder="Lead coordinator"
                      value={formData.fullName || formData.teamLeader}
                      readOnly
                    />
                  </div>
                </div>

                {/* Member 2, 3, 4 Optional Sections */}
                {([
                  { num: 2, prefix: "member2" as const },
                  { num: 3, prefix: "member3" as const },
                  { num: 4, prefix: "member4" as const },
                ] as const).map(({ num, prefix }) => {
                  const nameKey = `${prefix}Name` as FieldKey;
                  const emailKey = `${prefix}Email` as FieldKey;
                  const phoneKey = `${prefix}Phone` as FieldKey;
                  const githubKey = `${prefix}Github` as GithubFieldKey;

                  return (
                    <div
                      key={prefix}
                      className="rounded-xl border border-sand-border/15 bg-[#140e0a]/40 p-5"
                    >
                      <h3 className="font-serif text-base font-normal text-[#f0eae1] flex items-center justify-between">
                        <span>Member {num} (Optional)</span>
                        <span className="font-mono text-[10px] text-[#8e7a68]">Optional</span>
                      </h3>
                      <div className="mt-4 grid gap-4 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={nameKey}
                            className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]"
                          >
                            Full Name
                          </label>
                          <input
                            id={nameKey}
                            aria-invalid={Boolean(fieldErrors[nameKey])}
                            aria-describedby={fieldErrors[nameKey] ? `${nameKey}-error` : undefined}
                            className={inputClass(nameKey)}
                            placeholder={num === 2 ? "e.g. Rohan Verma" : "Full Name"}
                            value={formData[nameKey as keyof typeof formData]}
                            onChange={(e) => updateField(nameKey, e.target.value)}
                            onBlur={() => handleBlur(nameKey)}
                          />
                          <FieldError id={nameKey} message={fieldErrors[nameKey]} />
                        </div>

                        <div>
                          <label
                            htmlFor={emailKey}
                            className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]"
                          >
                            Email Address
                          </label>
                          <input
                            id={emailKey}
                            type="email"
                            aria-invalid={Boolean(fieldErrors[emailKey])}
                            aria-describedby={fieldErrors[emailKey] ? `${emailKey}-error` : undefined}
                            className={inputClass(emailKey)}
                            placeholder={num === 2 ? "e.g. rohan@example.com" : "Email"}
                            value={formData[emailKey as keyof typeof formData]}
                            onChange={(e) => updateField(emailKey, e.target.value)}
                            onBlur={() => handleBlur(emailKey)}
                          />
                          <FieldError id={emailKey} message={fieldErrors[emailKey]} />
                          <FieldAvailabilityHint
                            state={availabilityStates[emailKey]}
                            hasError={Boolean(fieldErrors[emailKey])}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={phoneKey}
                            className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]"
                          >
                            Mobile Number
                          </label>
                          <div className="relative">
                            <span
                              aria-hidden="true"
                              className="pointer-events-none absolute left-4 top-1/2 mt-[3px] -translate-y-1/2 border-r border-sand-border/25 pr-2.5 font-mono text-sm text-[#e0b885]"
                            >
                              +91
                            </span>
                            <input
                              id={phoneKey}
                              type="tel"
                              inputMode="numeric"
                              autoComplete="tel-national"
                              maxLength={18}
                              aria-invalid={Boolean(fieldErrors[phoneKey])}
                              aria-describedby={fieldErrors[phoneKey] ? `${phoneKey}-error` : undefined}
                              className={inputClass(phoneKey, "pl-16 font-mono")}
                              placeholder="9123456789"
                              value={formData[phoneKey as keyof typeof formData]}
                              onChange={(e) => updateField(phoneKey, e.target.value)}
                              onBlur={() => handleBlur(phoneKey)}
                            />
                          </div>
                          <FieldError id={phoneKey} message={fieldErrors[phoneKey]} />
                          <FieldAvailabilityHint
                            state={availabilityStates[phoneKey]}
                            hasError={Boolean(fieldErrors[phoneKey])}
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={githubKey}
                            className="font-mono text-xs uppercase tracking-wider text-[#8e7a68]"
                          >
                            GitHub Handle{" "}
                            <span className="normal-case text-[#8e7a68]/70">(optional)</span>
                          </label>
                          <div className="relative mt-1.5">
                            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm text-[#8e7a68]">
                              @
                            </span>
                            <input
                              id={githubKey}
                              type="text"
                              autoCapitalize="none"
                              autoCorrect="off"
                              spellCheck={false}
                              maxLength={40}
                              aria-invalid={Boolean(fieldErrors[githubKey])}
                              aria-describedby={fieldErrors[githubKey] ? `${githubKey}-error` : undefined}
                              className={inputClass(githubKey, "pl-8 font-mono")}
                              placeholder={num === 2 ? "e.g. rohan-dev" : "Optional GitHub handle"}
                              value={formData[githubKey]}
                              onChange={(e) =>
                                updateField(githubKey, e.target.value.replace(/^@+/, ""))
                              }
                              onBlur={() => handleBlur(githubKey)}
                            />
                          </div>
                          <FieldError id={githubKey} message={fieldErrors[githubKey]} />
                          <FieldAvailabilityHint
                            state={availabilityStates[githubKey]}
                            hasError={Boolean(fieldErrors[githubKey])}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 4: Project Proposal (Optional) */}
          {step === 4 && (
            <div>
              <div className="border-b border-sand-border/15 pb-4">
                <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
                  Submit Project Proposal (Optional)
                </h2>
              </div>

              <div className="mt-6 space-y-6">
                {/* Proposal Guidelines */}
                <div className="rounded-xl border border-sand-border/15 bg-[#140e0a]/50 p-5">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#c89f6d]">
                    Proposal Guidelines
                  </p>
                  <ul className="mt-3 space-y-2 text-xs leading-relaxed text-[#d6cec2]">
                    <li className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c89f6d]" aria-hidden="true" />
                      <span>Accepted formats: PPTX or PDF.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c89f6d]" aria-hidden="true" />
                      <span>Maximum 7 slides/pages and 5 MB file size.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#c89f6d]" aria-hidden="true" />
                      <span>
                        Include your registered team name, project title, problem statement, proposed solution, key features and planned technology stack.
                      </span>
                    </li>
                  </ul>
                </div>

                {/* Premium File Upload Component */}
                <ProposalUploadField
                  fileInfo={proposalFileInfo}
                  error={fieldErrors.proposalPdf}
                  uploadProgress={uploadProgress}
                  disabled={submitting}
                  onSelectFile={handleSelectFile}
                  onRemoveFile={handleRemoveFile}
                  onSkip={handleSkipProposal}
                />

                {/* Optional Skip / Email Notice */}
                <div className="rounded-xl border border-[#c89f6d]/25 bg-[#16100c]/75 p-5">
                  <h3 className="font-serif text-base font-normal text-[#f0eae1]">
                    Don&apos;t have your proposal ready yet?
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#bfb2a2]">
                    No problem! You can skip this step and complete your registration. Once your proposal is ready, send it to{" "}
                    <a
                      href="mailto:admin@hyperlearningtech.in"
                      className="font-mono text-[#ffd89b] underline decoration-[#e0b885]/40 underline-offset-4 hover:text-white"
                    >
                      admin@hyperlearningtech.in
                    </a>{" "}
                    with your registered team name and registration ID.
                  </p>
                  <p className="mt-2 font-mono text-[11px] text-[#c89f6d]">
                    Proposal submission is completely optional during registration.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* STEP 5: Registration Checkout & UPI Payment */}
          {step === 5 && (
            <div className="space-y-8">
              {/* Heading */}
              <div className="border-b border-sand-border/15 pb-5">
                <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#f0eae1]">
                  Complete Your Registration
                </h2>
              </div>

              {/* Compact Team Header & Primary Total Payable */}
              <div className="border-b border-sand-border/15 pb-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                  <div className="space-y-1">
                    <p className="font-serif text-xl text-[#f0eae1]">
                      {formData.teamName || "Your Squad"}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#9e8e7c]">
                      <span>Squad (1–4 Members)</span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => setShowCheckoutDetails((prev) => !prev)}
                        aria-expanded={showCheckoutDetails}
                        className="inline-flex items-center gap-1 text-[#c89f6d] hover:text-[#e6c394] transition-colors"
                      >
                        <span>View Details</span>
                        {showCheckoutDetails ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                      </button>
                    </div>
                  </div>

                  {/* Primary Visual Element: Total Payable Amount */}
                  <div className="sm:text-right">
                    <div className="flex items-baseline gap-2.5 sm:justify-end">
                      {activeDiscountFormatted && (
                        <span className="text-base text-[#8e7a68] line-through">
                          {activeOriginalFeeFormatted}
                        </span>
                      )}
                      <span className="font-serif text-3xl sm:text-4xl font-normal text-[#f0eae1] tabular-nums">
                        {activeFinalPayableFormatted}
                      </span>
                    </div>
                    {activeDiscountFormatted && (
                      <p className="mt-1 text-xs font-medium text-emerald-400">
                        You saved {activeDiscountFormatted}
                      </p>
                    )}
                  </div>
                </div>

                {showCheckoutDetails && (
                  <div className="mt-5 grid gap-2.5 border-t border-sand-border/10 pt-4 text-xs text-[#9e8e7c]">
                    <div className="flex justify-between gap-4">
                      <span>Lead Participant</span>
                      <span className="text-[#f0eae1] text-right">
                        {formData.fullName || "—"} ({formData.github ? `@${formData.github}` : "—"})
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span>Proposal Deck</span>
                      <span className="text-[#f0eae1] text-right">
                        {proposalFileInfo
                          ? `${proposalFileInfo.originalName} (${(
                              proposalFileInfo.sizeBytes /
                              (1024 * 1024)
                            ).toFixed(2)} MB)`
                          : "Optional — submit later via email"}
                      </span>
                    </div>
                    {referralState.status === "valid" && (
                      <div className="flex justify-between gap-4">
                        <span>Referral Attribution</span>
                        <span className="font-mono text-[#c89f6d] text-right">
                          {referralState.code} ({referralState.ambassadorName})
                        </span>
                      </div>
                    )}
                    {activeDiscountFormatted && activeDiscountLabel && (
                      <div className="flex justify-between gap-4">
                        <span>Applied Discount ({activeDiscountLabel})</span>
                        <span className="text-emerald-400 text-right">
                          -{activeDiscountFormatted}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Expandable Referral & Coupon Controls */}
              <div className="space-y-4">
                {/* Referral Code Control */}
                <div>
                  {referralState.status === "valid" && !fieldErrors.referralCode ? (
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="text-emerald-400">
                          Referral code verified (<span className="font-mono">{referralState.code}</span>)! You&apos;ve saved {referralState.discountFormatted}.
                        </span>
                        <button
                          type="button"
                          onClick={handleRemoveReferral}
                          className="text-xs text-[#9e8e7c] hover:text-red-300 underline underline-offset-4 transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                      {couponState.status === "applied" && (
                        <p className="text-xs text-[#c89f6d]">
                          Coupon discount ({couponState.discountFormatted}) takes priority. Your referral attribution for {referralState.code} stays active.
                        </p>
                      )}
                    </div>
                  ) : !isReferralExpanded ? (
                    <button
                      type="button"
                      onClick={() => setShowReferralInput(true)}
                      className="text-xs sm:text-sm text-[#c89f6d] hover:text-[#e6c394] underline underline-offset-4 transition-colors"
                    >
                      Have a referral code? — Get 10% OFF
                    </button>
                  ) : (
                    <div className="max-w-md space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="referralCode"
                          className="text-xs text-[#bfb2a2]"
                        >
                          Campus Ambassador Referral Code
                        </label>
                        {!formData.referralCode.trim() && referralState.status === "idle" && (
                          <button
                            type="button"
                            onClick={() => setShowReferralInput(false)}
                            className="text-xs text-[#8e7a68] hover:text-[#f0eae1]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#8e7a68]">
                        Apply a valid referral code to get an instant 10% OFF on your registration.
                      </p>
                      <div className="flex gap-2">
                        <input
                          id="referralCode"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.referralCode)}
                          aria-describedby={
                            fieldErrors.referralCode ? "referralCode-error" : undefined
                          }
                          disabled={referralState.status === "checking"}
                          className={`input font-mono text-xs uppercase tracking-wider flex-1 ${
                            fieldErrors.referralCode
                              ? "border-red-500/75 focus:border-red-400 focus:ring-red-500/30"
                              : ""
                          }`}
                          placeholder="e.g. HLTCA482"
                          value={formData.referralCode}
                          onChange={(e) => updateField("referralCode", e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void validateReferralWithServer(formData.referralCode);
                            }
                          }}
                        />
                        <button
                          type="button"
                          className="btn-secondary shrink-0 px-4 py-2 text-xs"
                          disabled={
                            referralState.status === "checking" ||
                            !formData.referralCode.trim()
                          }
                          onClick={() => void validateReferralWithServer(formData.referralCode)}
                        >
                          {referralState.status === "checking" ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            "Apply"
                          )}
                        </button>
                      </div>
                      <FieldError id="referralCode" message={fieldErrors.referralCode} />
                      {(referralState.status === "invalid" || formData.referralCode.trim().length > 0) && (
                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <span className="text-[11px] text-[#9e8e7c]">
                            Optional — continue at {couponState.status === "applied" ? couponState.finalPayableFormatted : "₹200"} without a referral.
                          </span>
                          <button
                            type="button"
                            onClick={handleRemoveReferral}
                            className="text-xs text-[#c89f6d] hover:text-red-300 underline underline-offset-4 shrink-0 transition-colors"
                          >
                            Clear Code
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Coupon Code Control */}
                <div>
                  {couponState.status === "applied" && !fieldErrors.couponCode ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-emerald-400">
                        Coupon applied successfully (<span className="font-mono">{couponState.code}</span>)! You&apos;ve saved {couponState.discountFormatted}.
                      </span>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="text-xs text-[#9e8e7c] hover:text-red-300 underline underline-offset-4 transition-colors"
                      >
                        Remove
                      </button>
                    </div>
                  ) : !isCouponExpanded ? (
                    <button
                      type="button"
                      onClick={() => setShowCouponInput(true)}
                      className="text-xs sm:text-sm text-[#c89f6d] hover:text-[#e6c394] underline underline-offset-4 transition-colors"
                    >
                      Have a coupon code? — Save ₹40
                    </button>
                  ) : (
                    <div className="max-w-md space-y-1.5">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor="couponCode"
                          className="text-xs text-[#bfb2a2]"
                        >
                          Have a coupon code?
                        </label>
                        {!couponInput.trim() && couponState.status === "idle" && (
                          <button
                            type="button"
                            onClick={() => setShowCouponInput(false)}
                            className="text-xs text-[#8e7a68] hover:text-[#f0eae1]"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                      <p className="text-xs text-[#8e7a68]">
                        Apply a valid coupon to get a flat ₹40 OFF.
                      </p>
                      <div className="flex gap-2">
                        <input
                          id="couponCode"
                          type="text"
                          aria-invalid={Boolean(fieldErrors.couponCode)}
                          aria-describedby={
                            fieldErrors.couponCode ? "couponCode-error" : undefined
                          }
                          disabled={couponState.status === "checking"}
                          className={`input font-mono text-xs uppercase tracking-wider flex-1 ${
                            fieldErrors.couponCode
                              ? "border-red-500/75 focus:border-red-400 focus:ring-red-500/30"
                              : ""
                          }`}
                          placeholder="Enter coupon code"
                          value={couponInput}
                          onChange={(e) => {
                            setCouponInput(e.target.value.toUpperCase());
                            if (couponState.status === "invalid") {
                              setCouponState({ status: "idle" });
                            }
                            if (fieldErrors.couponCode) {
                              setFieldErrors((prev) => {
                                const next = { ...prev };
                                delete next.couponCode;
                                return next;
                              });
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void applyCouponWithServer(couponInput);
                            }
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => void applyCouponWithServer(couponInput)}
                          disabled={couponState.status === "checking"}
                          className="btn-secondary shrink-0 px-4 py-2 text-xs"
                        >
                          {couponState.status === "checking" ? (
                            <Loader2 size={14} className="animate-spin" />
                          ) : (
                            "Apply"
                          )}
                        </button>
                      </div>
                      <FieldError id="couponCode" message={fieldErrors.couponCode} />
                      {(couponState.status === "invalid" || couponInput.trim().length > 0) && (
                        <div className="flex items-center justify-end pt-0.5">
                          <button
                            type="button"
                            onClick={handleRemoveCoupon}
                            className="text-xs text-[#c89f6d] hover:text-red-300 underline underline-offset-4 transition-colors"
                          >
                            Clear Code
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Reconciliation Alert (Preserved Prominently) */}
              {paymentAmountNotice && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-950/35 p-4 text-xs text-amber-200 leading-relaxed"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertCircle size={16} className="mt-0.5 shrink-0 text-amber-300" />
                    <span>{paymentAmountNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPaymentAmountNotice(null)}
                    aria-label="Dismiss payment amount notice"
                    className="shrink-0 rounded p-0.5 text-amber-300/80 hover:text-white"
                  >
                    <X size={14} />
                  </button>
                </div>
              )}

              {/* Centered Minimalistic UPI Payment Checkout */}
              {preflightState.status === "checking" ? (
                <div className="rounded-2xl border border-sand-border/20 bg-[#140e0a]/60 px-6 py-10 sm:px-10 text-center">
                  <div className="mx-auto flex max-w-md flex-col items-center">
                    <Loader2 size={28} className="animate-spin text-[#c89f6d]" />
                    <p className="mt-3 font-serif text-lg text-[#f0eae1]">
                      Verifying registration details...
                    </p>
                    <p className="mt-1 text-xs text-[#9e8e7c]">
                      Checking participant uniqueness and final pricing before loading the payment QR.
                    </p>
                  </div>
                </div>
              ) : preflightState.status !== "verified" ? (
                <div
                  role="alert"
                  className="rounded-2xl border border-red-500/30 bg-red-950/25 px-6 py-8 sm:px-10 text-center"
                >
                  <div className="mx-auto flex max-w-md flex-col items-center">
                    <AlertCircle size={28} className="text-red-400" />
                    <p className="mt-3 font-serif text-lg text-[#f0eae1]">
                      Payment QR Locked Until Validation Passes
                    </p>
                    <p className="mt-1.5 text-xs text-red-200/90 leading-relaxed">
                      {preflightState.status === "blocked"
                        ? preflightState.message
                        : "Verify your participant details before proceeding to UPI payment."}
                    </p>
                    <button
                      type="button"
                      onClick={() => void runPrePaymentPreflight()}
                      className="btn-secondary mt-5 text-xs"
                    >
                      Re-verify Details
                    </button>
                  </div>
                </div>
              ) : (
              <div className="rounded-2xl border border-sand-border/20 bg-[#140e0a]/60 px-6 py-8 sm:px-10">
                <div className="mx-auto flex max-w-md flex-col items-center text-center">
                  <h3 className="font-serif text-xl sm:text-2xl font-normal text-[#f0eae1]">
                    Scan &amp; Pay {activeFinalPayableFormatted}
                  </h3>

                  <div className="mt-6">
                    {qrLoadError ? (
                      <div
                        role="alert"
                        className="flex h-48 w-48 flex-col items-center justify-center rounded-xl border border-red-500/40 bg-red-950/20 p-4 text-center"
                      >
                        <AlertCircle size={32} className="text-red-400 mb-2" />
                        <p className="text-xs font-medium text-red-300">
                          Payment QR Unavailable
                        </p>
                        <p className="mt-1 text-[11px] text-red-400/90 leading-snug">
                          {qrLoadError}
                        </p>
                      </div>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        key={activeQrPath}
                        src={activeQrPath}
                        alt={`Official Payment QR (${activeFinalPayableFormatted})`}
                        className="h-48 w-48 object-contain rounded-xl bg-white p-2.5"
                        onLoad={() => setQrLoadError(null)}
                        onError={() => {
                          setQrLoadError(
                            `QR asset for ${activeFinalPayableFormatted} (${activeQrPath}) could not be loaded. Remove the discount or contact organisers.`
                          );
                        }}
                      />
                    )}
                  </div>

                  {/* Compact UPI ID + Copy Button */}
                  <div className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1c140e] px-3 py-1.5 text-xs">
                    <span className="font-mono text-[#c89f6d] select-all">
                      singhshivraj89969@okaxis
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      aria-label="Copy UPI ID"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-[#f0eae1] hover:bg-white/10 transition-colors"
                    >
                      {copiedUpi ? (
                        <>
                          <Check size={12} className="text-emerald-400" />
                          <span className="text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy size={12} />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Concise Payment Instructions */}
                  <ul className="mt-5 space-y-1.5 text-xs text-[#9e8e7c]">
                    <li>Scan using any UPI app.</li>
                    <li>Pay the exact displayed amount ({activeFinalPayableFormatted}).</li>
                    <li>Mention your team name in the payment note.</li>
                  </ul>

                  {/* UTR Input Below QR */}
                  <div className="mt-6 w-full text-left">
                    <label
                      htmlFor="transactionReference"
                      className="block text-xs font-medium text-[#d6cec2] mb-1.5"
                    >
                      UPI Transaction Reference / UTR *
                    </label>
                    <input
                      id="transactionReference"
                      aria-invalid={Boolean(fieldErrors.transactionReference)}
                      aria-describedby={
                        fieldErrors.transactionReference
                          ? "transactionReference-error"
                          : "transactionReference-help"
                      }
                      className={`input font-mono text-sm tracking-wider ${
                        fieldErrors.transactionReference
                          ? "border-red-500/75 focus:border-red-400 focus:ring-red-500/30"
                          : ""
                      }`}
                      placeholder="e.g. 432109876543"
                      value={formData.transactionReference}
                      onChange={(e) => updateField("transactionReference", e.target.value)}
                      onBlur={() => handleBlur("transactionReference")}
                    />
                    <p
                      id="transactionReference-help"
                      className="mt-1.5 text-[11px] text-[#8e7a68]"
                    >
                      12-digit UTR number from your UPI receipt. Verified manually after submission.
                    </p>
                    <FieldError
                      id="transactionReference"
                      message={fieldErrors.transactionReference}
                    />
                    <FieldAvailabilityHint
                      state={availabilityStates.transactionReference}
                      hasError={Boolean(fieldErrors.transactionReference)}
                      availableText="UTR reference looks unused"
                    />
                  </div>
                </div>
              </div>
              )}

              {/* Shortened Consent Declaration */}
              <div>
                <label className="flex items-start gap-3 text-xs leading-relaxed text-[#cfc6ba] cursor-pointer select-none">
                  <span className="relative mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center">
                    <input
                      id="consentAccepted"
                      type="checkbox"
                      required
                      aria-invalid={Boolean(fieldErrors.consentAccepted)}
                      aria-describedby={
                        fieldErrors.consentAccepted ? "consentAccepted-error" : undefined
                      }
                      checked={consentAccepted}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setConsentAccepted(checked);
                        setFieldErrors((prev) => {
                          const next = { ...prev };
                          if (checked) delete next.consentAccepted;
                          else {
                            next.consentAccepted =
                              "Please accept the integrity and consent declaration to submit your registration.";
                          }
                          return next;
                        });
                      }}
                      className={`peer h-5 w-5 cursor-pointer appearance-none rounded border-2 bg-[#1c140d] transition-colors checked:border-[#c89f6d] checked:bg-[#c89f6d] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#c89f6d]/60 ${
                        fieldErrors.consentAccepted
                          ? "border-red-400 ring-2 ring-red-500/35"
                          : "border-[#c89f6d]/70 hover:border-[#e0b885]"
                      }`}
                    />
                    <Check
                      size={13}
                      strokeWidth={3}
                      aria-hidden="true"
                      className="pointer-events-none absolute text-[#0c0907] opacity-0 transition-opacity peer-checked:opacity-100"
                    />
                  </span>
                  <span>
                    I confirm all team members consent to this registration, our work will be original, and our slot is confirmed upon payment verification.
                  </span>
                </label>
                <FieldError id="consentAccepted" message={fieldErrors.consentAccepted} />
              </div>
            </div>
          )}

          {/* Stepper Navigation Buttons */}
          <div className="mt-10 flex items-center justify-between border-t border-sand-border/15 pt-6">
            <button
              type="button"
              className="btn-secondary"
              onClick={back}
              disabled={step === 1 || submitting}
            >
              <ArrowLeft size={16} /> Back
            </button>

            {step < 5 ? (
              <button
                type="button"
                className="btn-primary"
                onClick={() => void next()}
                disabled={advancingStep}
              >
                {advancingStep ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Checking...
                  </>
                ) : (
                  <>
                    Continue <ArrowRight size={16} />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                className="btn-primary px-6 py-3 text-sm"
                onClick={handleSubmit}
                disabled={
                  submitting ||
                  preflightState.status !== "verified" ||
                  Boolean(qrLoadError) ||
                  couponState.status === "checking" ||
                  referralState.status === "checking"
                }
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Submitting...
                  </>
                ) : (
                  <>
                    Submit Registration <Check size={16} />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
