import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Award, Download, Sparkles } from "lucide-react";
import ProblemCatalogueClient from "@/components/problem-statements/ProblemCatalogueClient";
import { PDF_DOWNLOAD_FILENAME, problemCatalogue } from "@/lib/problem-statements";

export const metadata: Metadata = {
  title: "Problem Statements Catalogue",
  description:
    "Explore 55 optional, research-informed software problem statements across 11 elective tracks for HyperLearningTech Winter Hackathon '26, including ₹2,097 in Sustainability Impact Awards.",
  alternates: {
    canonical: "/problem-statements",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/problem-statements",
    title: "Problem Statements Catalogue | HyperLearningTech Winter Hackathon '26",
    description:
      "55 optional software problem statements across 11 elective tracks for the 24-hour online HyperLearningTech Winter Hackathon '26.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "HyperLearningTech Winter Hackathon '26 — Problem Statements Catalogue",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Problem Statements Catalogue | HyperLearningTech",
    description:
      "55 optional software challenges across 11 elective tracks. Your problem. Your choice.",
    images: ["/og-image.png"],
  },
};

export default function ProblemStatementsPage() {
  const sustainabilityTracks = problemCatalogue.tracks.filter((t) => t.group === "Sustainability");

  return (
    <div className="bg-[#0d0a08] min-h-screen">
      <div className="container-site section-pad max-w-5xl space-y-8">
        {/* Back Navigation */}
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.18em] text-[#cbbca8] hover:text-[#ffd89b] transition-colors"
          >
            <ArrowLeft size={14} />
            <span>Back to Home</span>
          </Link>
        </div>

        {/* Page Header */}
        <header className="space-y-5 border-b border-white/[0.08] pb-8">
          <div className="space-y-3 max-w-3xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.25em] text-[#e0b885]">
              {problemCatalogue.catalogueTitle} · v{problemCatalogue.version} · Software-Only
            </p>
            <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-normal leading-[1.08] tracking-tight text-[#faf5ee]">
              Real problems.{" "}
              <span className="italic text-[#ffd89b]">Software solutions.</span>
            </h1>
            <p className="text-base sm:text-lg leading-relaxed text-[#d6cec2]">
              55 optional problem statements across 11 elective tracks.
            </p>
          </div>

          {/* Compact Catalogue Overview & PDF Download */}
          <div className="flex flex-col gap-5 pt-2 lg:flex-row lg:items-center lg:justify-between">
            <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-md">
              <div className="rounded-xl border border-white/[0.1] bg-[#150e0a] px-3.5 py-2.5">
                <p className="font-serif text-2xl sm:text-3xl text-[#ffd89b]">
                  {problemCatalogue.problemCount}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#b8ada0]">
                  Problems
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.1] bg-[#150e0a] px-3.5 py-2.5">
                <p className="font-serif text-2xl sm:text-3xl text-[#ffd89b]">
                  {problemCatalogue.trackCount}
                </p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#b8ada0]">
                  Tracks
                </p>
              </div>
              <div className="rounded-xl border border-white/[0.1] bg-[#150e0a] px-3.5 py-2.5">
                <p className="font-serif text-2xl sm:text-3xl text-[#ffd89b]">24h</p>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#b8ada0]">
                  Build Window
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href={problemCatalogue.pdfUrl}
                download={PDF_DOWNLOAD_FILENAME}
                className="inline-flex items-center gap-2 rounded-xl border border-[#e0b885]/50 bg-gradient-to-b from-[#fbf8f3] to-[#e8decb] px-5 py-3 text-sm font-semibold text-[#18110b] shadow-lg transition-opacity hover:opacity-95"
              >
                <Download size={16} />
                <span>Download Full Catalogue PDF</span>
              </a>

              <Link
                href="/rules"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.14] bg-[#18100a] px-4 py-3 font-mono text-xs text-[#e2d8ca] hover:border-[#e0b885]/45 hover:text-white"
              >
                <span>Official Rulebook</span>
                <ArrowRight size={13} />
              </Link>
            </div>
          </div>
        </header>

        {/* Optional Reference Policy & Sustainability Impact Awards */}
        <section className="grid gap-4 lg:grid-cols-2" aria-label="Reference Policy and Category Awards">
          <div className="rounded-2xl border border-[#e0b885]/30 bg-[#18110b] p-5 sm:p-6 space-y-2.5">
            <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#e0b885]">
              Optional Reference Policy
            </p>
            <p className="font-serif text-xl text-[#faf5ee] leading-snug">
              Your problem. Your choice. These problem statements are optional references, not assigned or preferred projects.
            </p>
            <p className="text-xs sm:text-sm leading-relaxed text-[#cfc6ba]">
              Software-only builds — no hardware, sensors, IoT devices, or robotics. Bring your own problem or adapt any listed brief; selecting a problem statement carries no judging advantage, and teams should reuse secure auth, payment, email/SMS, and storage tools rather than rebuilding routine infrastructure.
            </p>
          </div>

          <div className="rounded-2xl border border-[#e0b885]/30 bg-[#18110b] p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#e0b885]">
                Sustainability Impact Awards
              </p>
              <span className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-[#ffd89b]">
                <Award size={13} />
                <span>Total: ₹{problemCatalogue.sustainabilityAwardTotalInr.toLocaleString("en-IN")}</span>
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {sustainabilityTracks.map((track) => (
                <div
                  key={track.id}
                  className="rounded-xl border border-white/[0.1] bg-[#110b08] p-3"
                >
                  <p className="font-mono text-xs font-bold text-[#ffd89b]">₹{track.awardInr}</p>
                  <p className="mt-1 text-xs font-medium text-[#faf5ee] leading-snug">
                    {track.title}
                  </p>
                </div>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-[#cbbca8]">
              Category awards apply to these 3 sustainability tracks (not per problem statement) and sit alongside our existing overall hackathon prizes. Open Electives carry no extra track-specific award in this catalogue.
            </p>
          </div>
        </section>

        {/* Client-side Search, Filters, Sorting & Catalogue List */}
        <ProblemCatalogueClient catalogue={problemCatalogue} />

        {/* Open Innovation Invitation Footer */}
        <section
          aria-label="Open Innovation Invitation"
          className="rounded-2xl border border-[#e0b885]/30 bg-[#160f0a] p-6 sm:p-8 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="max-w-2xl space-y-1.5">
            <p className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.2em] text-[#e0b885]">
              <Sparkles size={13} />
              <span>Open Innovation Invitation</span>
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-normal text-[#faf5ee]">
              Have a real problem of your own?
            </h2>
            <p className="text-xs sm:text-sm leading-relaxed text-[#d6cec2]">
              No reservation or pre-selection of a PS ID is required to register. Build any genuine, practical software solution within the 24-hour window ({problemCatalogue.eventDates}, {problemCatalogue.eventHours}).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href="/register"
              className="btn-primary inline-flex items-center gap-2"
            >
              <span>Register Squad</span>
              <ArrowRight size={15} />
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
