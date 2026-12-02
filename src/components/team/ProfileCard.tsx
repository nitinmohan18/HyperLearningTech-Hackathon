"use client";

import { useState } from "react";
import { Github, Globe, Instagram, Linkedin, Mail } from "lucide-react";
import {
  type Judge,
  type SocialLinks,
  type TeamMember,
  getSafeSocialHref,
} from "@/data/special-teams";

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

function XSocialIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-[13.5px] w-[13.5px] fill-current"
      aria-hidden="true"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

const SOCIAL_CONFIG: {
  key: keyof SocialLinks;
  label: string;
  hoverClass: string;
}[] = [
  {
    key: "github",
    label: "GitHub",
    hoverClass: "hover:border-white/35 hover:bg-white/[0.09] hover:text-white",
  },
  {
    key: "linkedin",
    label: "LinkedIn",
    hoverClass: "hover:border-[#0A66C2]/65 hover:bg-[#0A66C2]/15 hover:text-[#66b2ff]",
  },
  {
    key: "instagram",
    label: "Instagram",
    hoverClass: "hover:border-[#d6249f]/60 hover:bg-[#d6249f]/15 hover:text-[#fd79a8]",
  },
  {
    key: "x",
    label: "X",
    hoverClass: "hover:border-white/35 hover:bg-white/[0.09] hover:text-white",
  },
  {
    key: "website",
    label: "Website / Portfolio",
    hoverClass: "hover:border-[#38BDF8]/60 hover:bg-[#38BDF8]/15 hover:text-[#7dd3fc]",
  },
  {
    key: "email",
    label: "Email",
    hoverClass: "hover:border-[#EA4335]/60 hover:bg-[#EA4335]/15 hover:text-[#fca5a5]",
  },
];

function renderSocialIcon(key: keyof SocialLinks) {
  switch (key) {
    case "github":
      return <Github size={14} aria-hidden="true" />;
    case "linkedin":
      return <Linkedin size={14} aria-hidden="true" />;
    case "instagram":
      return <Instagram size={14} aria-hidden="true" />;
    case "x":
      return <XSocialIcon />;
    case "website":
      return <Globe size={14} aria-hidden="true" />;
    case "email":
      return <Mail size={14} aria-hidden="true" />;
  }
}

export interface ProfileCardProps {
  name: string;
  indicator: string;
  uppercaseRole: string;
  bullets: readonly string[];
  image?: string;
  imagePosition?: string;
  imageAlt?: string;
  placeholderLabel?: string;
  statusBadge?: string;
  socialLinks?: SocialLinks;
  instagramHandle?: string;
  isUpcomingPlaceholder?: boolean;
}

/**
 * Shared profile card matching the Shiv Raj Singh Founder card aesthetic:
 * warm dark-brown card gradient, gold accent border, portrait frame with silhouette + initials
 * fallback, serif heading, uppercase mono role, gold-bullet responsibilities, divider, and icons.
 */
export function ProfileCard({
  name,
  indicator,
  uppercaseRole,
  bullets,
  image,
  imagePosition,
  imageAlt,
  placeholderLabel,
  statusBadge,
  socialLinks,
  instagramHandle,
  isUpcomingPlaceholder = false,
}: ProfileCardProps) {
  const [imageError, setImageError] = useState(false);
  const showImage = Boolean(image) && !imageError;

  const validSocialEntries = SOCIAL_CONFIG.map((cfg) => {
    const href = getSafeSocialHref(cfg.key, socialLinks?.[cfg.key]);
    return href ? { ...cfg, href } : null;
  }).filter((item): item is NonNullable<typeof item> => item !== null);

  const hasFooterSocialArea = validSocialEntries.length > 0 || Boolean(instagramHandle);

  return (
    <article className="group relative flex h-full flex-col justify-between overflow-hidden rounded-xl sm:rounded-2xl border border-white/[0.09] bg-gradient-to-b from-[#1b120c]/95 via-[#140d09]/95 to-[#0f0a07]/98 p-3 sm:p-3.5 sm:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.75)] transition-[border-color,transform] duration-200 ease-out sm:hover:-translate-y-0.5 hover:border-[#e0b885]/45 [contain:layout_style] motion-reduce:transition-none">
      {/* Subtle Top Specular Hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-0 inset-x-8 h-[1px] bg-gradient-to-r from-transparent via-[#ffd89b]/35 to-transparent opacity-50 transition-opacity duration-300 group-hover:opacity-100"
      />

      <div>
        {/* Mobile: Horizontal Compact Header | Desktop: Vertical Portrait + Identity */}
        <div className="flex flex-row items-center gap-3.5 sm:block">
          {/* Portrait Frame (4:3 on desktop & 80x80 on mobile so faces are never cropped) */}
          <div className="relative h-20 w-20 shrink-0 sm:h-auto sm:aspect-[4/3] sm:w-full overflow-hidden rounded-xl bg-[#120c08] ring-1 ring-inset ring-white/[0.08]">
            <div
              aria-hidden="true"
              className="absolute inset-0 opacity-85"
              style={{
                background:
                  "radial-gradient(circle at 65% 22%, rgba(224, 184, 133, 0.2), transparent 55%), radial-gradient(circle at 25% 85%, rgba(224, 184, 133, 0.1), transparent 60%)",
              }}
            />

            {showImage ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image}
                  alt={imageAlt ?? `${name} — ${uppercaseRole}`}
                  loading="lazy"
                  decoding="async"
                  draggable={false}
                  onError={() => setImageError(true)}
                  className="absolute inset-0 h-full w-full object-cover contrast-[1.03] saturate-[0.94] sm:transition-transform sm:duration-500 sm:ease-out sm:group-hover:scale-[1.03] motion-reduce:transition-none"
                  style={{ objectPosition: imagePosition ?? "center top" }}
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0d0a08]/20 via-transparent to-transparent"
                />
              </>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center overflow-hidden">
                {/* Subtle fine architectural crosshair & halo */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-25"
                  style={{
                    backgroundImage:
                      "radial-gradient(circle at 50% 50%, rgba(224,184,133,0.18) 0%, transparent 62%)",
                  }}
                />
                {isUpcomingPlaceholder ? (
                  <div className="relative z-10 flex flex-col items-center gap-1 text-center">
                    <span className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-[#ffd89b]">
                      {placeholderLabel || "01"}
                    </span>
                    <span className="hidden sm:block font-mono text-[9px] uppercase tracking-[0.22em] text-[#b8ada0]/80">
                      Hackathon Judge
                    </span>
                  </div>
                ) : (
                  <div className="relative z-10 flex h-12 w-12 sm:h-14 sm:w-14 items-center justify-center rounded-full border border-[#e0b885]/30 bg-gradient-to-b from-[#23170f] to-[#120c08] shadow-[inset_0_1px_0_rgba(255,216,155,0.18)]">
                    <span className="font-serif text-base sm:text-xl font-medium tracking-tight text-[#ffd89b]">
                      {placeholderLabel || getInitials(name)}
                    </span>
                  </div>
                )}
              </div>
            )}

            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-[#0f0a07]/70 via-[#0f0a07]/20 to-transparent"
            />
          </div>

          {/* Identity Block */}
          <div className="min-w-0 flex-1 sm:px-0.5 sm:pt-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.16em] text-[#b8ada0] truncate">
                {indicator}
              </span>
              {statusBadge ? (
                <span className="shrink-0 font-mono text-[9px] uppercase tracking-[0.14em] text-[#e0b885]/80">
                  {statusBadge}
                </span>
              ) : (
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e0b885]/70 transition-all duration-300 group-hover:scale-125 group-hover:bg-[#ffd89b]"
                />
              )}
            </div>

            <h3 className="mt-0.5 sm:mt-1 font-serif text-[18px] sm:text-[20px] font-normal leading-tight text-white transition-colors duration-200 group-hover:text-[#ffd89b] truncate">
              {name}
            </h3>

            <p className="mt-0.5 sm:mt-1 font-mono text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-[0.05em] leading-[1.35] text-[#e0b885]/85 line-clamp-2">
              {uppercaseRole}
            </p>
          </div>
        </div>

        {/* Bullets (Full width below header on both mobile & desktop) */}
        {bullets.length > 0 && (
          <ul className="mt-3 space-y-1 sm:space-y-1.5 font-sans text-[12px] sm:text-[12.5px] leading-[1.45] sm:leading-[1.5] text-[#cfc6ba] sm:px-0.5">
            {bullets.map((point) => (
              <li key={point} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-[#e0b885]/80"
                />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Divider & Social Links Footer */}
      {hasFooterSocialArea && (
        <div className="mt-3 sm:mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-white/[0.06] pt-2.5 sm:px-0.5">
          {validSocialEntries.map(({ key, label, href, hoverClass }) => {
            const isEmail = key === "email";
            return (
              <a
                key={key}
                href={href}
                target={isEmail ? undefined : "_blank"}
                rel={isEmail ? undefined : "noopener noreferrer"}
                aria-label={`${name} — ${label}`}
                title={`${name} (${label})`}
                className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[7px] border border-white/[0.1] bg-[#160f0b]/95 text-[#e6ddd0] transition-all duration-200 hover:-translate-y-0.5 motion-reduce:transition-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[#e0b885] ${hoverClass}`}
              >
                {renderSocialIcon(key)}
              </a>
            );
          })}

          {instagramHandle && (
            <span
              aria-label={`${name} Instagram handle ${instagramHandle}`}
              className="inline-flex h-7 items-center gap-1.5 rounded-[7px] border border-white/[0.08] bg-[#140d09]/90 px-2.5 font-mono text-[11px] text-[#d6cec2]"
            >
              <Instagram size={12} aria-hidden="true" className="text-[#e0b885]" />
              <span>{`@${instagramHandle.replace(/^@/, "")}`}</span>
            </span>
          )}
        </div>
      )}
    </article>
  );
}

export function TeamMemberProfileCard({ member }: { member: TeamMember }) {
  return (
    <ProfileCard
      name={member.name}
      indicator={member.designation}
      uppercaseRole={member.role}
      bullets={member.responsibilities}
      image={member.image}
      imagePosition={member.imagePosition}
      socialLinks={member.socialLinks}
      instagramHandle={member.instagramHandle}
    />
  );
}

export function JudgeProfileCard({
  judge,
  index,
}: {
  judge: Judge;
  index: number;
}) {
  const isRevealed = judge.status === "revealed";
  const label = `Judge ${String(index + 1).padStart(2, "0")}`;

  return (
    <ProfileCard
      name={judge.name}
      indicator={label}
      uppercaseRole={judge.designation.toUpperCase()}
      bullets={
        isRevealed
          ? [
              ...(judge.bio ? [judge.bio] : []),
              ...(judge.responsibilities ?? []),
            ]
          : [
              judge.bio ||
                "Evaluates technical execution, usability, and real-world impact.",
            ]
      }
      image={isRevealed ? judge.image : undefined}
      imagePosition={isRevealed ? judge.imagePosition : undefined}
      placeholderLabel={isRevealed ? undefined : String(index + 1).padStart(2, "0")}
      statusBadge={isRevealed ? "Verified" : "To Be Announced"}
      socialLinks={isRevealed ? judge.socialLinks : undefined}
      isUpcomingPlaceholder={!isRevealed}
    />
  );
}
