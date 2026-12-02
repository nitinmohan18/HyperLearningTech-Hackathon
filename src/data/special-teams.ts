export type SocialLinks = {
  instagram?: string;
  linkedin?: string;
  github?: string;
  x?: string;
  website?: string;
  email?: string;
};

export type TeamMember = {
  id: string;
  name: string;
  designation: string;
  role: string;
  responsibilities: string[];
  /** Optional WebP image under /public/team/ when available on disk; omitted entries render initials avatar. */
  image?: string;
  imagePosition?: string;
  /** Optional text-only Instagram username shown when no verified profile URL is published yet. */
  instagramHandle?: string;
  socialLinks?: SocialLinks;
  displayOrder: number;
};

export type Judge = {
  id: string;
  name: string;
  designation: string;
  bio?: string;
  responsibilities?: string[];
  /** Optional WebP image under /public/team/Judges/ when revealed. */
  image?: string;
  imagePosition?: string;
  status: "upcoming" | "revealed";
  socialLinks?: SocialLinks;
  displayOrder: number;
};

/**
 * Validates URLs safely for public profile links.
 * Allows strictly https/http external URLs (and mailto: for validated emails).
 */
export function getSafeSocialHref(
  platform: keyof SocialLinks,
  rawValue?: string
): string | null {
  if (!rawValue || typeof rawValue !== "string") return null;
  const trimmed = rawValue.trim();
  if (!trimmed) return null;

  if (platform === "email") {
    const clean = trimmed.replace(/^mailto:/i, "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || /[\r\n]/.test(clean)) {
      return null;
    }
    return `mailto:${clean}`;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function sortByDisplayOrder<T extends { displayOrder: number }>(
  items: readonly T[]
): T[] {
  return [...items].sort((a, b) => a.displayOrder - b.displayOrder);
}

/**
 * Expected future image assets (only assign `image` once verified in public/team/):
 * - /team/Judges/judge-01.webp
 * - /team/Judges/judge-02.webp
 * - /team/Judges/judge-03.webp
 */
export const JUDGES: readonly Judge[] = [
  {
    id: "judge-01",
    name: "Guest Judge 01",
    designation: "Engineering & Architecture",
    bio: "Reviews code quality, system design, and technical execution.",
    status: "upcoming",
    displayOrder: 1,
  },
  {
    id: "judge-02",
    name: "Guest Judge 02",
    designation: "Product & Design",
    bio: "Evaluates usability, user flow, and practical problem-solving.",
    status: "upcoming",
    displayOrder: 2,
  },
  {
    id: "judge-03",
    name: "Guest Judge 03",
    designation: "Innovation & Impact",
    bio: "Scores originality, real-world value, and live demo clarity.",
    status: "upcoming",
    displayOrder: 3,
  },
];

/**
 * Core Team members (excluding existing Founder & Creators on homepage).
 * Expected future WebP assets under /public/team/Core_Teams/:
 * - /team/Core_Teams/shalini-ade.webp
 * - /team/Core_Teams/rayush-bisen.webp
 * - /team/Core_Teams/pragati-khare.webp
 */
export const CORE_TEAM_MEMBERS: readonly TeamMember[] = [
  {
    id: "shalini-ade",
    name: "Shalini Ade",
    designation: "Core Team",
    role: "INNOVATION & PROBLEM STRATEGY LEAD",
    responsibilities: [
      "Shapes real-world problem statements and hackathon themes.",
      "Contributes to event innovation and prize strategy.",
    ],
    image: "/team/Core_Teams/shalini-ade.webp",
    imagePosition: "center 16%",
    socialLinks: {
      instagram: "https://www.instagram.com/shal_inio/",
      linkedin: "https://www.linkedin.com/in/shaliniade/",
      github: "https://github.com/adeshalini8-max",
      website: "https://adeshalini8-max.github.io/shalini-portfolio/",
      email: "adeshalini8@gmail.com",
    },
    displayOrder: 1,
  },
  {
    id: "rayush-bisen",
    name: "Rayush Bisen",
    designation: "Core Team",
    role: "OUTREACH & COMMUNITY PROMOTION",
    responsibilities: [
      "Drives event promotion and community outreach.",
      "Builds connections and expands the event's reach.",
    ],
    image: "/team/Core_Teams/rayush-bisen.webp",
    imagePosition: "center 14%",
    socialLinks: {
      linkedin: "https://www.linkedin.com/in/rayush-bisen-9442a6321/",
      instagram: "https://www.instagram.com/rayush_bisen_005/",
    },
    displayOrder: 2,
  },
  {
    id: "pragati-khare",
    name: "Pragati Khare",
    designation: "Core Team",
    role: "COMMUNITY COORDINATOR",
    responsibilities: [
      "Helps connect with new audiences and student communities.",
      "Promotes hackathons and opportunities among students.",
    ],
    image: "/team/Core_Teams/pragati-khare.webp",
    imagePosition: "center 20%",
    socialLinks: {
      linkedin: "https://www.linkedin.com/in/pragati-khare-320b51271/",
    },
    instagramHandle: "_pragati_khare",
    displayOrder: 3,
  },
];

/**
 * Special Acknowledgements contributors.
 * Expected future WebP assets under /public/team/Special_Teams/:
 * - /team/Special_Teams/darshan-sharma.webp
 * - /team/Special_Teams/rohit-yadav.webp
 * - /team/Special_Teams/mohit-baghel.webp
 */
export const SPECIAL_CONTRIBUTORS: readonly TeamMember[] = [
  {
    id: "darshan-sharma",
    name: "Darshan Sharma",
    designation: "SPECIAL CONTRIBUTOR",
    role: "ATHLETE · TRAINER & TEACHER",
    responsibilities: [
      "4+ years of coaching and fitness experience.",
      "6 months of teaching experience.",
    ],
    image: "/team/Special_Teams/darshan-sharma.webp",
    imagePosition: "center 16%",
    displayOrder: 1,
  },
  {
    id: "rohit-yadav",
    name: "Rohit Yadav",
    designation: "SPECIAL CONTRIBUTOR",
    role: "MANAGING DIRECTOR · SALES PROFESSIONAL",
    responsibilities: [
      "3+ years of professional experience.",
      "Experience in sales and business development.",
    ],
    socialLinks: {
      instagram: "https://www.instagram.com/rohit__yadav__1213/",
    },
    displayOrder: 2,
  },
  {
    id: "mohit-baghel",
    name: "Mohit Baghel",
    designation: "SPECIAL CONTRIBUTOR",
    role: "SENIOR VULNERABILITY SPECIALIST · SOLAR NOC ANALYST",
    responsibilities: [
      "2+ years of professional experience.",
      "Experience in vulnerability assessment and Solar Network Operations Center (NOC) operations.",
    ],
    socialLinks: {
      instagram: "https://www.instagram.com/mohit_b__/",
    },
    displayOrder: 3,
  },
];
