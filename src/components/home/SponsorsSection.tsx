"use client";

import {
  FrostedFolderLookbook,
  type FolderSheet,
} from "@/components/ui/frosted-folder-lookbook";

const SPONSOR_SHEETS: FolderSheet[] = [
  {
    image: "/sponsors/elevenlabs.svg",
    alt: "ElevenLabs Official Track Sponsor",
    code: "01 · Track",
    title: "ElevenLabs",
    detail: "Scale, Pro & Creator credits",
  },
  {
    image: "/sponsors/n8n.svg",
    alt: "n8n Automation Partner",
    code: "02 · Workflow",
    title: "n8n",
    detail: "1 Month Cloud Pro for all",
  },
  {
    image: "/sponsors/xyz.svg",
    alt: ".xyz Domain Partner",
    code: "03 · Domain",
    title: ".xyz",
    detail: "250 Free domains (1 Year)",
  },
  {
    image: "/sponsors/osen-craftora.svg",
    alt: "OSEN and Craftora Community & Platform Partners",
    code: "04 · Community",
    title: "OSEN · Craftora",
    detail: "Mentorship & showcase",
  },
];

export default function SponsorsSection() {
  return (
    <section
      id="sponsors"
      className="py-8 sm:py-12 overflow-x-clip border-b border-white/[0.08] bg-[#120c08]"
    >
      <div className="container-site">
        {/* Compact Header */}
        <div className="flex flex-col justify-between gap-1.5 sm:flex-row sm:items-end pb-4 border-b border-white/[0.08]">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#c89f6d]">
              Sponsors &amp; Partners
            </p>
            <h2 className="mt-1 font-serif text-2xl sm:text-3xl font-normal tracking-tight text-white">
              Event <span className="italic text-[#ffd89b]">Sponsors</span>
            </h2>
          </div>
          <p className="font-mono text-[10.5px] sm:text-xs text-[#a89d90]">
            Tap the folder to view partner benefits
          </p>
        </div>

        {/* Interactive Frosted Folder Lookbook (Mobile & Desktop) */}
        <div className="mt-2">
          <FrostedFolderLookbook
            title="Sponsors"
            subtitle="Official Partners"
            line="Winter Hackathon ’26"
            footer="Participant Benefits"
            wordmark="HLT’26"
            sheets={SPONSOR_SHEETS}
            openLabel="Open folder"
            closeLabel="Close folder"
            tint="#c89f6d"
            paper="#f7efe3"
            background="transparent"
            height="clamp(490px, 68vh, 600px)"
          />
        </div>

        {/* Subtle Quick-Scan Footer Line */}
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[10.5px] sm:text-xs text-[#a89d90]">
          <span className="text-[#ffd89b]">ElevenLabs</span>
          <span className="text-white/20">·</span>
          <span className="text-white">n8n</span>
          <span className="text-white/20">·</span>
          <span className="text-white">.xyz</span>
          <span className="text-white/20">·</span>
          <span className="text-white">OSEN</span>
          <span className="text-white/20">·</span>
          <span className="text-white">Craftora</span>
        </div>
      </div>
    </section>
  );
}
