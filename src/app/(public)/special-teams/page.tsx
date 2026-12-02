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
import { JudgeProfileCard } from "@/components/team/ProfileCard";
import { TeamRevealGrid, type TeamRevealMember } from "@/components/ui/TeamRevealGrid";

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

const ACCENT_CYCLE = ["#e0b885", "#ff6b2b", "#ffd89b"] as const;

function toRevealMembers(members: readonly TeamMember[]): TeamRevealMember[] {
  return members.map((member, idx) => ({
    id: member.id,
    name: member.name,
    role: member.role,
    expertise: member.responsibilities,
    image: member.image,
    imagePosition: member.imagePosition,
    accent: ACCENT_CYCLE[idx % ACCENT_CYCLE.length],
    socials: {
      github: member.socialLinks?.github,
      linkedin: member.socialLinks?.linkedin,
      twitter: member.socialLinks?.x,
      instagram:
        member.socialLinks?.instagram ??
        (member.instagramHandle
          ? `https://www.instagram.com/${member.instagramHandle.replace(/^@/, "")}`
          : undefined),
      portfolio: member.socialLinks?.website,
      email: member.socialLinks?.email,
    },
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

  const coreTeam = toRevealMembers(
    withVerifiedImages(CORE_TEAM_MEMBERS, EXPECTED_CORE_IMAGE_BY_ID)
  );
  const specialContributors = toRevealMembers(
    withVerifiedImages(SPECIAL_CONTRIBUTORS, EXPECTED_SPECIAL_IMAGE_BY_ID)
  );

  return (
    <div className="bg-[#0d0a08] min-h-screen">
      <div className="container-site py-8 sm:py-16 max-w-6xl space-y-10 sm:space-y-14">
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
        <header className="max-w-3xl border-b border-white/[0.08] pb-6 sm:pb-8">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.24em] text-[#e0b885]">
            Winter Hackathon ’26 · Community &amp; Leadership
          </p>
          <h1 className="mt-3 font-serif text-3xl sm:text-5xl font-normal leading-[1.08] tracking-tight text-[#faf5ee]">
            Our{" "}
            <span className="italic text-[#ffd89b]">Special Teams</span>
          </h1>
          <p className="mt-3 text-sm sm:text-base leading-relaxed text-[#cfc6ba]">
            Meet the judges, organizers, and contributors making Winter Hackathon ’26 possible.
          </p>

          {/* Quick Jump Links (Mobile-friendly) */}
          <nav aria-label="Team sections" className="mt-5 flex flex-wrap gap-2">
            <a
              href="#judges"
              className="rounded-full border border-[#e0b885]/30 bg-[#1a120c] px-3.5 py-1.5 font-mono text-[11px] text-[#ffd89b] transition-colors hover:border-[#ffd89b]/60 hover:text-white"
            >
              Judges
            </a>
            <a
              href="#core-team"
              className="rounded-full border border-white/[0.1] bg-white/[0.03] px-3.5 py-1.5 font-mono text-[11px] text-[#d6cec2] transition-colors hover:border-white/25 hover:text-white"
            >
              Core Team
            </a>
            <a
              href="#acknowledgements"
              className="rounded-full border border-white/[0.1] bg-white/[0.03] px-3.5 py-1.5 font-mono text-[11px] text-[#d6cec2] transition-colors hover:border-white/25 hover:text-white"
            >
              Acknowledgements
            </a>
          </nav>
        </header>

        {/* Section 1 — Meet Our Judges */}
        <section id="judges" aria-labelledby="judges-heading" className="scroll-mt-24 space-y-4 sm:space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-white/[0.08] pb-4">
            <div className="max-w-2xl space-y-2">
              <p className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#e0b885]">
                <Award size={13} aria-hidden="true" />
                <span>01 · Judging Panel</span>
              </p>
              <h2
                id="judges-heading"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Meet Our Judges
              </h2>
              <p className="text-sm leading-relaxed text-[#cfc6ba]">
                Engineers, designers, and builders reviewing final submissions.
              </p>
            </div>
            <span className="font-mono text-xs text-[#e0b885]/85 shrink-0">
              {judges.length} Judges
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {judges.map((judge, idx) => (
              <JudgeProfileCard key={judge.id} judge={judge} index={idx} />
            ))}
          </div>
        </section>

        {/* Section 2 — Meet Our Core Team (Left-Right Editorial Hierarchy) */}
        <section id="core-team" aria-labelledby="core-team-heading" className="scroll-mt-24 border-t border-white/[0.08] pt-8 sm:pt-10 [content-visibility:auto] [contain-intrinsic-size:auto_500px]">
          <div className="grid gap-6 sm:gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
            <div className="space-y-3 border-b border-white/[0.08] pb-5 text-left lg:border-b-0 lg:border-r lg:pb-2 lg:pr-8">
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
              <p className="pt-1 font-mono text-xs text-[#e0b885]/85">
                {coreTeam.length} Core Members
              </p>
            </div>

            <div className="w-full lg:pl-2">
              <TeamRevealGrid members={coreTeam} compact autoPlay />
            </div>
          </div>
        </section>

        {/* Section 3 — Special Acknowledgements (Left-Right Editorial Hierarchy) */}
        <section id="acknowledgements" aria-labelledby="acknowledgements-heading" className="scroll-mt-24 border-t border-white/[0.08] pt-8 sm:pt-10 [content-visibility:auto] [contain-intrinsic-size:auto_500px]">
          <div className="grid gap-6 sm:gap-8 lg:grid-cols-[0.72fr_1.28fr] lg:items-start">
            <div className="space-y-3 border-b border-white/[0.08] pb-5 text-left lg:border-b-0 lg:border-r lg:pb-2 lg:pr-8">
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
              <p className="pt-1 font-mono text-xs text-[#e0b885]/85">
                {specialContributors.length} Special Contributors
              </p>
            </div>

            <div className="w-full lg:pl-2">
              <TeamRevealGrid members={specialContributors} compact autoPlay />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
