"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  X,
  ChevronDown,
  Copy,
  Check,
  ExternalLink,
  BookOpen,
  Award,
  RotateCcw,
  Link2,
  ShieldCheck,
  ArrowUpDown,
  SlidersHorizontal,
} from "lucide-react";
import LuxurySelectDropdown, { type DropdownGroup } from "@/components/ui/LuxurySelectDropdown";
import {
  type DifficultyFilterValue,
  type ProblemCatalogue,
  type ProblemDifficulty,
  type ProblemSortValue,
  type ProblemSource,
  type ProblemStatement,
  type ProblemTrack,
  type TrackFilterValue,
  filterAndSortProblems,
  formatTrackProblemRange,
  getSafeExternalUrl,
} from "@/lib/problem-statements";

interface ProblemCatalogueClientProps {
  catalogue: ProblemCatalogue;
}

const DIFFICULTY_STYLES: Record<ProblemDifficulty, string> = {
  Easy: "border-emerald-400/30 bg-emerald-950/50 text-emerald-200",
  Moderate: "border-[#e0b885]/35 bg-[#2a1c11]/80 text-[#ffd89b]",
  Hard: "border-rose-400/35 bg-rose-950/50 text-rose-200",
};

export default function ProblemCatalogueClient({ catalogue }: ProblemCatalogueClientProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState<TrackFilterValue>("ALL");
  const [difficultyFilter, setDifficultyFilter] = useState<DifficultyFilterValue>("ALL");
  const [sortMode, setSortMode] = useState<ProblemSortValue>("id-asc");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const trackMap = useMemo(() => {
    const map = new Map<string, ProblemTrack>();
    for (const track of catalogue.tracks) {
      map.set(track.id, track);
    }
    return map;
  }, [catalogue.tracks]);

  const sourceMap = useMemo(() => {
    const map = new Map<number, ProblemSource>();
    for (const src of catalogue.sources) {
      map.set(src.id, src);
    }
    return map;
  }, [catalogue.sources]);

  const filteredProblems = useMemo(
    () =>
      filterAndSortProblems(catalogue.problems, catalogue.tracks, {
        searchQuery,
        trackFilter,
        difficultyFilter,
        sortMode,
      }),
    [catalogue.problems, catalogue.tracks, searchQuery, trackFilter, difficultyFilter, sortMode]
  );

  const hasActiveFilters =
    searchQuery.trim().length > 0 ||
    trackFilter !== "ALL" ||
    difficultyFilter !== "ALL" ||
    sortMode !== "id-asc";

  const selectedSingleTrack =
    trackFilter !== "ALL" && trackFilter !== "SUSTAINABILITY" && trackFilter !== "OPEN_ELECTIVES"
      ? trackMap.get(trackFilter) ?? null
      : null;

  const sortDropdownGroups: DropdownGroup[] = useMemo(
    () => [
      {
        label: "Sort Order",
        options: [
          { value: "id-asc", label: "Problem ID Ascending" },
          { value: "id-desc", label: "Problem ID Descending" },
          { value: "easy-hard", label: "Easy to Hard" },
          { value: "hard-easy", label: "Hard to Easy" },
          { value: "title-asc", label: "Title A–Z" },
        ],
      },
    ],
    []
  );

  const trackDropdownGroups: DropdownGroup[] = useMemo(() => {
    const sustTracks = catalogue.tracks.filter((t) => t.group === "Sustainability");
    const openTracks = catalogue.tracks.filter((t) => t.group === "Open Electives");
    return [
      {
        label: "Track Groups",
        options: [
          { value: "ALL", label: "All 11 Tracks", meta: "01–55" },
          { value: "SUSTAINABILITY", label: "Sustainability Impact Awards", meta: "01–15" },
          { value: "OPEN_ELECTIVES", label: "Open Electives", meta: "16–55" },
        ],
      },
      {
        label: "Sustainability Impact Awards (₹699 Each)",
        options: sustTracks.map((t) => ({
          value: t.id,
          label: t.title,
          meta: `${formatTrackProblemRange(t.id, catalogue.problems)} · ₹${t.awardInr}`,
        })),
      },
      {
        label: "Open Electives",
        options: openTracks.map((t) => ({
          value: t.id,
          label: t.title,
          meta: formatTrackProblemRange(t.id, catalogue.problems),
        })),
      },
    ];
  }, [catalogue.tracks, catalogue.problems]);

  // Support shareable PS anchors (e.g., /problem-statements#HLT-CA-01)
  useEffect(() => {
    const focusHashProblem = () => {
      const hash = window.location.hash.replace(/^#/, "").trim().toUpperCase();
      if (!hash) return;
      const target = catalogue.problems.find((p) => p.id === hash);
      if (!target) return;

      setSearchQuery("");
      setTrackFilter("ALL");
      setDifficultyFilter("ALL");
      setExpandedIds((prev) => ({ ...prev, [target.id]: true }));

      requestAnimationFrame(() => {
        const el = document.getElementById(target.id);
        if (el) {
          const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          el.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
        }
      });
    };

    focusHashProblem();
    window.addEventListener("hashchange", focusHashProblem);
    return () => window.removeEventListener("hashchange", focusHashProblem);
  }, [catalogue.problems]);

  const handleToggleDetails = (id: string) => {
    setExpandedIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const handleCopyProblemId = async (id: string) => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(id);
        setCopiedId(id);
        window.setTimeout(() => {
          setCopiedId((current) => (current === id ? null : current));
        }, 1800);
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts; ignore silently
    }
  };

  const handleCopyShareLink = async (id: string) => {
    if (typeof window === "undefined") return;
    window.history.replaceState(null, "", `#${id}`);
    setExpandedIds((prev) => ({ ...prev, [id]: true }));
    try {
      if (navigator.clipboard?.writeText) {
        const shareUrl = `${window.location.origin}${window.location.pathname}#${id}`;
        await navigator.clipboard.writeText(shareUrl);
        setCopiedId(`link:${id}`);
        window.setTimeout(() => {
          setCopiedId((current) => (current === `link:${id}` ? null : current));
        }, 1800);
      }
    } catch {
      // Ignore clipboard failure while preserving URL hash navigation
    }
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setTrackFilter("ALL");
    setDifficultyFilter("ALL");
    setSortMode("id-asc");
  };

  const getTrackSources = (problem: ProblemStatement): ProblemSource[] => {
    const resolved: ProblemSource[] = [];
    for (const sid of problem.sourceIds) {
      const src = sourceMap.get(sid);
      if (src) resolved.push(src);
    }
    return resolved;
  };

  return (
    <div className="space-y-8">
      {/* Collapsible Participant Guidelines */}
      <section
        aria-label="Participant Guidelines"
        className="rounded-2xl border border-[#e0b885]/25 bg-[#160f0a]/90 shadow-lg"
      >
        <button
          type="button"
          onClick={() => setGuideOpen((prev) => !prev)}
          aria-expanded={guideOpen}
          aria-controls="participant-guidelines-panel"
          className="flex w-full items-center justify-between gap-4 px-5 py-4 sm:px-6 text-left transition-colors hover:bg-white/[0.02] motion-reduce:transition-none"
        >
          <div className="flex items-start sm:items-center gap-3">
            <BookOpen size={18} className="mt-0.5 sm:mt-0 shrink-0 text-[#e0b885]" />
            <div>
              <h2 className="font-serif text-lg sm:text-xl font-medium text-[#faf5ee]">
                Participant Guidelines &amp; Software-Only Policy
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-[#cbbca8]">
                7 essential guidelines covering open choice, infrastructure reuse, originality, and responsible data use
              </p>
            </div>
          </div>
          <ChevronDown
            size={18}
            className={`shrink-0 text-[#e0b885] transition-transform duration-200 motion-reduce:transition-none ${
              guideOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {guideOpen && (
          <div
            id="participant-guidelines-panel"
            className="border-t border-white/[0.08] px-5 py-5 sm:px-6 sm:py-6 space-y-5"
          >
            <div className="grid gap-4 md:grid-cols-2">
              {catalogue.participantGuide.map((item, idx) => (
                <article
                  key={item.title}
                  className="rounded-xl border border-white/[0.08] bg-[#100a07] p-4"
                >
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e0b885]">
                    0{idx + 1} · Guideline
                  </p>
                  <h3 className="mt-1 font-serif text-lg font-medium text-[#faf5ee]">
                    {item.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#d6cec2]">
                    {item.text}
                  </p>
                </article>
              ))}
            </div>

            <div className="rounded-xl border border-white/[0.08] bg-[#120c08] p-4 text-xs sm:text-sm leading-relaxed text-[#cbbca8] space-y-1.5">
              <p>{catalogue.referenceCatalogueNote}</p>
              <p className="text-[#9e8e7c]">
                {catalogue.sourceNote}{" "}
                <Link href="/rules" className="text-[#ffd89b] underline hover:text-white">
                  Read the authoritative Official Rulebook
                </Link>
                .
              </p>
            </div>
          </div>
        )}
      </section>

      {/* Search, Filters & Sorting */}
      <section
        aria-label="Search and filter problem statements"
        className="relative z-20 overflow-visible rounded-2xl border border-white/[0.1] bg-[#140e0a]/95 p-4 sm:p-6 space-y-4"
      >
        {/* Top row: Search Input + Custom Sort Dropdown */}
        <div className="grid gap-3 lg:grid-cols-[1fr_250px]">
          <div>
            <label htmlFor="ps-search-input" className="sr-only">
              Search by Problem ID, title, or keyword
            </label>
            <div className="relative">
              <Search
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#b8ada0]"
              />
              <input
                id="ps-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search PS ID (e.g. HLT-CA-01, CA-01, 09), title, or keywords..."
                className="w-full rounded-xl border border-white/[0.14] bg-[#0d0907] py-2.5 pl-10 pr-10 text-sm text-[#faf5ee] placeholder:text-[#8e7f70] focus:border-[#e0b885] focus:outline-none focus:ring-1 focus:ring-[#e0b885]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search query"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#b8ada0] hover:bg-white/10 hover:text-white"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <LuxurySelectDropdown
            id="ps-sort-select"
            ariaLabel="Sort problem statements"
            value={sortMode}
            onChange={(val) => setSortMode(val as ProblemSortValue)}
            groups={sortDropdownGroups}
            leadingIcon={<ArrowUpDown size={14} aria-hidden="true" />}
            menuAlign="right"
          />
        </div>

        {/* Track Group Quick Filters + Custom Track Dropdown */}
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Track Category Filters">
            {[
              { value: "ALL", label: "All Tracks (55)" },
              { value: "SUSTAINABILITY", label: "Sustainability Impact Awards (15)" },
              { value: "OPEN_ELECTIVES", label: "Open Electives (40)" },
            ].map((item) => {
              const active = trackFilter === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => setTrackFilter(item.value)}
                  aria-pressed={active}
                  className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition-colors motion-reduce:transition-none ${
                    active
                      ? "border-[#e0b885] bg-[#2c1d12] text-[#ffd89b] font-semibold"
                      : "border-white/[0.12] bg-[#0f0a07] text-[#cfc6ba] hover:border-white/30 hover:text-white"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#b8ada0]">
              Track:
            </span>
            <div className="w-full sm:min-w-[270px] sm:w-auto">
              <LuxurySelectDropdown
                id="ps-track-select"
                ariaLabel="Filter by elective track"
                value={trackFilter}
                onChange={(val) => setTrackFilter(val)}
                groups={trackDropdownGroups}
                leadingIcon={<SlidersHorizontal size={14} aria-hidden="true" />}
                menuAlign="right"
              />
            </div>
          </div>
        </div>

        {/* Difficulty Pills + Counts + Reset */}
        <div className="flex flex-col gap-3 border-t border-white/[0.08] pt-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Indicative Difficulty Filter">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#b8ada0] mr-1">
              Difficulty:
            </span>
            {(["ALL", "Easy", "Moderate", "Hard"] as DifficultyFilterValue[]).map((diff) => {
              const active = difficultyFilter === diff;
              return (
                <button
                  key={diff}
                  type="button"
                  onClick={() => setDifficultyFilter(diff)}
                  aria-pressed={active}
                  className={`rounded-lg border px-2.5 py-1 font-mono text-xs transition-colors motion-reduce:transition-none ${
                    active
                      ? "border-[#e0b885] bg-[#2c1d12] text-[#ffd89b] font-semibold"
                      : "border-white/[0.12] bg-[#0f0a07] text-[#cfc6ba] hover:border-white/30 hover:text-white"
                  }`}
                >
                  {diff === "ALL" ? "All" : diff}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3">
            <p className="font-mono text-xs text-[#e0b885]" aria-live="polite">
              Showing <strong className="text-white">{filteredProblems.length}</strong> of{" "}
              {catalogue.problemCount} problem statements
            </p>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.15] bg-[#1e150e] px-2.5 py-1 font-mono text-xs text-[#f5efe5] hover:border-[#e0b885]/50 hover:text-white"
              >
                <RotateCcw size={12} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[#a89a8b]">
          <strong className="text-[#d6cec2] font-semibold">Note:</strong> {catalogue.difficultyNote} Search matches PS IDs, titles, and keywords only.
        </p>
      </section>

      {/* Active Single-Track Context Card */}
      {selectedSingleTrack && (
        <div className="rounded-xl border border-[#e0b885]/25 bg-[#18100a] px-5 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e0b885]">
              {selectedSingleTrack.group} · Problems {formatTrackProblemRange(selectedSingleTrack.id, catalogue.problems)}
            </p>
            <h2 className="font-serif text-xl font-normal text-white mt-0.5">
              {selectedSingleTrack.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#cfc6ba] mt-0.5">{selectedSingleTrack.description}</p>
          </div>
          {selectedSingleTrack.awardInr ? (
            <span className="inline-flex shrink-0 items-center gap-1.5 self-start sm:self-center rounded-lg border border-[#e0b885]/40 bg-[#2a1c11] px-3 py-1.5 font-mono text-xs font-semibold text-[#ffd89b]">
              <Award size={14} />
              <span>Category Award: ₹{selectedSingleTrack.awardInr}</span>
            </span>
          ) : (
            <span className="inline-flex shrink-0 self-start sm:self-center rounded-lg border border-white/[0.12] bg-[#120c08] px-3 py-1.5 font-mono text-xs text-[#b8ada0]">
              Open Elective · Overall Rubric Applies
            </span>
          )}
        </div>
      )}

      {/* Problem Statements List or Empty State */}
      {filteredProblems.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.1] bg-[#140e0a] px-6 py-12 text-center space-y-4">
          <p className="font-serif text-2xl text-[#faf5ee]">
            No problem statements match your current search or filters.
          </p>
          <p className="mx-auto max-w-md text-sm text-[#b8ada0]">
            Try clearing a keyword, switching back to All Tracks, or choosing your own original software challenge under Open Innovation.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-2 rounded-xl border border-[#e0b885]/45 bg-[#241810] px-4 py-2 text-sm font-medium text-[#ffd89b] hover:bg-[#2f2015]"
          >
            <RotateCcw size={14} />
            <span>Reset Filters</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredProblems.map((problem) => {
            const track = trackMap.get(problem.trackId);
            const sources = getTrackSources(problem);
            const isExpanded = Boolean(expandedIds[problem.id]);
            const isIdCopied = copiedId === problem.id;
            const isLinkCopied = copiedId === `link:${problem.id}`;
            const panelId = `ps-details-${problem.id}`;

            return (
              <article
                key={problem.id}
                id={problem.id}
                className="scroll-mt-24 rounded-2xl border border-white/[0.1] bg-[#140e0a]/95 p-5 sm:p-6 transition-colors hover:border-[#e0b885]/35 motion-reduce:transition-none"
              >
                {/* Top Metadata & Quick Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center rounded-md border border-[#e0b885]/40 bg-[#261910] px-2.5 py-1 font-mono text-[12px] sm:text-[13px] font-bold tracking-wide text-[#ffd89b]">
                      {problem.id}
                    </span>

                    <span className="inline-flex items-center rounded-md border border-white/[0.1] bg-[#1b140f] px-2.5 py-1 font-mono text-[11.5px] font-medium text-[#e2d8ca]">
                      {track?.title || problem.trackId}
                    </span>

                    {track?.awardInr && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#e0b885]/30 bg-[#24170d] px-2 py-1 font-mono text-[11px] font-medium text-[#e0b885]">
                        <Award size={11} />
                        <span>₹{track.awardInr} Impact Track</span>
                      </span>
                    )}

                    <span
                      className={`inline-flex items-center rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold ${DIFFICULTY_STYLES[problem.difficulty]}`}
                      title="Indicative difficulty only — does not affect judging"
                    >
                      {problem.difficulty}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleCopyProblemId(problem.id)}
                      aria-label={`Copy Problem Statement ID ${problem.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#1b140f] px-2.5 py-1.5 font-mono text-[11px] text-[#e2d8ca] hover:border-[#e0b885]/45 hover:text-white"
                    >
                      {isIdCopied ? <Check size={12} className="text-emerald-300" /> : <Copy size={12} />}
                      <span>{isIdCopied ? "Copied ID" : "Copy PS ID"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleCopyShareLink(problem.id)}
                      aria-label={`Copy shareable link to ${problem.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/[0.12] bg-[#1b140f] px-2 py-1.5 font-mono text-[11px] text-[#cbbca8] hover:border-[#e0b885]/45 hover:text-white"
                      title={`Share anchor #${problem.id}`}
                    >
                      {isLinkCopied ? <Check size={12} className="text-emerald-300" /> : <Link2 size={12} />}
                      <span className="hidden sm:inline">{isLinkCopied ? "Copied" : "Link"}</span>
                    </button>
                  </div>
                </div>

                {/* Title & Complete Problem Description */}
                <h3 className="mt-4 font-serif text-[18px] sm:text-[20px] font-normal text-[#faf5ee] leading-snug">
                  {problem.title}
                </h3>
                <p className="mt-2.5 text-[15px] sm:text-[16px] leading-[1.68] text-[#dfd5c7]">
                  {problem.problem}
                </p>

                {/* Action Bar */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => handleToggleDetails(problem.id)}
                    aria-expanded={isExpanded}
                    aria-controls={panelId}
                    className="inline-flex items-center gap-2 rounded-xl border border-[#e0b885]/35 bg-[#20150e] px-3.5 py-2 font-mono text-xs font-medium text-[#ffd89b] hover:border-[#ffd89b]/60 hover:bg-[#2a1c12]"
                  >
                    <span>{isExpanded ? "Hide Details" : "View Details"}</span>
                    <ChevronDown
                      size={14}
                      className={`transition-transform duration-200 motion-reduce:transition-none ${
                        isExpanded ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  <span className="font-mono text-[11px] text-[#9e8e7c]">
                    Optional Reference · PDF p.{String(problem.pdfPage).padStart(2, "0")}
                  </span>
                </div>

                {/* Expanded Details Drawer */}
                {isExpanded && (
                  <div
                    id={panelId}
                    className="mt-5 border-t border-white/[0.08] pt-5 space-y-5"
                  >
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="rounded-xl border border-white/[0.08] bg-[#100b08] p-4 sm:p-5">
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e0b885]">
                          Possible Challenge (Illustrative)
                        </p>
                        <p className="mt-2 text-[14px] sm:text-[15px] leading-[1.65] text-[#e6ddd0]">
                          {problem.possibleChallenge}
                        </p>
                      </div>

                      <div className="rounded-xl border border-white/[0.08] bg-[#100b08] p-4 sm:p-5">
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e0b885]">
                          Demo Evidence (Illustrative)
                        </p>
                        <p className="mt-2 text-[14px] sm:text-[15px] leading-[1.65] text-[#e6ddd0]">
                          {problem.demoEvidence}
                        </p>
                      </div>
                    </div>

                    {/* Safety & Local Validation Notes + Research Sources */}
                    <div className="rounded-xl border border-[#e0b885]/20 bg-[#17100a] p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex items-start gap-2">
                          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-[#e0b885]" />
                          <div className="text-xs sm:text-[13px] leading-relaxed text-[#d6cec2]">
                            <span className="font-semibold text-[#faf5ee]">
                              Research Anchor &amp; Local Validation Note:{" "}
                            </span>
                            <span className="font-mono font-medium text-[#ffd89b]">
                              {problem.researchAnchor}
                            </span>
                            <p className="mt-1 text-[#b8ada0]">
                              Software-only submission: validate assumptions with users, use public or clearly labelled synthetic data, and do not build hardware or perform live unauthorised testing.
                            </p>
                          </div>
                        </div>
                        <span className="font-mono text-[11px] font-medium text-[#cbbca8]">
                          PDF Reference: Page {problem.pdfPage}
                        </span>
                      </div>

                      {sources.length > 0 && (
                        <div className="pt-2.5 border-t border-white/[0.08] space-y-2">
                          <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#dfd5c7]">
                            Research Sources
                          </p>
                          <ul className="space-y-2">
                            {sources.map((src) => {
                              const safeHref = getSafeExternalUrl(src.url);
                              return (
                                <li
                                  key={src.id}
                                  className="rounded-lg border border-white/[0.08] bg-[#100b08] px-3 py-2 text-xs sm:text-[13px]"
                                >
                                  {safeHref ? (
                                    <a
                                      href={safeHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="group flex items-start justify-between gap-3 text-[#f5efe5] hover:text-[#ffd89b]"
                                    >
                                      <span>
                                        <span className="font-mono font-semibold text-[#e0b885] mr-1.5">
                                          [{String(src.id).padStart(2, "0")}]
                                        </span>
                                        <span className="underline decoration-[#e0b885]/40 group-hover:decoration-[#ffd89b]">
                                          {src.title}
                                        </span>
                                        <span className="block sm:inline sm:ml-2 font-mono text-[11px] text-[#9e8e7c]">
                                          ({src.displayDomain} · PDF p.{src.pdfPage})
                                        </span>
                                      </span>
                                      <ExternalLink size={13} className="mt-0.5 shrink-0 text-[#e0b885]" />
                                    </a>
                                  ) : (
                                    <span className="text-[#cfc6ba]">
                                      [{String(src.id).padStart(2, "0")}] {src.title} ({src.displayDomain})
                                    </span>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* Keywords footer inside expanded state */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#9e8e7c]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-[#cbbca8]">Keywords:</span>
                        {problem.keywords.map((kw) => (
                          <span
                            key={kw}
                            className="rounded border border-white/[0.08] bg-[#0f0a07] px-2 py-0.5 text-[#cbbca8]"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                      <span>
                        Indicative Difficulty: {problem.difficulty} (non-scoring metadata)
                      </span>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
