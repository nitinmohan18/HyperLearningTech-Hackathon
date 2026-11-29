import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CheckCircle2 } from "lucide-react";

export const metadata: Metadata = {
  title: "Automatic Referral Attribution | Campus Ambassador",
  description:
    "Referrals for HyperLearningTech Winter Hackathon '26 are tracked automatically through your personalised registration link and referral code.",
};

export default function SubmitReferralPage() {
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

        <div className="mt-4 rounded-xl border border-white/[0.1] bg-[#140e0a] p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-[#ffd89b]">
            <CheckCircle2 size={20} />
            <h1 className="font-serif text-2xl font-normal text-white">
              Automatic Referral Tracking
            </h1>
          </div>

          <p className="text-xs sm:text-sm leading-relaxed text-[#cfc6ba]">
            Manual referral claim forms are no longer required. When teams open your personalised{" "}
            <code className="font-mono text-[#ffd89b]">/register?ref=...</code> link or enter your{" "}
            <code className="font-mono text-[#ffd89b]">HLTCA</code> code at checkout, their 10% OFF discount and your referral attribution are recorded automatically in our database.
          </p>

          <p className="text-xs leading-relaxed text-[#8e8275]">
            Commissions are created automatically once participant UPI payments are verified by the organising committee.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link href="/campus-ambassador/apply" className="btn-primary text-xs sm:text-sm">
              <span>Get Your Instant Referral Link</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
