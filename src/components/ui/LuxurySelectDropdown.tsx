"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
  meta?: string;
}

export interface DropdownGroup {
  label?: string;
  options: DropdownOption[];
}

interface LuxurySelectDropdownProps {
  id: string;
  ariaLabel: string;
  value: string;
  onChange: (value: string) => void;
  groups: DropdownGroup[];
  leadingIcon?: ReactNode;
  triggerClassName?: string;
  menuAlign?: "left" | "right";
}

export default function LuxurySelectDropdown({
  id,
  ariaLabel,
  value,
  onChange,
  groups,
  leadingIcon,
  triggerClassName = "",
  menuAlign = "left",
}: LuxurySelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState<number>(-1);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listboxId = useId();

  const flatOptions = useMemo(
    () => groups.flatMap((group) => group.options),
    [groups]
  );

  const selectedOption = useMemo(
    () => flatOptions.find((opt) => opt.value === value) ?? flatOptions[0],
    [flatOptions, value]
  );

  useEffect(() => {
    if (!isOpen) return;

    const selectedIdx = flatOptions.findIndex((opt) => opt.value === value);
    setHighlightedIdx(selectedIdx >= 0 ? selectedIdx : 0);

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, flatOptions, value]);

  const commitSelection = (nextValue: string) => {
    onChange(nextValue);
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (flatOptions.length === 0) return;

    if (!isOpen) {
      if (
        event.key === "ArrowDown" ||
        event.key === "ArrowUp" ||
        event.key === "Enter" ||
        event.key === " "
      ) {
        event.preventDefault();
        setIsOpen(true);
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % flatOptions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIdx((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
    } else if (event.key === "Home") {
      event.preventDefault();
      setHighlightedIdx(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setHighlightedIdx(flatOptions.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const target = flatOptions[highlightedIdx];
      if (target) {
        commitSelection(target.value);
      }
    } else if (event.key === "Tab") {
      setIsOpen(false);
    }
  };

  let runningIndex = -1;

  return (
    <div
      ref={containerRef}
      className={`relative ${isOpen ? "z-50" : "z-10"}`}
    >
      <button
        ref={triggerRef}
        id={id}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={listboxId}
        onClick={() => setIsOpen((prev) => !prev)}
        onKeyDown={handleKeyDown}
        className={`flex w-full items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm transition-colors motion-reduce:transition-none focus:outline-none focus:ring-1 focus:ring-[#e0b885] ${
          isOpen
            ? "border-[#e0b885] bg-[#1a110b] text-[#ffd89b] shadow-[0_0_0_1px_rgba(224,184,133,0.25)]"
            : "border-white/[0.14] bg-[#0d0907] text-[#faf5ee] hover:border-[#e0b885]/50 hover:bg-[#150e09]"
        } ${triggerClassName}`}
      >
        <span className="flex min-w-0 items-center gap-2">
          {leadingIcon && (
            <span className="shrink-0 text-[#e0b885]">{leadingIcon}</span>
          )}
          <span className="truncate font-medium">
            {selectedOption?.label ?? value}
          </span>
        </span>
        <ChevronDown
          size={15}
          aria-hidden="true"
          className={`shrink-0 text-[#e0b885] transition-transform duration-200 motion-reduce:transition-none ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {/* Dropdown Menu */}
      <div
        id={listboxId}
        role="listbox"
        aria-label={ariaLabel}
        aria-hidden={!isOpen}
        className={`absolute ${
          menuAlign === "right" ? "right-0" : "left-0"
        } mt-2 w-full min-w-full sm:min-w-[260px] origin-top rounded-xl border border-[#e0b885]/35 bg-[#120c08] p-1.5 shadow-[0_16px_40px_rgba(0,0,0,0.75)] backdrop-blur-xl transition-all duration-150 motion-reduce:transition-none ${
          isOpen
            ? "pointer-events-auto visible translate-y-0 opacity-100"
            : "pointer-events-none invisible -translate-y-1 opacity-0"
        }`}
      >
        <div className="max-h-[296px] overflow-y-auto overscroll-contain space-y-1 pr-0.5">
          {groups.map((group, groupIdx) => (
            <div key={group.label || `group-${groupIdx}`}>
              {group.label && (
                <div className="px-2.5 pt-2 pb-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#b8a590]">
                  {group.label}
                </div>
              )}
              <div className="space-y-0.5">
                {group.options.map((option) => {
                  runningIndex += 1;
                  const optionIndex = runningIndex;
                  const isSelected = option.value === value;
                  const isHighlighted = optionIndex === highlightedIdx;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      tabIndex={isOpen ? 0 : -1}
                      aria-selected={isSelected}
                      onMouseEnter={() => setHighlightedIdx(optionIndex)}
                      onClick={() => commitSelection(option.value)}
                      className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs sm:text-[13px] transition-colors motion-reduce:transition-none ${
                        isSelected
                          ? "bg-[#2c1d12] text-[#ffd89b] font-semibold border border-[#e0b885]/35"
                          : isHighlighted
                            ? "bg-white/[0.06] text-white"
                            : "text-[#dfd5c7] hover:bg-white/[0.05] hover:text-white border border-transparent"
                      }`}
                    >
                      <span className="min-w-0 truncate">{option.label}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {option.meta && (
                          <span className="font-mono text-[10.5px] text-[#cbbca8]">
                            {option.meta}
                          </span>
                        )}
                        {isSelected && (
                          <Check size={14} aria-hidden="true" className="text-[#ffd89b]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
