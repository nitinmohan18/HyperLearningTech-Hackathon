"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export interface ForestLeafRevealProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  children: React.ReactNode;
  image?: string;
  label?: React.ReactNode;
  hideLabel?: string;
  defaultRevealed?: boolean;
  hideable?: boolean;
  contentClassName?: string;
}

export const ForestLeafReveal = React.forwardRef<HTMLDivElement, ForestLeafRevealProps>(
  function ForestLeafReveal(
    {
      children,
      image = "/eco/climate-canopy.jpg",
      label = "Reveal Eco Award",
      hideLabel = "Close Card",
      defaultRevealed = false,
      hideable = true,
      className,
      contentClassName,
      onClick,
      onKeyDown,
      ...rest
    },
    ref
  ) {
    const [revealed, setRevealed] = React.useState(defaultRevealed);

    const handleReveal = () => {
      if (!revealed) setRevealed(true);
    };

    const handleSeal = (e: React.MouseEvent) => {
      e.stopPropagation();
      setRevealed(false);
    };

    const handleCardClick = (e: React.MouseEvent<HTMLDivElement>) => {
      onClick?.(e);
      if (!revealed) handleReveal();
    };

    const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e);
      if (!revealed && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        handleReveal();
      }
    };

    return (
      <div
        ref={ref}
        role={revealed ? undefined : "button"}
        tabIndex={revealed ? undefined : 0}
        aria-expanded={revealed}
        onClick={handleCardClick}
        onKeyDown={handleCardKeyDown}
        className={cn(
          "group/forest relative overflow-hidden select-none transition-colors duration-300",
          !revealed &&
            "cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#98d8aa]/60",
          className
        )}
        {...rest}
      >
        {/* Subtle Real Forest Ambient Texture Behind Revealed Content */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={image}
          alt=""
          loading="lazy"
          decoding="async"
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity duration-700",
            revealed ? "opacity-[0.09]" : "opacity-0"
          )}
        />

        {/* Revealed Content Layer */}
        <div
          className={cn(
            "relative z-10 h-full p-5 sm:p-6 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
            revealed
              ? "opacity-100 scale-100 translate-y-0"
              : "opacity-0 scale-[0.95] translate-y-2 pointer-events-none",
            contentClassName
          )}
          aria-hidden={!revealed}
        >
          {children}
        </div>

        {/* Seal / Close Button once revealed */}
        {revealed && hideable && (
          <button
            type="button"
            onClick={handleSeal}
            aria-label={hideLabel}
            title={hideLabel}
            className="absolute top-3 right-3 z-30 grid h-7 w-7 place-items-center rounded-full border border-white/[0.14] bg-[#0c140f]/85 text-[#98d8aa] opacity-80 hover:opacity-100 hover:border-[#98d8aa]/55 hover:text-white transition-all"
          >
            <X size={13} />
          </button>
        )}

        {/* Split Forest Canopy Curtains (Part Smoothly Left & Right on Tap) */}
        <div
          aria-hidden={revealed}
          className={cn(
            "pointer-events-none absolute inset-0 z-20 overflow-hidden",
            !revealed && "pointer-events-auto"
          )}
        >
          {/* Left Canopy Half */}
          <div
            className={cn(
              "absolute inset-0 transition-all duration-[800ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              revealed
                ? "-translate-x-[55%] scale-[1.08] opacity-0"
                : "translate-x-0 scale-100 opacity-100 group-hover/forest:scale-[1.03]"
            )}
            style={{ clipPath: "inset(0 49.5% 0 0)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070e0a]/85 via-[#070e0a]/35 to-[#070e0a]/55" />
          </div>

          {/* Right Canopy Half */}
          <div
            className={cn(
              "absolute inset-0 transition-all duration-[800ms] ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              revealed
                ? "translate-x-[55%] scale-[1.08] opacity-0"
                : "translate-x-0 scale-100 opacity-100 group-hover/forest:scale-[1.03]"
            )}
            style={{ clipPath: "inset(0 0 0 49.5%)" }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image}
              alt=""
              loading="lazy"
              decoding="async"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#070e0a]/85 via-[#070e0a]/35 to-[#070e0a]/55" />
          </div>

          {/* Center Soft Seam Bloom + Reveal Pill */}
          <div
            className={cn(
              "relative z-10 flex h-full w-full items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
              revealed ? "scale-110 opacity-0" : "scale-100 opacity-100"
            )}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-[#98d8aa]/40 bg-[#0b150f]/80 px-4 py-2 backdrop-blur-md shadow-[0_8px_24px_rgba(0,0,0,0.65)] transition-all duration-300 group-hover/forest:border-[#98d8aa]/75 group-hover/forest:bg-[#0f1e15]/90 group-hover/forest:scale-[1.03]">
              <svg
                viewBox="0 0 20 20"
                fill="none"
                className="h-3.5 w-3.5 text-[#98d8aa] transition-transform duration-300 group-hover/forest:-rotate-12"
                aria-hidden="true"
              >
                <path
                  d="M16.5 3.5C11 3.5 5 6.5 4 14.5C12 13.5 16.5 9 16.5 3.5Z"
                  fill="currentColor"
                  fillOpacity="0.2"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M3.5 16.5C6.5 13 10 9.5 13.5 6.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
              <span className="font-mono text-[11px] font-medium tracking-wide text-[#eefaf1]">
                {label}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
