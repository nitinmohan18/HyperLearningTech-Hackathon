"use client";

import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Instagram,
  Linkedin,
  MessageCircle,
  Send,
  Share2,
  Sparkles,
  X,
} from "lucide-react";

export interface ActivatedAmbassadorInfo {
  fullName: string;
  referralCode: string;
  registrationUrl: string;
  emailStatus?: "SENT" | "QUEUED" | "RETRY_SCHEDULED";
}

interface AmbassadorSuccessModalProps {
  ambassador: ActivatedAmbassadorInfo;
  onDone: () => void;
}

function buildPromoMessage(ambassador: ActivatedAmbassadorInfo): string {
  return [
    `Join HyperLearningTech Winter Hackathon '26 (26–27 Dec 2026 | Online | 24 Hours)!`,
    `Register using my official Campus Ambassador link to get an instant 10% OFF (₹200 → ₹180):`,
    ambassador.registrationUrl,
    `Or apply referral code ${ambassador.referralCode} during checkout.`,
  ].join("\n\n");
}

export function AmbassadorSuccessModal({
  ambassador,
  onDone,
}: AmbassadorSuccessModalProps) {
  const [copiedField, setCopiedField] = useState<
    "code" | "link" | "promo" | "instagram" | null
  >(null);
  const [canNativeShare, setCanNativeShare] = useState(false);

  const promoMessage = buildPromoMessage(ambassador);
  const shortShareText = `Register for HyperLearningTech Winter Hackathon '26 and get 10% OFF (₹200 → ₹180) with code ${ambassador.referralCode}:`;

  useEffect(() => {
    setCanNativeShare(
      typeof navigator !== "undefined" && typeof navigator.share === "function"
    );

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDone();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onDone]);

  const copyText = async (
    value: string,
    field: "code" | "link" | "promo" | "instagram"
  ) => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedField(field);
      window.setTimeout(() => {
        setCopiedField((prev) => (prev === field ? null : prev));
      }, 2500);
    } catch {
      // Fallback ignored gracefully if clipboard permissions blocked
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return;
    }
    try {
      await navigator.share({
        title: "HyperLearningTech Winter Hackathon '26 — 10% OFF Invite",
        text: shortShareText,
        url: ambassador.registrationUrl,
      });
    } catch {
      // Ignore user cancellation
    }
  };

  const encodedUrl = encodeURIComponent(ambassador.registrationUrl);
  const encodedWhatsapp = encodeURIComponent(promoMessage);
  const encodedXText = encodeURIComponent(shortShareText);

  const socialLinks = [
    {
      name: "WhatsApp",
      href: `https://wa.me/?text=${encodedWhatsapp}`,
      icon: MessageCircle,
      action: null as (() => void) | null,
    },
    {
      name: "Instagram",
      href: null as string | null,
      icon: Instagram,
      action: () => void copyText(promoMessage, "instagram"),
    },
    {
      name: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`,
      icon: Linkedin,
      action: null as (() => void) | null,
    },
    {
      name: "X",
      href: `https://twitter.com/intent/tweet?text=${encodedXText}&url=${encodedUrl}`,
      icon: Share2,
      action: null as (() => void) | null,
    },
    {
      name: "Telegram",
      href: `https://t.me/share/url?url=${encodedUrl}&text=${encodedXText}`,
      icon: Send,
      action: null as (() => void) | null,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ambassador-success-heading"
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 px-4 py-6 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onDone();
      }}
    >
      <div className="relative my-auto w-full max-w-lg rounded-2xl border border-[#c89f6d]/40 bg-[#140e0a] p-6 sm:p-8 shadow-2xl">
        <button
          type="button"
          onClick={onDone}
          aria-label="Close popup"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-[#9e8e7c] hover:bg-white/10 hover:text-white transition-colors"
        >
          <X size={18} />
        </button>

        {/* Success Header */}
        <div className="flex items-start gap-3 pr-8">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#c89f6d]/35 bg-[#1e150f] text-[#ffd89b]">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#c89f6d]">
              Instant Activation Complete
            </p>
            <h2
              id="ambassador-success-heading"
              className="mt-1 font-serif text-2xl sm:text-3xl font-normal text-[#f0eae1]"
            >
              You&apos;re Officially a Campus Ambassador!
            </h2>
          </div>
        </div>

        <p className="mt-3 text-xs sm:text-sm leading-relaxed text-[#cfc6ba]">
          Your personalised referral link is active. Start inviting participants and help them save 10% on registration.
        </p>

        {/* Ambassador Summary Card */}
        <div className="mt-5 space-y-3 rounded-xl border border-sand-border/20 bg-[#0f0a07] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#8e7a68]">Ambassador</span>
            <span className="font-medium text-[#f0eae1]">{ambassador.fullName}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#8e7a68]">Participant Benefit</span>
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-950/35 px-2.5 py-0.5 font-mono text-[11px] text-emerald-300">
              <Sparkles size={11} /> Instant 10% OFF (₹200 → ₹180)
            </span>
          </div>

          <div className="border-t border-sand-border/15 pt-3 flex items-center justify-between gap-3">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#8e7a68]">
                Active Referral Code
              </p>
              <p className="mt-0.5 font-mono text-base font-semibold tracking-wider text-[#ffd89b]">
                {ambassador.referralCode}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void copyText(ambassador.referralCode, "code")}
              className="btn-secondary h-8 px-3 text-xs shrink-0"
            >
              {copiedField === "code" ? (
                <>
                  <Check size={13} className="text-emerald-400" />
                  <span className="text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={13} />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>

          <div className="border-t border-sand-border/15 pt-3">
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#8e7a68]">
              Personalised Participant Registration URL
            </p>
            <p className="mt-1 rounded-lg border border-white/[0.08] bg-[#16100c] px-3 py-2 font-mono text-[11px] text-[#e6c394] break-all select-all">
              {ambassador.registrationUrl}
            </p>
            <div className="mt-2.5 flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                onClick={() => void copyText(ambassador.registrationUrl, "link")}
                className="btn-primary flex-1 justify-center py-2.5 text-xs"
              >
                {copiedField === "link" ? (
                  <>
                    <Check size={14} />
                    <span>Registration Link Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    <span>Copy Registration Link</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void copyText(promoMessage, "promo")}
                className="btn-secondary justify-center py-2.5 px-3.5 text-xs"
              >
                {copiedField === "promo" ? (
                  <>
                    <Check size={13} className="text-emerald-400" />
                    <span className="text-emerald-400">Message Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} />
                    <span>Copy Promotional Message</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Social Sharing */}
        <div className="mt-5">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#8e7a68] mb-2.5">
            Share With Your Network
          </p>
          <div className="grid grid-cols-5 gap-2">
            {socialLinks.map((item) => {
              const Icon = item.icon;
              if (item.action) {
                return (
                  <button
                    key={item.name}
                    type="button"
                    onClick={item.action}
                    title="Copy link and message for Instagram"
                    className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1b130d] px-2 py-2.5 text-[11px] text-[#d6cec2] hover:border-[#c89f6d]/50 hover:text-white transition-colors"
                  >
                    <Icon size={16} className="text-[#e0b885]" />
                    <span>{item.name}</span>
                  </button>
                );
              }
              return (
                <a
                  key={item.name}
                  href={item.href!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-[#1b130d] px-2 py-2.5 text-[11px] text-[#d6cec2] hover:border-[#c89f6d]/50 hover:text-white transition-colors"
                >
                  <Icon size={16} className="text-[#e0b885]" />
                  <span>{item.name}</span>
                </a>
              );
            })}
          </div>

          {copiedField === "instagram" && (
            <p className="mt-2 text-[11px] text-emerald-400">
              Link and promotional message copied for Instagram — paste it into your bio, Story link sticker, or DMs.
            </p>
          )}

          {canNativeShare && (
            <button
              type="button"
              onClick={() => void handleNativeShare()}
              className="mt-3 btn-secondary w-full justify-center py-2 text-xs"
            >
              <Share2 size={14} />
              <span>Share via Device Share Sheet</span>
            </button>
          )}
        </div>

        <p className="mt-4 text-[11px] text-[#8e7a68] leading-relaxed">
          Your referral code and sharing instructions have also been queued to your email inbox. Referrals are tracked automatically when teams register through your link.
        </p>

        <div className="mt-5 flex justify-end border-t border-sand-border/15 pt-4">
          <button
            type="button"
            onClick={onDone}
            className="btn-primary px-6 py-2.5 text-xs sm:text-sm"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
