"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import {
  AmbassadorSuccessModal,
  type ActivatedAmbassadorInfo,
} from "@/components/campus-ambassador/AmbassadorSuccessModal";

interface ApplyFormState {
  fullName: string;
  email: string;
  whatsapp: string;
  background: string;
  organization: string;
  consent: boolean;
}

const INITIAL_STATE: ApplyFormState = {
  fullName: "",
  email: "",
  whatsapp: "",
  background: "",
  organization: "",
  consent: false,
};

const BACKGROUND_OPTIONS = [
  "College / University Student",
  "Other",
] as const;

export default function CampusAmbassadorApplyPage() {
  const [form, setForm] = useState<ApplyFormState>(INITIAL_STATE);
  const [errors, setErrors] = useState<Partial<Record<keyof ApplyFormState, string>>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `amb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );
  const [activatedAmbassador, setActivatedAmbassador] =
    useState<ActivatedAmbassadorInfo | null>(null);

  const validate = (): boolean => {
    const next: Partial<Record<keyof ApplyFormState, string>> = {};
    if (form.fullName.trim().length < 2) next.fullName = "Enter your full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      next.email = "Enter a valid email address";
    }
    const digits = form.whatsapp.replace(/\D/g, "");
    const local10 =
      digits.length >= 12 && digits.startsWith("91")
        ? digits.slice(2, 12)
        : digits.length === 11 && digits.startsWith("0")
          ? digits.slice(1, 11)
          : digits;
    if (!/^[6-9]\d{9}$/.test(local10)) {
      next.whatsapp = "Enter a valid 10-digit WhatsApp mobile number";
    }
    if (!form.background) next.background = "Select your background";
    if (
      form.background === "College / University Student" &&
      form.organization.trim().length < 2
    ) {
      next.organization = "Enter your college or university name";
    }
    if (!form.consent) next.consent = "Consent is required to join";
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      const res = await fetch("/api/campus-ambassador/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          email: form.email.trim(),
          whatsapp: form.whatsapp.trim(),
          background: form.background,
          organization: form.organization.trim() || null,
          consent: form.consent,
          idempotencyKey,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ambassador) {
        const field = data?.field as keyof ApplyFormState | undefined;
        if (field && data?.error) {
          setErrors((prev) => ({ ...prev, [field]: data.error }));
        } else {
          setServerError(
            data?.error || "Unable to register right now. Please try again."
          );
        }
        return;
      }

      setActivatedAmbassador({
        fullName: data.ambassador.fullName,
        referralCode: data.ambassador.referralCode,
        registrationUrl: data.ambassador.registrationUrl,
        emailStatus: data.emailStatus,
      });
    } catch {
      setServerError(
        "Network error while activating your ambassador link. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDone = () => {
    setActivatedAmbassador(null);
    setForm(INITIAL_STATE);
    setErrors({});
    setServerError(null);
    setIdempotencyKey(
      `amb_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    );
  };

  const inputClass =
    "w-full min-h-[40px] rounded-lg border border-white/[0.12] bg-[#0f0a07] px-3 py-2 text-base sm:text-sm text-white placeholder:text-[#786c5f] focus:border-[#e0b885] focus:outline-none transition-colors";
  const labelClass = "block text-xs font-medium text-[#d6cec2] mb-1";

  return (
    <div className="bg-[#0d0a08] min-h-screen">
      <div className="container-site py-8 sm:py-12 max-w-lg">
        <Link
          href="/campus-ambassador"
          className="inline-flex items-center gap-1.5 font-mono text-xs uppercase tracking-[0.16em] text-[#a89d90] hover:text-white transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Back</span>
        </Link>

        <div className="mt-4 rounded-xl border border-white/[0.1] bg-[#140e0a] p-5 sm:p-6">
          <div>
            <h1 className="font-serif text-2xl sm:text-3xl font-normal text-white">
              Campus Ambassador Registration
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#8e8275]">
              Instant activation · Free to join · Get your active 10% OFF referral link immediately
            </p>
          </div>

          {serverError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-red-950/35 p-3 text-xs text-red-200"
            >
              <AlertCircle size={15} className="mt-0.5 shrink-0 text-red-400" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="mt-5 pt-5 border-t border-white/[0.08]">
            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div>
                <label htmlFor="amb-fullName" className={labelClass}>
                  Full Name
                </label>
                <input
                  id="amb-fullName"
                  type="text"
                  value={form.fullName}
                  onChange={(e) => {
                    setForm({ ...form, fullName: e.target.value });
                    if (errors.fullName) setErrors((p) => ({ ...p, fullName: undefined }));
                  }}
                  placeholder="Your full name"
                  className={inputClass}
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-400">{errors.fullName}</p>
                )}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="amb-email" className={labelClass}>
                    Email
                  </label>
                  <input
                    id="amb-email"
                    type="email"
                    value={form.email}
                    onChange={(e) => {
                      setForm({ ...form, email: e.target.value });
                      if (errors.email) setErrors((p) => ({ ...p, email: undefined }));
                    }}
                    placeholder="you@email.com"
                    className={inputClass}
                  />
                  {errors.email && (
                    <p className="mt-1 text-xs text-rose-400">{errors.email}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="amb-whatsapp" className={labelClass}>
                    WhatsApp
                  </label>
                  <input
                    id="amb-whatsapp"
                    type="tel"
                    value={form.whatsapp}
                    onChange={(e) => {
                      setForm({ ...form, whatsapp: e.target.value });
                      if (errors.whatsapp) setErrors((p) => ({ ...p, whatsapp: undefined }));
                    }}
                    placeholder="+91 98765 43210"
                    className={inputClass}
                  />
                  {errors.whatsapp && (
                    <p className="mt-1 text-xs text-rose-400">{errors.whatsapp}</p>
                  )}
                </div>
              </div>

              <div>
                <label className={labelClass}>Background</label>
                <div className="mt-1 flex flex-wrap gap-5">
                  {BACKGROUND_OPTIONS.map((opt) => (
                    <label
                      key={opt}
                      className="flex min-h-[36px] items-center gap-2 cursor-pointer text-sm text-[#d6cec2] hover:text-white"
                    >
                      <input
                        type="radio"
                        name="background"
                        value={opt}
                        checked={form.background === opt}
                        onChange={(e) => {
                          setForm({ ...form, background: e.target.value });
                          if (errors.background) setErrors((p) => ({ ...p, background: undefined }));
                        }}
                        className="h-4 w-4 accent-[#e0b885]"
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
                {errors.background && (
                  <p className="mt-1 text-xs text-rose-400">{errors.background}</p>
                )}
              </div>

              <div>
                <label htmlFor="amb-organization" className={labelClass}>
                  {form.background === "Other"
                    ? "College / Organization (Optional)"
                    : "College / Organization"}
                </label>
                <input
                  id="amb-organization"
                  type="text"
                  value={form.organization}
                  onChange={(e) => {
                    setForm({ ...form, organization: e.target.value });
                    if (errors.organization) setErrors((p) => ({ ...p, organization: undefined }));
                  }}
                  placeholder={
                    form.background === "Other"
                      ? "Organization or community (optional)"
                      : "College or university name"
                  }
                  className={inputClass}
                />
                {errors.organization && (
                  <p className="mt-1 text-xs text-rose-400">{errors.organization}</p>
                )}
              </div>

              <div className="pt-1">
                <label className="flex items-start gap-2.5 cursor-pointer text-xs sm:text-sm text-[#b8ada0]">
                  <input
                    type="checkbox"
                    checked={form.consent}
                    onChange={(e) => {
                      setForm({ ...form, consent: e.target.checked });
                      if (errors.consent) setErrors((p) => ({ ...p, consent: undefined }));
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-white/20 bg-[#0f0a07] accent-[#e0b885]"
                  />
                  <span>
                    I agree to the{" "}
                    <Link
                      href="/campus-ambassador/terms"
                      target="_blank"
                      className="text-white underline underline-offset-4 hover:text-[#ffd89b]"
                    >
                      Terms &amp; Privacy Notice
                    </Link>
                    .
                  </span>
                </label>
                {errors.consent && (
                  <p className="mt-1 text-xs text-rose-400">{errors.consent}</p>
                )}
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="btn-primary w-full justify-center"
                >
                  {submitting ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Activating Your Link...</span>
                    </>
                  ) : (
                    "Get Instant Referral Link"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>

      {activatedAmbassador && (
        <AmbassadorSuccessModal
          ambassador={activatedAmbassador}
          onDone={handleDone}
        />
      )}
    </div>
  );
}
