export const OFFICIAL_GITHUB_REPO_URL = "https://github.com/imuniqueshiv/HyperLearningTech" as const;

export const OFFICIAL_CONTACT = {
  primaryEmail: "admin@hyperlearningtech.in",
  secondaryEmail: "hyperlearningtech@gmail.com",
  phoneDisplay: "+91 9685617251",
  phoneHref: "tel:+919685617251",
} as const;

export interface CommunityChannel {
  id: "whatsapp" | "instagram" | "linkedin" | "github" | "x";
  name: string;
  handle: string;
  description: string;
  href: string;
}

export const OFFICIAL_COMMUNITY_CHANNELS: readonly CommunityChannel[] = [
  {
    id: "whatsapp",
    name: "WhatsApp Community",
    handle: "Official Builder Group",
    description: "Real-time announcements, team networking, and event briefings.",
    href: "https://chat.whatsapp.com/GdDFUTaQfAV2Yns76O5bOC",
  },
  {
    id: "instagram",
    name: "Instagram",
    handle: "@hyperlearningtech",
    description: "Updates, spotlights, and visual highlights from HyperLearningTech.",
    href: "https://www.instagram.com/hyperlearningtech/?hl=en",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    handle: "HyperLearningTech",
    description: "Official network updates, partner announcements, and milestones.",
    href: "https://www.linkedin.com/company/hyperlearningtech/?viewAsMember=true",
  },
  {
    id: "github",
    name: "GitHub",
    handle: "imuniqueshiv/HyperLearningTech",
    description: "Official repository, open initiatives, and developer contributions.",
    href: OFFICIAL_GITHUB_REPO_URL,
  },
  {
    id: "x",
    name: "X",
    handle: "@HLTechOfficial",
    description: "Live updates, community threads, and official announcements.",
    href: "https://x.com/HLTechOfficial",
  },
] as const;

export interface CollaborationItem {
  id: string;
  title: string;
  description: string;
}

export const PARTNERSHIP_CATEGORIES: readonly CollaborationItem[] = [
  {
    id: "community-partners",
    title: "Community Partners",
    description: "Developer clubs, student chapters, and builder collectives amplifying grassroots outreach.",
  },
  {
    id: "technology-partners",
    title: "Technology Partners",
    description: "Developer platforms, cloud credits, tooling, and infrastructure enabling better builds.",
  },
  {
    id: "media-partners",
    title: "Media & Promotional Partners",
    description: "Tech publications, campus networks, and creator channels covering builder stories.",
  },
  {
    id: "academic-partners",
    title: "Academic & Institutional Partners",
    description: "Universities, colleges, and innovation cells encouraging hands-on engineering.",
  },
  {
    id: "industry-partners",
    title: "Industry Partners",
    description: "Engineering organisations and startups connecting practical challenges with emerging talent.",
  },
] as const;

export const CONTRIBUTION_AREAS: readonly CollaborationItem[] = [
  {
    id: "event-support",
    title: "Event Support",
    description: "Operational assistance and ecosystem support to keep the competition smooth and accessible.",
  },
  {
    id: "mentorship",
    title: "Mentorship & Technical Guidance",
    description: "Guide student squads on architecture, scoping, debugging, and practical engineering trade-offs.",
  },
  {
    id: "judging",
    title: "Judging & Evaluation",
    description: "Evaluate original GitHub repositories and live demos fairly against the official 100-point rubric.",
  },
  {
    id: "learning-resources",
    title: "Learning Resources",
    description: "Share workshops, reference guides, and starter documentation that deepen technical literacy.",
  },
  {
    id: "prizes-support",
    title: "Prizes & Rewards Support",
    description: "Sponsor non-dilutive awards, developer perks, or verified winner recognition.",
  },
  {
    id: "volunteer-coordination",
    title: "Volunteer & Event Coordination",
    description: "Help coordinate participant onboarding, briefings, repository checks, and live finals.",
  },
] as const;

export interface PolicyResource {
  id: string;
  title: string;
  description: string;
  status: "published" | "notice";
  statusLabel: string;
  href: string;
  actionLabel: string;
  isMailto?: boolean;
}

export const POLICY_RESOURCES: readonly PolicyResource[] = [
  {
    id: "hackathon-rules",
    title: "Hackathon Rules & Guidelines",
    description: "Complete 8-pillar official rulebook covering eligibility, GitHub access, AI usage, originality, and judging.",
    status: "published",
    statusLabel: "Published",
    href: "/rules",
    actionLabel: "View Rules",
  },
  {
    id: "terms-and-conditions",
    title: "Terms & Conditions",
    description:
      "A standalone general Terms & Conditions document has not been published yet. Competition eligibility and award terms are currently covered in Official Rules and Campus Ambassador Terms.",
    status: "notice",
    statusLabel: "Not Published Separately",
    href: "/campus-ambassador/terms",
    actionLabel: "View Ambassador Terms",
  },
  {
    id: "privacy-policy",
    title: "Privacy Policy",
    description:
      "A standalone Privacy Policy document has not been published yet. Current participant payment confidentiality, repository access limits, and data protection notices are documented in Official Rules and Ambassador Terms.",
    status: "notice",
    statusLabel: "Not Published Separately",
    href: "/rules",
    actionLabel: "Read Privacy Commitments",
  },
  {
    id: "code-of-conduct",
    title: "Code of Conduct",
    description: "Universal respectful conduct standards, anti-harassment rules, and fair evidence-based misconduct review.",
    status: "published",
    statusLabel: "Included in Official Rules",
    href: "/rules#code-of-conduct",
    actionLabel: "Read Code of Conduct",
  },
  {
    id: "participation-guidelines",
    title: "Participation Guidelines",
    description: "Answers on squad format, 24-hour sprint timelines, GitHub repository verification, and live final rounds.",
    status: "published",
    statusLabel: "Published",
    href: "/faq",
    actionLabel: "Explore FAQ",
  },
  {
    id: "contact-support",
    title: "Contact & Support",
    description: "Direct organiser support for participants, partners, mentors, and verification or data inquiries.",
    status: "published",
    statusLabel: "Active Support",
    href: "/#contact",
    actionLabel: "Contact Organisers",
  },
] as const;
