import Link from "next/link";
import { ArrowRight, Trophy, Medal, Award, ShieldCheck, FileCheck, Gift, Leaf, Recycle, Sparkles } from "lucide-react";
import { overallPrizes, specialPrizes, sustainabilityAwards, prizePoolMeta } from "@/data/prizes";

export default function PrizesPage() {
  const policies = [
    {
      title: "One award per project",
      icon: Trophy,
      copy: "A project can receive at most one cash award, even if eligible across multiple categories. The highest value award takes precedence.",
    },
    {
      title: "Ranking & Participation Certificates",
      icon: ShieldCheck,
      copy: "Eligible individual participants receive participation certificates; Top 25 ranked projects receive official ranking certificates for each squad member.",
    },
    {
      title: "Hidden surprise recognition",
      icon: Gift,
      copy: "Additional surprise rewards may conditionally be offered if the event achieves more than 75% ROI. These rewards are not guaranteed.",
    },
  ];

  const getRankIcon = (place: string) => {
    switch (place) {
      case "1st":
        return <Trophy size={18} className="text-[#c89f6d]" />;
      case "2nd":
      case "3rd":
        return <Medal size={18} className="text-[#c89f6d]/80" />;
      default:
        return <Award size={18} className="text-[#8e7a68]" />;
    }
  };

  return (
    <div className="bg-cream">
      <div className="container-site section-pad">
        <div className="max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-[0.3em] text-[#8e7a68]">
            Prize Pool & Awards
          </p>
          <h1 className="mt-4 font-serif text-4xl sm:text-6xl lg:text-7xl font-normal leading-[1.08] tracking-tight text-[#f0eae1]">
            {prizePoolMeta.totalCash} in <br />
            <span className="font-serif italic font-normal text-[#c89f6d]">
              guaranteed prize awards.
            </span>
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-relaxed text-[#9e8e7c] sm:text-lg">
            A total guaranteed prize pool of {prizePoolMeta.totalCash} distributed across {prizePoolMeta.positions} (Overall Top 5, 3 specialized excellence categories, and 3 sustainability impact awards), backed by transparent GitHub repository verification.
          </p>
        </div>

        {/* Overall Top 5 */}
        <div className="mt-14">
          <div className="flex items-center justify-between border-b border-sand-border/20 pb-3">
            <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
              Overall Rankings (Top 5)
            </h2>
            <span className="font-mono text-xs text-[#8e7a68]">UPI transfer within 2–4 hours post-results</span>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {overallPrizes.map((p) => (
              <div
                key={p.place}
                className="group flex flex-col justify-between rounded-2xl border border-sand-border/15 bg-[#120d09]/35 p-6 backdrop-blur-xl transition-all duration-300 hover:border-sand-border/40 hover:bg-[#18110b]/50 hover:-translate-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold uppercase tracking-widest text-[#8e7a68]">
                    {p.place} Place
                  </span>
                  {getRankIcon(p.place)}
                </div>
                <div className="mt-8">
                  <p className="font-serif text-3xl font-normal text-[#f0eae1]">{p.amount}</p>
                  <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-[#8e7a68]">
                    Direct cash reward
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Special Awards - 3 Tracks */}
        <div className="mt-14">
          <div className="flex items-center justify-between border-b border-sand-border/20 pb-3">
            <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
              Special Excellence Categories
            </h2>
            <span className="font-mono text-xs text-[#8e7a68]">3 Specialized Tracks · ₹499 each</span>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {specialPrizes.map((a) => (
              <div
                key={a.category}
                className="flex flex-col justify-between rounded-2xl border border-sand-border/15 bg-[#120d09]/35 p-7 backdrop-blur-xl transition-all duration-300 hover:border-sand-border/30"
              >
                <div>
                  <div className="flex items-center gap-3.5">
                    <div className="grid h-10 w-10 place-items-center rounded-xl border border-sand-border/25 bg-[#1c140d]/60 text-[#c89f6d] shadow-sm">
                      <Award size={18} />
                    </div>
                    <div>
                      <h3 className="font-serif text-xl font-normal text-[#f0eae1]">
                        {a.category}
                      </h3>
                      <p className="text-xs text-[#9e8e7c] mt-0.5">{a.trackLabel}</p>
                    </div>
                  </div>

                  <p className="mt-4 text-xs text-[#ded4c5] leading-relaxed">
                    {a.description}
                  </p>

                  <div className="mt-6 border-t border-sand-border/15 pt-3 flex items-center justify-between text-sm">
                    <span className="font-mono text-xs text-[#8e7a68]">
                      Dedicated Winner
                    </span>
                    <span className="font-mono font-semibold text-[#c89f6d]">
                      {a.prizeAmount}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Sustainability Impact Awards - 3 Tracks */}
        <div className="mt-14">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-sand-border/20 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Leaf size={18} className="text-[#98d8aa]" />
                <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
                  Sustainability Impact Awards
                </h2>
              </div>
              <p className="text-xs text-[#9e8e7c] mt-1">
                One winning team per category · Choose from the catalogue or bring your own real-world software problem
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-xs text-[#8e7a68]">3 Eco Tracks · ₹699 each (₹2,097 total)</span>
              <Link
                href="/problem-statements"
                className="inline-flex items-center gap-1.5 rounded-lg border border-sand-border/30 bg-[#1c140d]/70 px-3 py-1.5 font-mono text-xs text-[#c89f6d] hover:border-sand-border/60 hover:text-white transition-colors"
              >
                <span>Explore Problem Statements</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {sustainabilityAwards.map((a) => {
              const getIcon = () => {
                switch (a.iconName) {
                  case "leaf":
                    return <Leaf size={18} className="text-[#98d8aa]" />;
                  case "recycle":
                    return <Recycle size={18} className="text-[#7cd5c8]" />;
                  case "sparkles":
                    return <Sparkles size={18} className="text-[#c89f6d]" />;
                  default:
                    return <Award size={18} className="text-[#c89f6d]" />;
                }
              };

              return (
                <div
                  key={a.id}
                  className="flex flex-col justify-between rounded-2xl border border-sand-border/15 bg-[#120d09]/35 p-7 backdrop-blur-xl transition-all duration-300 hover:border-[#98d8aa]/40"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3.5">
                        <div className="grid h-10 w-10 place-items-center rounded-xl border border-sand-border/25 bg-[#1c140d]/60 text-[#98d8aa] shadow-sm">
                          {getIcon()}
                        </div>
                        <div>
                          <h3 className="font-serif text-xl font-normal text-[#f0eae1]">
                            {a.category}
                          </h3>
                          <p className="text-xs text-[#9e8e7c] mt-0.5">{a.trackLabel}</p>
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 text-xs text-[#ded4c5] leading-relaxed">
                      {a.description}
                    </p>

                    <div className="mt-6 border-t border-sand-border/15 pt-3 flex items-center justify-between text-sm">
                      <span className="font-mono text-xs text-[#8e7a68]">
                        1 Dedicated Winner
                      </span>
                      <span className="font-mono font-semibold text-[#ffd89b]">
                        {a.prizeAmount}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Rules & Eligibility Policies */}
        <div className="mt-14">
          <h2 className="font-serif text-2xl font-normal text-[#f0eae1]">
            Award Terms & Guidelines
          </h2>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {policies.map(({ title, icon: Icon, copy }) => (
              <div
                key={title}
                className="rounded-2xl border border-sand-border/15 bg-[#120d09]/35 p-7 backdrop-blur-xl transition-all duration-300 hover:border-sand-border/30"
              >
                <div className="grid h-10 w-10 place-items-center rounded-xl border border-sand-border/25 bg-[#1c140d]/60 text-[#c89f6d] shadow-sm">
                  <Icon size={18} />
                </div>
                <h3 className="mt-4 font-serif text-xl font-normal text-[#f0eae1]">{title}</h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#9e8e7c]">{copy}</p>
              </div>
            ))}
          </div>
        </div>

        {/* CTA */}
        <div className="mt-14 rounded-2xl border border-sand-border/20 bg-[#16100c]/40 p-7 sm:p-8 backdrop-blur-xl sm:flex sm:items-center sm:justify-between">
          <div>
            <h3 className="font-serif text-xl font-normal text-[#f0eae1]">
              Ready to build for rank and prizes?
            </h3>
            <p className="mt-1 text-sm text-[#9e8e7c]">
              Registrations close on 25 December. Register your entry in Squad format (1–4 members, ₹100 flat).
            </p>
          </div>
          <Link
            href="/register"
            className="btn-primary mt-4 shrink-0 sm:mt-0"
          >
            Register Now <ArrowRight size={16} />
          </Link>
        </div>
      </div>
    </div>
  );
}
