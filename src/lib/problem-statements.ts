import rawCatalogue from "@/data/problem-statements.json";

export type ProblemDifficulty = "Easy" | "Moderate" | "Hard";

export interface ParticipantGuideItem {
  title: string;
  text: string;
}

export interface ProblemTrack {
  id: string;
  title: string;
  description: string;
  group: "Sustainability" | "Open Electives" | string;
  awardInr: number | null;
  pdfPage: number;
}

export interface ProblemSource {
  id: number;
  title: string;
  displayDomain: string;
  url: string;
  pdfPage: number;
}

export interface ProblemStatement {
  id: string;
  serial: number;
  trackId: string;
  title: string;
  problem: string;
  possibleChallenge: string;
  demoEvidence: string;
  researchAnchor: string;
  sourceIds: number[];
  pdfPage: number;
  difficulty: ProblemDifficulty;
  keywords: string[];
}

export interface ProblemCatalogue {
  catalogueTitle: string;
  event: string;
  version: string;
  eventDates: string;
  eventHours: string;
  mode: string;
  softwareOnly: boolean;
  optionalReferences: boolean;
  problemCount: number;
  trackCount: number;
  researchSourceCount: number;
  sustainabilityAwardTotalInr: number;
  pdfUrl: string;
  difficultyNote: string;
  keywordNote: string;
  participantGuide: ParticipantGuideItem[];
  tracks: ProblemTrack[];
  problems: ProblemStatement[];
  sources: ProblemSource[];
  sourceNote: string;
  referenceCatalogueNote: string;
}

export type TrackFilterValue = "ALL" | "SUSTAINABILITY" | "OPEN_ELECTIVES" | string;
export type DifficultyFilterValue = "ALL" | ProblemDifficulty;
export type ProblemSortValue = "id-asc" | "id-desc" | "easy-hard" | "hard-easy" | "title-asc";

export const PDF_DOWNLOAD_FILENAME =
  "HyperLearningTech_Winter_Hackathon_2026_Problem_Statements.pdf";

export const DIFFICULTY_RANK: Record<ProblemDifficulty, number> = {
  Easy: 1,
  Moderate: 2,
  Hard: 3,
};

export const problemCatalogue = rawCatalogue as ProblemCatalogue;

/**
 * Validates external URLs and allows only safe HTTP(S) protocols.
 */
export function getSafeExternalUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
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

/**
 * Matches a problem strictly against its PS ID, title, and keywords (never body prose).
 * Supports partial IDs (e.g. "CA-01", "09"), full IDs ("HLT-CA-01"), and multiple tokens.
 */
export function matchesProblemSearch(problem: ProblemStatement, rawQuery: string): boolean {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return true;

  const tokens = normalized.split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;

  const searchable = [problem.id, problem.title, ...problem.keywords]
    .join(" ")
    .toLowerCase();

  return tokens.every((token) => searchable.includes(token));
}

export function filterAndSortProblems(
  problems: readonly ProblemStatement[],
  tracks: readonly ProblemTrack[],
  options: {
    searchQuery: string;
    trackFilter: TrackFilterValue;
    difficultyFilter: DifficultyFilterValue;
    sortMode: ProblemSortValue;
  }
): ProblemStatement[] {
  const trackMap = new Map(tracks.map((t) => [t.id, t]));

  const filtered = problems.filter((problem) => {
    const track = trackMap.get(problem.trackId);

    if (options.trackFilter === "SUSTAINABILITY") {
      if (!track || track.group !== "Sustainability") return false;
    } else if (options.trackFilter === "OPEN_ELECTIVES") {
      if (!track || track.group !== "Open Electives") return false;
    } else if (options.trackFilter !== "ALL") {
      if (problem.trackId !== options.trackFilter) return false;
    }

    if (options.difficultyFilter !== "ALL" && problem.difficulty !== options.difficultyFilter) {
      return false;
    }

    return matchesProblemSearch(problem, options.searchQuery);
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (options.sortMode) {
      case "id-desc":
        return b.serial - a.serial;
      case "easy-hard": {
        const diff = (DIFFICULTY_RANK[a.difficulty] ?? 9) - (DIFFICULTY_RANK[b.difficulty] ?? 9);
        return diff !== 0 ? diff : a.serial - b.serial;
      }
      case "hard-easy": {
        const diff = (DIFFICULTY_RANK[b.difficulty] ?? 0) - (DIFFICULTY_RANK[a.difficulty] ?? 0);
        return diff !== 0 ? diff : a.serial - b.serial;
      }
      case "title-asc": {
        const titleCmp = a.title.localeCompare(b.title, "en", { sensitivity: "base" });
        return titleCmp !== 0 ? titleCmp : a.serial - b.serial;
      }
      case "id-asc":
      default:
        return a.serial - b.serial;
    }
  });

  return sorted;
}

export function formatTrackProblemRange(trackId: string, problems: readonly ProblemStatement[]): string {
  const matching = problems
    .filter((p) => p.trackId === trackId)
    .sort((a, b) => a.serial - b.serial);
  if (matching.length === 0) return "";
  const first = String(matching[0].serial).padStart(2, "0");
  const last = String(matching[matching.length - 1].serial).padStart(2, "0");
  return `${first}–${last}`;
}
