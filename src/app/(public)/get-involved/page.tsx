import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  Building2,
  Code2,
  ExternalLink,
  FileText,
  Github,
  GraduationCap,
  Handshake,
  HeartHandshake,
  Instagram,
  Layers,
  LifeBuoy,
  Linkedin,
  Mail,
  Megaphone,
  MessageCircle,
  Phone,
  Scale,
  ShieldCheck,
  Sparkles,
  Users,
  type LucideIcon,
} from "lucide-react";
import {
  CONTRIBUTION_AREAS,
  OFFICIAL_COMMUNITY_CHANNELS,
  OFFICIAL_CONTACT,
  PARTNERSHIP_CATEGORIES,
  POLICY_RESOURCES,
  type CommunityChannel,
} from "@/data/community";

export const metadata: Metadata = {
  title: "Get Involved",
  description:
    "Partner with HyperLearningTech, contribute to Winter Hackathon '26, join our developer community, and explore official event guidelines.",
  alternates: {
    canonical: "/get-involved",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/get-involved",
    title: "Get Involved | HyperLearningTech Winter Hackathon '26",
    description:
      "Great ideas grow through collaboration. Partner with us, contribute to meaningful initiatives, and join the HyperLearningTech builder community.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "HyperLearningTech Winter Hackathon '26 — Get Involved",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Get Involved | HyperLearningTech",
    description:
      "Partner with us, contribute to Winter Hackathon '26, and join our developer community.",
    images: ["/og-image.png"],
  },
};

const PARTNER_ICONS: Record<string, LucideIcon> = {
  "community-partners": Users,
  "technology-partners": Code2,
  "media-partners": Megaphone,
  "academic-partners": GraduationCap,
  "industry-partners": Building2,
};

const CONTRIBUTION_ICONS: Record<string, LucideIcon> = {
  "event-support": Layers,
  mentorship: BookOpen,
  judging: Scale,
  "learning-resources": Sparkles,
  "prizes-support": Award,
  "volunteer-coordination": HeartHandshake,
};

const POLICY_ICONS: Record<string, LucideIcon> = {
  "hackathon-rules": Scale,
  "terms-and-conditions": FileText,
  "privacy-policy": ShieldCheck,
  "code-of-conduct": HeartHandshake,
  "participation-guidelines": BookOpen,
  "contact-support": LifeBuoy,
};

function XBrandIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4 fill-current"
      aria-hidden="true"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function renderChannelIcon(id: CommunityChannel["id"]) {
  switch (id) {
    case "whatsapp":
      return <MessageCircle size={17} aria-hidden="true" />;
    case "instagram":
      return <Instagram size={17} aria-hidden="true" />;
    case "linkedin":
      return <Linkedin size={17} aria-hidden="true" />;
    case "github":
      return <Github size={17} aria-hidden="true" />;
    case "x":
      return <XBrandIcon />;
  }
}

export default function GetInvolvedPage() {
  const partnershipMailto = `mailto:${OFFICIAL_CONTACT.primaryEmail}?subject=${encodeURIComponent(
    "Partnership Inquiry — HyperLearningTech Winter Hackathon '26"
  )}`;
  const contributeMailto = `mailto:${OFFICIAL_CONTACT.primaryEmail}?subject=${encodeURIComponent(
    "Contribute to Event — HyperLearningTech Winter Hackathon '26"
  )}`;
  const collaborateMailto = `mailto:${OFFICIAL_CONTACT.primaryEmail}?subject=${encodeURIComponent(
    "Collaboration Inquiry — HyperLearningTech"
  )}`;

  const whatsappCommunity = OFFICIAL_COMMUNITY_CHANNELS.find(
    (channel) => channel.id === "whatsapp"
  );

  return (
    <div className="bg-[#0d0a08] min-h-screen overflow-x-clip">
      <div className="container-site section-pad max-w-6xl space-y-16 sm:space-y-20">
        {/* Page Hero */}
        <header className="max-w-3xl space-y-6">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-[0.2em] text-[#e0b885] hover:text-white transition-colors"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Event Home</span>
          </Link>

          <div className="space-y-4">
            <p className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.28em] text-[#e0b885]">
              <Handshake size={14} aria-hidden="true" />
              <span>Collaborate &amp; Contribute</span>
            </p>

            <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-normal leading-[1.08] tracking-tight text-[#faf5ee]">
              Be Part of{" "}
              <span className="font-serif italic font-normal text-[#ffd89b]">
                Something Bigger.
              </span>
            </h1>

            <p className="max-w-2xl text-base leading-relaxed text-[#cfc6ba] sm:text-lg">
              Great ideas grow through collaboration. Partner with us, contribute to meaningful initiatives, and become part of a community building opportunities through technology.
            </p>
          </div>
        </header>

        {/* 01. Partner With Us */}
        <section
          id="partner"
          aria-labelledby="heading-partner"
          className="border-t border-white/[0.08] pt-10 sm:pt-12 scroll-mt-24"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#e0b885]">
                01 · Partner With Us
              </p>
              <h2
                id="heading-partner"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Partner With Us
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#c7baa8]">
                Collaborate with HyperLearningTech to support innovation, empower student developers, and create meaningful opportunities for the technology community.
              </p>
            </div>

            <a
              href={partnershipMailto}
              className="btn-primary w-full sm:w-auto shrink-0"
            >
              <span>Explore Partnership</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>

          <div className="mt-8 grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {PARTNERSHIP_CATEGORIES.map((item) => {
              const Icon = PARTNER_ICONS[item.id] ?? Handshake;
              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-white/[0.1] bg-[#140e0a]/90 p-6 transition-colors duration-200 hover:border-[#e0b885]/35"
                >
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#e0b885]/25 bg-[#1c130b] text-[#ffd89b]">
                    <Icon size={18} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-serif text-xl font-normal text-[#faf5ee]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#b8ada0]">
                    {item.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 02. Contribute to the Event */}
        <section
          id="contribute"
          aria-labelledby="heading-contribute"
          className="border-t border-white/[0.08] pt-10 sm:pt-12 scroll-mt-24"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#e0b885]">
                02 · Contribute to the Event
              </p>
              <h2
                id="heading-contribute"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Contribute to the Event
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#c7baa8]">
                Every contribution helps us create better opportunities for builders, developers, and innovators.
              </p>
            </div>

            <a
              href={contributeMailto}
              className="btn-secondary w-full sm:w-auto shrink-0 border-[#e0b885]/35 text-[#ffd89b]"
            >
              <span>Contribute to the Event</span>
              <ArrowRight size={15} aria-hidden="true" />
            </a>
          </div>

          <div className="mt-8 grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {CONTRIBUTION_AREAS.map((area) => {
              const Icon = CONTRIBUTION_ICONS[area.id] ?? HeartHandshake;
              return (
                <article
                  key={area.id}
                  className="rounded-2xl border border-white/[0.1] bg-[#140e0a]/90 p-6 transition-colors duration-200 hover:border-[#e0b885]/35"
                >
                  <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#e0b885]/25 bg-[#1c130b] text-[#e0b885]">
                    <Icon size={18} aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-serif text-xl font-normal text-[#faf5ee]">
                    {area.title}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#b8ada0]">
                    {area.description}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* 03. Join Our Community */}
        <section
          id="community"
          aria-labelledby="heading-community"
          className="border-t border-white/[0.08] pt-10 sm:pt-12 scroll-mt-24"
        >
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-2.5">
              <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#e0b885]">
                03 · Join Our Community
              </p>
              <h2
                id="heading-community"
                className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
              >
                Join Our Community
              </h2>
              <p className="text-sm sm:text-base leading-relaxed text-[#c7baa8]">
                Connect with developers, students, innovators, and builders. Learn, collaborate, share ideas, and grow together.
              </p>
            </div>

            {whatsappCommunity && (
              <a
                href={whatsappCommunity.href}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary w-full sm:w-auto shrink-0"
              >
                <span>Join Our Community</span>
                <ExternalLink size={15} aria-hidden="true" />
              </a>
            )}
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {OFFICIAL_COMMUNITY_CHANNELS.map((channel) => (
              <a
                key={channel.id}
                href={channel.href}
                target="_blank"
                rel="noopener noreferrer"
                className="group flex flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#140e0a]/90 p-6 transition-all duration-200 hover:border-[#e0b885]/45 hover:-translate-y-0.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <div className="grid h-10 w-10 place-items-center rounded-xl border border-[#e0b885]/25 bg-[#1c130b] text-[#ffd89b] group-hover:border-[#e0b885]/50">
                      {renderChannelIcon(channel.id)}
                    </div>
                    <ExternalLink
                      size={14}
                      className="text-[#8e7a68] transition-colors group-hover:text-[#ffd89b]"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-4 font-serif text-xl font-normal text-[#faf5ee] group-hover:text-white">
                    {channel.name}
                  </h3>
                  <p className="mt-0.5 font-mono text-[11px] text-[#e0b885]">
                    {channel.handle}
                  </p>
                  <p className="mt-2.5 text-xs sm:text-sm leading-relaxed text-[#b8ada0]">
                    {channel.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-white/[0.06] pt-3 flex items-center justify-between font-mono text-[11px] text-[#d6cec2] group-hover:text-[#ffd89b]">
                  <span>Open Official Channel</span>
                  <ArrowRight
                    size={13}
                    className="transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
              </a>
            ))}
          </div>
        </section>

        {/* 04. Important Information & Policies */}
        <section
          id="policies"
          aria-labelledby="heading-policies"
          className="border-t border-white/[0.08] pt-10 sm:pt-12 scroll-mt-24"
        >
          <div className="max-w-2xl space-y-2.5">
            <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#e0b885]">
              04 · Important Information &amp; Policies
            </p>
            <h2
              id="heading-policies"
              className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
            >
              Important Information &amp; Policies
            </h2>
            <p className="text-sm sm:text-base leading-relaxed text-[#c7baa8]">
              Find the essential guidelines and policies associated with our events and community.
            </p>
          </div>

          <div className="mt-8 grid gap-4 sm:gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {POLICY_RESOURCES.map((policy) => {
              const Icon = POLICY_ICONS[policy.id] ?? FileText;
              const isNotice = policy.status === "notice";

              return (
                <article
                  key={policy.id}
                  className="flex flex-col justify-between rounded-2xl border border-white/[0.1] bg-[#140e0a]/90 p-6"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#e0b885]/25 bg-[#1c130b] text-[#e0b885]">
                        <Icon size={18} aria-hidden="true" />
                      </div>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-wider ${
                          isNotice
                            ? "border-amber-400/30 bg-amber-400/10 text-amber-200"
                            : "border-white/[0.12] bg-white/[0.04] text-[#d6cec2]"
                        }`}
                      >
                        {policy.statusLabel}
                      </span>
                    </div>

                    <h3 className="mt-4 font-serif text-xl font-normal text-[#faf5ee]">
                      {policy.title}
                    </h3>
                    <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[#b8ada0]">
                      {policy.description}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-white/[0.06] pt-3">
                    <Link
                      href={policy.href}
                      className="group inline-flex items-center gap-1.5 font-mono text-xs text-[#ffd89b] hover:text-white transition-colors"
                    >
                      <span>{policy.actionLabel}</span>
                      <ArrowRight
                        size={13}
                        className="transition-transform duration-200 group-hover:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 05. Let's Build Together */}
        <section
          id="build-together"
          aria-labelledby="heading-build-together"
          className="border-t border-white/[0.08] pt-10 sm:pt-12 scroll-mt-24"
        >
          <div className="rounded-2xl border border-[#e0b885]/30 bg-gradient-to-br from-[#1d130c] via-[#140d09] to-[#0f0a07] p-6 sm:p-10">
            <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-2xl space-y-3">
                <p className="font-mono text-xs uppercase tracking-[0.24em] text-[#e0b885]">
                  05 · Let&apos;s Build Together
                </p>
                <h2
                  id="heading-build-together"
                  className="font-serif text-3xl sm:text-4xl font-normal text-[#faf5ee]"
                >
                  Have an Idea? Let&apos;s Collaborate.
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-[#cfc6ba]">
                  Whether you&apos;re an organization, developer, educator, mentor, or community builder, we&apos;d love to explore opportunities to work together.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-mono text-[#d6cec2]">
                  <a
                    href={`mailto:${OFFICIAL_CONTACT.primaryEmail}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#ffd89b] transition-colors"
                  >
                    <Mail size={13} className="text-[#e0b885] shrink-0" aria-hidden="true" />
                    <span>{OFFICIAL_CONTACT.primaryEmail}</span>
                  </a>
                  <a
                    href={`mailto:${OFFICIAL_CONTACT.secondaryEmail}`}
                    className="inline-flex items-center gap-1.5 hover:text-[#ffd89b] transition-colors"
                  >
                    <Mail size={13} className="text-[#e0b885] shrink-0" aria-hidden="true" />
                    <span>{OFFICIAL_CONTACT.secondaryEmail}</span>
                  </a>
                  <a
                    href={OFFICIAL_CONTACT.phoneHref}
                    className="inline-flex items-center gap-1.5 hover:text-[#ffd89b] transition-colors"
                  >
                    <Phone size={13} className="text-[#e0b885] shrink-0" aria-hidden="true" />
                    <span>{OFFICIAL_CONTACT.phoneDisplay}</span>
                  </a>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                <a
                  href={collaborateMailto}
                  className="btn-primary w-full sm:w-auto justify-center"
                >
                  <span>Get in Touch</span>
                  <ArrowRight size={15} aria-hidden="true" />
                </a>
                <Link
                  href="/special-teams"
                  className="btn-secondary w-full sm:w-auto justify-center"
                >
                  <span>Meet Our Teams</span>
                </Link>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
