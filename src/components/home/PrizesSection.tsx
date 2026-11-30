"use client";

import Link from "next/link";
import {
  Trophy,
  Award,
  ArrowRight,
  ShieldCheck,
  Leaf,
} from "lucide-react";
import { specialPrizes, sustainabilityAwards, prizePoolMeta } from "@/data/prizes";
import { TestimonialsCard, type PrizeStackItem } from "@/components/core/testimonials-card";
import { TapReveal } from "@/components/core/tap-reveal";
import { ForestLeafReveal } from "@/components/core/forest-leaf-reveal";

export default function PrizesSection() {
  const prizeStackItems: PrizeStackItem[] = [
    {
      id: "1st",
      place: "1st",
      amount: "₹5,999",
      title: "Overall Champion",
      description: "Awarded to the most outstanding engineering solution with superior architecture, provable commit progression, and high product utility.",
      image: "/highlights/prize.jpg",
      perks: [
        "Direct ₹5,999 instant UPI cash transfer",
        "Winner Certificate with tamper-proof verification hash",
        "Featured spotlight on HyperLearningTech network",
      ],
      gradient: "linear-gradient(145deg, rgba(65, 42, 22, 0.9) 0%, rgba(28, 18, 10, 0.96) 100%)",
      badgeColor: "#ffd89b",
      accentColor: "#ffd89b",
    },
    {
      id: "2nd",
      place: "2nd",
      amount: "₹3,499",
      title: "Overall Runner-Up",
      description: "Awarded to the second-highest scoring project demonstrating excellent execution, clean code discipline, and seamless UX.",
      image: "/prizes/2nd.jpg",
      perks: [
        "Direct ₹3,499 instant UPI cash transfer",
        "Runner-Up Certificate with digital credential ID",
        "Community showcase inclusion",
      ],
      gradient: "linear-gradient(145deg, rgba(46, 36, 28, 0.9) 0%, rgba(22, 16, 12, 0.96) 100%)",
      badgeColor: "#e0b885",
      accentColor: "#e0b885",
    },
    {
      id: "3rd",
      place: "3rd",
      amount: "₹2,199",
      title: "Second Runner-Up",
      description: "Recognizing outstanding technical depth and functional delivery built entirely within the 24-hour sprint window.",
      image: "/prizes/3rd.jpg",
      perks: [
        "Direct ₹2,199 instant UPI cash transfer",
        "Podium Finalist digital certificate",
        "GitHub repository showcase",
      ],
      gradient: "linear-gradient(145deg, rgba(42, 28, 18, 0.9) 0%, rgba(18, 12, 8, 0.96) 100%)",
      badgeColor: "#d4af7a",
      accentColor: "#d4af7a",
    },
    {
      id: "4th",
      place: "4th",
      amount: "₹1,199",
      title: "Fourth Place",
      description: "Awarded for exceptional implementation and strong submission quality among all top general contenders.",
      image: "/prizes/4th.jpg",
      perks: [
        "Direct ₹1,199 instant UPI cash transfer",
        "Honorary Finalist credentials",
        "Official leaderboard listing",
      ],
      gradient: "linear-gradient(145deg, rgba(32, 23, 16, 0.9) 0%, rgba(16, 11, 8, 0.96) 100%)",
      badgeColor: "#b5a794",
      accentColor: "#b5a794",
    },
    {
      id: "5th",
      place: "5th",
      amount: "₹599",
      title: "Fifth Place",
      description: "Awarded for completing a functional, inspectable project achieving Top 5 overall ranking across jury rubrics.",
      image: "/prizes/5th.jpg",
      perks: [
        "Direct ₹599 instant UPI cash transfer",
        "Top 5 Merit Certificate",
        "Official leaderboard listing",
      ],
      gradient: "linear-gradient(145deg, rgba(28, 20, 14, 0.9) 0%, rgba(14, 10, 7, 0.96) 100%)",
      badgeColor: "#a89d90",
      accentColor: "#a89d90",
    },
  ];

  return (
    <section id="prizes" className="section-pad overflow-x-clip border-b border-white/[0.08] bg-cream">
      <div className="container-site">
        {/* Section Header: Clean, Balanced Editorial Typography with Crisp Border */}
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-center pb-8 border-b border-white/[0.08]">
          <div className="max-w-2xl">
            <h2 className="font-serif text-3xl sm:text-5xl font-normal tracking-tight text-white">
              Prizes & <span className="font-serif italic text-[#ffd89b]">Recognition</span>
            </h2>
            <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#c7baa8]">
              A total guaranteed prize pool of <strong className="text-white font-medium">{prizePoolMeta.totalCash}</strong> across 11 award positions, evaluated transparently via GitHub repositories.
            </p>
          </div>

          {/* Right Cash Prize: Vertically Balanced Typography */}
          <div className="flex flex-col md:items-end shrink-0 text-left md:text-right">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#a89d90]">
              TOTAL PRIZE POOL
            </span>
            <span className="font-serif text-4xl sm:text-5xl font-semibold text-[#ffd89b] tracking-tight leading-none mt-1.5">
              {prizePoolMeta.totalCash}
            </span>
            <span className="font-mono text-[11px] text-[#e0b885]/70 tracking-wide mt-1.5 hidden sm:inline-block">
              {prizePoolMeta.positions}
            </span>
          </div>
        </div>

        {/* 1. Overall Top 5 Standings */}
        <div className="mt-10 sm:mt-12">
          <div className="mb-6 flex items-center justify-between pb-3 border-b border-white/[0.06]">
            <div className="flex items-center gap-2">
              <Trophy size={16} className="text-[#ffd89b]" />
              <h3 className="font-serif text-xl sm:text-2xl font-normal text-white">
                Overall Top 5 Standings
              </h3>
            </div>
            <span className="font-mono text-xs text-[#ffd89b] tracking-wide">₹13,495 allocated</span>
          </div>

          {/* TestimonialsCard 3D Interactive Stack Template */}
          <TestimonialsCard
            items={prizeStackItems}
            showNavigation={true}
            showCounter={true}
          />
        </div>

        {/* 2. Category Excellence Awards */}
        <div className="mt-14 sm:mt-16">
          {/* Category Excellence Header */}
          <div className="mb-5 sm:mb-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-white/[0.06]">
            <div>
              <h3 className="font-serif text-lg sm:text-2xl font-normal text-white">
                Category Excellence Awards
              </h3>
            </div>
            <div className="flex items-center gap-2 font-mono text-[11px] sm:text-xs text-[#a89d90]">
              <span className="text-[#ffd89b] font-medium">3 Specialized Tracks</span>
              <span className="text-white/20">·</span>
              <span>₹1,497 Total Pool</span>
            </div>
          </div>

          <div className="grid gap-3 sm:gap-6 md:grid-cols-3">
            {specialPrizes.map((category, idx) => (
              <TapReveal
                key={category.category}
                label={`Reveal Award #${idx + 1}`}
                hideLabel="Close Card"
                duration={500}
                cellSize={6}
                shimmer={false}
                className="rounded-xl sm:rounded-2xl border border-white/[0.1] bg-[#140e0a]/95 sm:bg-[#140e0a]/90 sm:backdrop-blur-xl shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:border-[#ffd89b]/40 min-h-[82px] sm:min-h-[190px] transition-[border-color,background-color] duration-300"
              >
                <div className="flex flex-col justify-between h-full">
                  <div>
                    {/* Track Eyebrow */}
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#e0b885] font-semibold">
                        {category.trackLabel}
                      </span>
                    </div>

                    {/* Category Title */}
                    <h4 className="mt-1 font-serif text-lg sm:text-2xl font-normal text-white leading-tight">
                      {category.category}
                    </h4>

                    {/* Description */}
                    <p className="mt-2 text-[11px] sm:text-xs text-[#c7baa8] leading-relaxed">
                      {category.description}
                    </p>
                  </div>

                  {/* Clean Bottom Bar with Prize Award */}
                  <div className="mt-3.5 sm:mt-6 border-t border-white/[0.08] pt-2.5 sm:pt-3 flex items-center justify-between">
                    <span className="font-mono text-[10px] sm:text-[10.5px] uppercase tracking-wider text-[#a89d90]">
                      Award Prize
                    </span>
                    <span className="font-serif text-xl sm:text-3xl font-semibold text-[#ffd89b] tracking-tight">
                      {category.prizeAmount}
                    </span>
                  </div>
                </div>
              </TapReveal>
            ))}
          </div>
        </div>

        {/* 3. Sustainability Impact Awards */}
        <div className="mt-14 sm:mt-16">
          <div className="mb-5 sm:mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3 border-b border-white/[0.06]">
            <div>
              <div className="flex items-center gap-2">
                <Leaf size={16} className="text-[#98d8aa]" />
                <h3 className="font-serif text-lg sm:text-2xl font-normal text-white">
                  Sustainability Impact Awards
                </h3>
              </div>
              <p className="mt-1 text-xs text-[#b8ada0]">
                One winning team per category · Optional Problem Statements Catalogue or self-proposed real-world problem
              </p>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2 font-mono text-[11px] sm:text-xs text-[#a89d90]">
                <span className="text-[#98d8aa] font-medium">3 Eco Tracks</span>
                <span className="text-white/20">·</span>
                <span className="text-white font-medium">₹2,097 Total</span>
              </div>
              <Link
                href="/problem-statements"
                className="group inline-flex items-center gap-1.5 rounded-lg border border-[#e0b885]/30 bg-[#1c130b] px-3 py-1.5 font-mono text-[11px] font-medium text-[#ffd89b] transition-all duration-200 hover:border-[#ffd89b] hover:bg-[#261a0f] hover:text-white"
              >
                <span>Explore Problem Statements</span>
                <ArrowRight size={12} className="transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          <div className="grid gap-4 sm:gap-6 md:grid-cols-3">
            {sustainabilityAwards.map((award, idx) => {
              const renderEcoBadge = () => {
                switch (award.iconName) {
                  case "leaf":
                    return (
                      <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#98d8aa]/25 bg-gradient-to-br from-[#172b1e] to-[#0c140f] shadow-[inset_0_1px_0_rgba(152,216,170,0.18)]">
                        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-[#98d8aa]" fill="none" aria-hidden="true">
                          <path
                            d="M19.5 4.5C13 4.5 6.5 8 5.5 16.5C14 15.5 19.5 10.5 19.5 4.5Z"
                            fill="currentColor"
                            fillOpacity="0.16"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M4.5 19.5C8 15.5 12 11.5 16 8"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      </div>
                    );
                  case "recycle":
                    return (
                      <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#7cd5c8]/25 bg-gradient-to-br from-[#132826] to-[#0c1413] shadow-[inset_0_1px_0_rgba(124,213,200,0.18)]">
                        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-[#7cd5c8]" fill="none" aria-hidden="true">
                          <path
                            d="M12 4.5A7.5 7.5 0 0 1 19 9.5M19 9.5V6M19 9.5H15.5"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M19 14.5A7.5 7.5 0 0 1 7.5 18M5 14.5A7.5 7.5 0 0 1 9 5.2"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                          <circle cx="12" cy="12" r="2.2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.35" />
                        </svg>
                      </div>
                    );
                  case "sparkles":
                    return (
                      <div className="grid h-9 w-9 place-items-center rounded-xl border border-[#ffd89b]/25 bg-gradient-to-br from-[#241e12] to-[#110e09] shadow-[inset_0_1px_0_rgba(255,216,155,0.18)]">
                        <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-[#ffd89b]" fill="none" aria-hidden="true">
                          <path
                            d="M12 19.5V10.5M12 12C12 8.5 14.8 6 18 6C18 9.5 15.5 12 12 12ZM12 13.5C12 10.5 9.5 8 6 8C6 11 8.5 13.5 12 13.5Z"
                            stroke="currentColor"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path d="M8.5 19.5H15.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                      </div>
                    );
                  default:
                    return (
                      <div className="grid h-9 w-9 place-items-center rounded-xl border border-white/[0.12] bg-white/[0.04]">
                        <Award size={18} className="text-[#ffd89b]" />
                      </div>
                    );
                }
              };

              const ecoImage =
                award.iconName === "recycle"
                  ? "/eco/circular-canopy.jpg"
                  : award.iconName === "sparkles"
                    ? "/eco/innovation-canopy.jpg"
                    : "/eco/climate-canopy.jpg";

              return (
                <ForestLeafReveal
                  key={award.id}
                  image={ecoImage}
                  label={`Reveal Eco Award #${idx + 1}`}
                  hideLabel="Close Card"
                  className="rounded-xl sm:rounded-2xl border border-[#4d9364]/25 bg-[#0e1510]/95 shadow-[0_8px_24px_rgba(0,0,0,0.5)] hover:border-[#98d8aa]/50 min-h-[210px] sm:min-h-[230px]"
                >
                  <div className="flex flex-col justify-between h-full">
                    <div>
                      {/* Top Accent & Icon */}
                      <div className="flex items-center justify-between pr-9">
                        <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#98d8aa] font-semibold">
                          {award.trackLabel}
                        </span>
                        {renderEcoBadge()}
                      </div>

                      {/* Title */}
                      <h4 className="mt-3 font-serif text-lg sm:text-2xl font-normal text-white leading-tight">
                        {award.category}
                      </h4>

                      {/* Description */}
                      <p className="mt-2 text-[11px] sm:text-xs text-[#c7baa8] leading-relaxed">
                        {award.description}
                      </p>

                      <p className="mt-2 text-[10.5px] font-mono text-[#a89d90]">
                        1 Winning Team · {award.prizeAmount} Award
                      </p>
                    </div>

                    {/* Bottom Prize Bar */}
                    <div className="mt-5 border-t border-white/[0.08] pt-3 flex items-center justify-between">
                      <span className="font-mono text-[10px] sm:text-[10.5px] uppercase tracking-wider text-[#a89d90]">
                        Category Award
                      </span>
                      <span className="font-serif text-xl sm:text-2xl font-semibold text-[#ffd89b] tracking-tight">
                        {award.prizeAmount}
                      </span>
                    </div>
                  </div>
                </ForestLeafReveal>
              );
            })}
          </div>
        </div>

        {/* Prize Assurance Note: Compact & Responsive on Mobile */}
        <div className="mt-8 sm:mt-12 pt-5 sm:pt-6 border-t border-white/[0.06] flex flex-col sm:flex-row items-center justify-center gap-1.5 sm:gap-2 text-center text-[11px] sm:text-xs font-mono text-[#a89d90] px-2">
          <div className="flex items-center gap-1.5 shrink-0">
            <ShieldCheck size={13} className="text-[#ffd89b]" />
            <span className="text-[#ffd89b] font-medium">Guaranteed Settlement:</span>
          </div>
          <p className="leading-relaxed">
            Direct UPI disbursement within 48h of final verified repo freeze.
          </p>
        </div>
      </div>
    </section>
  );
}
