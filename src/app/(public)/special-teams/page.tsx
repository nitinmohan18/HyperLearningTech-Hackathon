import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Award, HeartHandshake, Users } from "lucide-react";
import {
  CORE_TEAM_MEMBERS,
  JUDGES,
  SPECIAL_CONTRIBUTORS,
  type Judge,
  type TeamMember,
  sortByDisplayOrder,
} from "@/data/special-teams";
import { JudgeProfileCard, TeamMemberProfileCard } from "@/components/team/ProfileCard";

export const metadata: Metadata = {
  title: "Our Special Teams",
  description:
    "Meet the judges, Core Team, and Special Acknowledgements behind HyperLearningTech Winter Hackathon '26.",
  alternates: {
    canonical: "/special-teams",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/special-teams",
    title: "Our Special Teams | HyperLearningTech Winter Hackathon '26",
    description:
      "Meet the people behind Winter Hackathon '26 — the individuals bringing ideas, innovation, and collaboration together to make this event possible.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "HyperLearningTech Winter Hackathon '26 — Our Special Teams",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Our Special Teams | HyperLearningTech",
    description:
      "Meet our judges, Core Team, and Special Acknowledgements powering Winter Hackathon '26.",
    images: ["/og-image.png"],
  },
};

function resolveVerifiedPublicImage(candidatePath?: string): string | undefined {
  if (!candidatePath || !candidatePath.startsWith("/")) return undefined;
  const rel = candidatePath.replace(/^\/+/, "");
  const absPath = join(process.cwd(), "public", rel);
  return existsSync(absPath) ? candidatePath : undefined;
}

const EXPECTED_CORE_IMAGE_BY_ID: Record<string, string> = {
  "shalini-ade": "/team/Core_Teams/shalini-ade.webp",
  "rayush-bisen": "/team/Core_Teams/rayush-bisen.webp",
  "pragati-khare": "/team/Core_Teams/pragati-khare.webp",
};

const EXPECTED_JUDGE_IMAGE_BY_ID: Record<string, string> = {
  "judge-01": "/team/Judges/judge-01.webp",
  "judge-02": "/team/Judges/judge-02.webp",
  "judge-03": "/team/Judges/judge-03.webp",
};

const EXPECTED_SPECIAL_IMAGE_BY_ID: Record<string, string> = {
  "darshan-sharma": "/team/Special_Teams/darshan-sharma.webp",
  "rohit-yadav": "/team/Special_Teams/rohit-yadav.webp",
  "mohit-baghel": "/team/Special_Teams/mohit-baghel.webp",
};

function withVerifiedImages<T extends TeamMember>(
  members: readonly T[],
  fallbackPathMap: Record<string, string>
): T[] {
  return sortByDisplayOrder(members).map((member) => ({
    ...member,
    image: resolveVerifiedPublicImage(member.image ?? fallbackPathMap[member.id]),
  }));
}

export default function SpecialTeamsPage() {
  const judges: Judge[] = sortByDisplayOrder(JUDGES).map((judge) => ({
    ...judge,
    image:
      judge.status === "revealed"
        ? resolveVerifiedPublicImage(judge.image ?? EXPECTED_JUDGE_IMAGE_BY_ID[judge.id])
        : undefined,
  }));

  const coreTeam = withVerifiedImages(CORE_TEAM_MEMBERS, EXPECTED_CORE_IMAGE_BY_ID);
  const specialContributors = withVerifiedImages(
    SPECIAL_CONTRIBUTORS,
    EXPECTED_SPECIAL_IMAGE_BY_ID
  );

  return (
    <div className="bg-[#0d0a08] min-h-screen">
      <div className="container-site section-pad max-w-6xl space-y-16">
        {/* Back Navigation */}
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#cbbca8] transition-colors hover:text-[#ffd89b]"
          >
            <ArrowLeft size={14} />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Hero Header */}
        <header className="max-w-3xl border-b border-white/[0.08] pb-10">
          <p className="font-mono text-xs font-semibold uppercase tracking-[0.26em] text-[#e0b885]">
            Winter Hackathon ’26 · Community &amp; Leadership
          </p>
          <h1 className="mt-4 font-serif text-4xl sm:text-5xl lg:text-6xl font-normal leading-[1.08] tracking-tight text-[#faf5ee]">
            Our{" "}
            <span className="italic text-[#ffd89b]">Special Teams</span>
          </h1>
          <p className="mt-5 text-base sm:text-lg leading-relaxed text-[#e6ddd0]">
            Meet the people behind Winter Hackathon ’26 — the individuals bringing ideas, innovation, and collaboration together to make this event possible.
          </p>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#bfb2a2]">
            Every great initiative is powered by passionate people. Get to know the team, judges, and contributors helping us create meaningful opportunities for the developer community.
          </p>
        </header>

        {/* Section 1 — Meet Our Judges */}
        <section aria-labelledby="judges-heading" className="space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.08] pb-5">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e0b885]">
                <Award size={13} aria-hidden="true" />
                <span>01 · Evaluation Panel</span>
              </p>
              <h2
                id="judges-heading"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Meet Our Judges
              </h2>
              <p className="text-sm leading-relaxed text-[#cfc6ba]">
                Meet the industry professionals and experienced minds who will evaluate innovation, technical excellence, creativity, and real-world impact.
              </p>
            </div>
            <span className="font-mono text-xs text-[#e0b885]/85 shrink-0">
              {judges.length} Evaluation Seats
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {judges.map((judge, idx) => (
              <JudgeProfileCard key={judge.id} judge={judge} index={idx} />
            ))}
          </div>
        </section>

        {/* Section 2 — Meet Our Core Team */}
        <section aria-labelledby="core-team-heading" className="space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.08] pb-5">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e0b885]">
                <Users size={13} aria-hidden="true" />
                <span>02 · Event Organisers</span>
              </p>
              <h2
                id="core-team-heading"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Meet Our Core Team
              </h2>
              <p className="text-sm leading-relaxed text-[#cfc6ba]">
                The people driving ideas, coordination, outreach, and innovation behind our initiatives.
              </p>
            </div>
            <span className="font-mono text-xs text-[#e0b885]/85 shrink-0">
              {coreTeam.length} Core Members
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {coreTeam.map((member) => (
              <TeamMemberProfileCard key={member.id} member={member} />
            ))}
          </div>
        </section>

        {/* Section 3 — Special Acknowledgements */}
        <section aria-labelledby="acknowledgements-heading" className="space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.08] pb-5">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e0b885]">
                <HeartHandshake size={13} aria-hidden="true" />
                <span>03 · Community Appreciation</span>
              </p>
              <h2
                id="acknowledgements-heading"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Special Acknowledgements
              </h2>
              <p className="text-sm leading-relaxed text-[#cfc6ba]">
                Recognizing the individuals whose trust, encouragement, and valuable contributions have helped bring our vision to life.
              </p>
            </div>
            <span className="font-mono text-xs text-[#e0b885]/85 shrink-0">
              {specialContributors.length} Special Contributors
            </span>
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {specialContributors.map((contributor) => (
              <TeamMemberProfileCard key={contributor.id} member={contributor} />
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
