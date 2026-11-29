"use client";

import { useState } from "react";
import { Github, Globe, Instagram, Linkedin, Mail, Award } from "lucide-react";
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
    <article className="group relative flex h-full flex-col justify-between rounded-2xl border border-[#e0b885]/35 bg-gradient-to-br from-[#21150e]/95 via-[#18100b]/95 to-[#120b08]/95 p-4 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.75)] transition-[border-color,box-shadow,transform] duration-300 ease-out hover:border-[#ffd89b]/60 hover:shadow-[0_18px_40px_-12px_rgba(0,0,0,0.85)] motion-reduce:transition-none">
      <div>
        {/* Portrait Frame (matches TeamRevealGrid Founder card styling & aspect ratio) */}
        <div className="relative aspect-[4/3] sm:h-48 sm:aspect-auto w-full overflow-hidden rounded-[0.85rem] bg-[#1a120d]">
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-85 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:transition-none"
            style={{
              background:
                "radial-gradient(circle at 68% 20%, rgba(224, 184, 133, 0.28), transparent 44%), radial-gradient(circle at 22% 82%, rgba(224, 184, 133, 0.14), transparent 50%)",
            }}
          />

          {showImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={imageAlt ?? `${name} — ${uppercaseRole}`}
              loading="lazy"
              decoding="async"
              draggable={false}
              onError={() => setImageError(true)}
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
              style={{ objectPosition: imagePosition ?? "center top" }}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-end overflow-hidden">
              <div
                aria-hidden="true"
                className="absolute top-[13%] aspect-square h-[36%] rounded-full border border-[#e0b885]/25 bg-[#e0b885]/18 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
              />
              <div
                aria-hidden="true"
                className="absolute -bottom-[12%] h-[66%] w-[82%] rounded-t-[48%] border-t border-[#e0b885]/20 bg-[#e0b885]/12 transition-transform duration-300 group-hover:scale-105 motion-reduce:transition-none"
              />
              {isUpcomingPlaceholder ? (
                <span className="relative z-10 mb-[16%] flex items-center gap-1.5 font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#ffd89b]">
                  <Award size={14} aria-hidden="true" />
                  <span>{placeholderLabel || "TBA"}</span>
                </span>
              ) : (
                <span className="relative z-10 mb-[18%] font-serif text-2xl font-medium tracking-[-0.02em] text-[#faf5ee]">
                  {placeholderLabel || getInitials(name)}
                </span>
              )}
            </div>
          )}

          {/* Subtle status overlay badge */}
          {statusBadge && (
            <div className="absolute right-2.5 top-2.5 z-10">
              <span className="inline-flex items-center rounded-md border border-[#e0b885]/45 bg-[#120b07]/90 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-[#ffd89b] backdrop-blur-sm">
                {statusBadge}
              </span>
            </div>
          )}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-[#0d0a08]/90 via-[#0d0a08]/25 to-transparent"
          />
        </div>

        {/* Identity Block */}
        <div className="px-1 pt-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#cbbca8]">
              {indicator}
            </span>
            <span
              aria-hidden="true"
              className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#e0b885] transition-transform duration-300 group-hover:scale-125"
            />
          </div>

          <h3 className="mt-1 font-serif text-[20px] font-normal leading-tight text-[#ffd89b]">
            {name}
          </h3>

          <p className="mt-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.06em] leading-[1.45] text-[#e0b885]/90">
            {uppercaseRole}
          </p>

          {bullets.length > 0 && (
            <ul className="mt-3 space-y-1.5 font-sans text-[13px] leading-[1.55] text-[#d6cec2]">
              {bullets.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#e0b885]"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Divider & Social Links Footer */}
      {hasFooterSocialArea && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/[0.08] px-1 pt-3">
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
              "Evaluates innovation, technical excellence, and real-world impact.",
              "Industry panel identity revealing soon.",
            ]
      }
      image={isRevealed ? judge.image : undefined}
      imagePosition={isRevealed ? judge.imagePosition : undefined}
      placeholderLabel={isRevealed ? undefined : `J${String(index + 1).padStart(2, "0")}`}
      statusBadge={isRevealed ? "Verified Judge" : "Revealing Soon"}
      socialLinks={isRevealed ? judge.socialLinks : undefined}
      isUpcomingPlaceholder={!isRevealed}
    />
  );
}
