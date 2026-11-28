"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CheckCircle2, Loader2, AlertTriangle, Search } from "lucide-react";
import { cleanGithubUsername, GithubUsernameSchema } from "@/lib/validations";

export interface GithubVerificationState {
  status: "idle" | "checking" | "verified" | "not_found" | "degraded";
  username?: string;
  name?: string | null;
  avatarUrl?: string;
  message?: string;
}

interface GithubSuggestion {
  login: string;
  avatarUrl: string;
  name: string | null;
  htmlUrl: string;
}

interface GitHubUsernameInputProps {
  id: string;
  value: string;
  onChange: (nextValue: string) => void;
  onBlur?: () => void;
  onVerificationChange?: (state: GithubVerificationState) => void;
  error?: string;
  placeholder?: string;
  required?: boolean;
  "aria-label"?: string;
}

export function GitHubUsernameInput({
  id,
  value,
  onChange,
  onBlur,
  onVerificationChange,
  error,
  placeholder = "e.g. aarav-dev",
  required = false,
  "aria-label": ariaLabel,
}: GitHubUsernameInputProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const searchAbortRef = useRef<AbortController | null>(null);
  const verifyAbortRef = useRef<AbortController | null>(null);
  const lastVerifiedUsernameRef = useRef<string>("");
  const verifyCacheRef = useRef<Map<string, GithubVerificationState>>(new Map());
  const searchRequestIdRef = useRef<number>(0);
  const verifyRequestIdRef = useRef<number>(0);
  const justSelectedRef = useRef<string | null>(null);

  const [isFocused, setIsFocused] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [suggestions, setSuggestions] = useState<GithubSuggestion[]>([]);
  const [searchNotice, setSearchNotice] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [verification, setVerification] = useState<GithubVerificationState>({
    status: "idle",
  });

  const emitVerification = (next: GithubVerificationState) => {
    setVerification(next);
    onVerificationChange?.(next);
  };

  // Close dropdown on outside click / tap
  useEffect(() => {
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside, { passive: true });
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, []);

  // Cancel any pending network calls on unmount
  useEffect(() => {
    return () => {
      searchAbortRef.current?.abort();
      verifyAbortRef.current?.abort();
    };
  }, []);

  // Debounced search (500ms) when focused and query >= 3 chars
  useEffect(() => {
    if (!isFocused) return;

    const cleaned = cleanGithubUsername(value);
    if (cleaned.length < 3 || !/^[a-zA-Z0-9-]+$/.test(cleaned)) {
      searchRequestIdRef.current += 1;
      searchAbortRef.current?.abort();
      setSuggestions([]);
      setSearchNotice(null);
      setSearching(false);
      if (cleaned.length === 0) {
        setDropdownOpen(false);
      }
      return;
    }

    const timer = setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;
      const reqId = ++searchRequestIdRef.current;

      setSearching(true);
      setSearchNotice(null);
      setDropdownOpen(true);

      try {
        const res = await fetch(
          `/api/github/search?q=${encodeURIComponent(cleaned)}`,
          { signal: controller.signal }
        );
        const data = await res.json();

        if (controller.signal.aborted || reqId !== searchRequestIdRef.current) return;

        if (!res.ok) {
          setSuggestions([]);
          setSearchNotice(
            data?.error || "GitHub search rate limit reached. You can still type your exact username."
          );
          return;
        }

        const users: GithubSuggestion[] = Array.isArray(data?.users) ? data.users : [];
        setSuggestions(users);
        setActiveIndex(users.length > 0 ? 0 : -1);

        if (data?.degraded && data?.message) {
          setSearchNotice(data.message);
        } else if (users.length === 0) {
          setSearchNotice(`No GitHub users found matching "@${cleaned}".`);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        if (reqId !== searchRequestIdRef.current) return;
        setSuggestions([]);
        setSearchNotice("GitHub lookup temporarily unavailable. You can still enter your username manually.");
      } finally {
        if (!controller.signal.aborted && reqId === searchRequestIdRef.current) {
          setSearching(false);
        }
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [value, isFocused]);

  const verifyExactAccount = async (rawUsername: string) => {
    const cleaned = cleanGithubUsername(rawUsername);
    if (!cleaned) {
      lastVerifiedUsernameRef.current = "";
      emitVerification({ status: "idle" });
      return;
    }

    const parsed = GithubUsernameSchema.safeParse(cleaned);
    if (!parsed.success) {
      lastVerifiedUsernameRef.current = "";
      emitVerification({ status: "idle" });
      return;
    }

    const canonical = parsed.data;
    const cacheKey = canonical.toLowerCase();
    if (
      lastVerifiedUsernameRef.current.toLowerCase() === cacheKey &&
      verification.status === "verified"
    ) {
      return;
    }

    const cachedResult = verifyCacheRef.current.get(cacheKey);
    if (cachedResult) {
      if (cachedResult.status === "verified" && cachedResult.username) {
        lastVerifiedUsernameRef.current = cachedResult.username;
        if (cachedResult.username !== value) {
          onChange(cachedResult.username);
        }
      }
      emitVerification(cachedResult);
      return;
    }

    verifyAbortRef.current?.abort();
    const controller = new AbortController();
    verifyAbortRef.current = controller;
    const reqId = ++verifyRequestIdRef.current;

    emitVerification({ status: "checking", username: canonical });

    try {
      const res = await fetch(
        `/api/github/search?verify=${encodeURIComponent(canonical)}`,
        { signal: controller.signal }
      );
      const data = await res.json();

      if (controller.signal.aborted || reqId !== verifyRequestIdRef.current) return;

      if (data?.exists === true && data?.user) {
        lastVerifiedUsernameRef.current = data.user.login;
        if (data.user.login !== value) {
          onChange(data.user.login);
        }
        const verifiedState: GithubVerificationState = {
          status: "verified",
          username: data.user.login,
          name: data.user.name ?? null,
          avatarUrl: data.user.avatarUrl,
          message: `Account exists on GitHub (@${data.user.login})`,
        };
        verifyCacheRef.current.set(cacheKey, verifiedState);
        emitVerification(verifiedState);
      } else if (data?.exists === false) {
        lastVerifiedUsernameRef.current = "";
        const notFoundState: GithubVerificationState = {
          status: "not_found",
          username: canonical,
          message:
            data?.message ||
            `GitHub account '@${canonical}' was not found. Please check the spelling.`,
        };
        verifyCacheRef.current.set(cacheKey, notFoundState);
        emitVerification(notFoundState);
      } else {
        lastVerifiedUsernameRef.current = "";
        emitVerification({
          status: "degraded",
          username: canonical,
          message:
            data?.message ||
            "GitHub lookup temporarily unavailable — valid username format accepted.",
        });
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (reqId !== verifyRequestIdRef.current) return;
      lastVerifiedUsernameRef.current = "";
      emitVerification({
        status: "degraded",
        username: canonical,
        message: "GitHub lookup temporarily unavailable — valid username format accepted.",
      });
    }
  };

  const handleSelectSuggestion = (user: GithubSuggestion) => {
    if (justSelectedRef.current === user.login) return;
    justSelectedRef.current = user.login;
    setTimeout(() => {
      if (justSelectedRef.current === user.login) {
        justSelectedRef.current = null;
      }
    }, 200);
    searchAbortRef.current?.abort();
    setDropdownOpen(false);
    setSuggestions([]);
    setSearchNotice(null);
    onChange(user.login);
    void verifyExactAccount(user.login);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = e.target.value.replace(/^@+/, "");
    onChange(cleaned);
    if (cleaned.toLowerCase() !== lastVerifiedUsernameRef.current.toLowerCase()) {
      lastVerifiedUsernameRef.current = "";
      emitVerification({ status: "idle" });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!dropdownOpen || suggestions.length === 0) {
      if (e.key === "Escape") setDropdownOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      handleSelectSuggestion(suggestions[activeIndex]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      setDropdownOpen(false);
    } else if (e.key === "Tab") {
      setDropdownOpen(false);
    }
  };

  const errorId = `${id}-error`;
  const statusId = `${id}-status`;
  const describedBy =
    [error ? errorId : null, verification.status !== "idle" ? statusId : null]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 font-mono text-sm text-[#8e7a68]"
        >
          @
        </span>
        <input
          id={id}
          type="text"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={dropdownOpen}
          aria-controls={dropdownOpen ? listboxId : undefined}
          aria-activedescendant={
            dropdownOpen && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
          }
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          aria-label={ariaLabel}
          required={required}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className={`input mt-1.5 pl-8 pr-10 font-mono ${
            error
              ? "border-red-500/75 focus:border-red-400 focus:ring-red-500/30"
              : verification.status === "verified"
                ? "border-emerald-500/50 focus:border-emerald-400"
                : ""
          }`}
          placeholder={placeholder}
          value={value}
          onFocus={() => {
            setIsFocused(true);
            if (suggestions.length > 0) setDropdownOpen(true);
          }}
          onBlur={() => {
            setIsFocused(false);
            setTimeout(() => setDropdownOpen(false), 150);
            void verifyExactAccount(value);
            onBlur?.();
          }}
          onChange={handleInputChange}
          onKeyDown={handleKeyDown}
        />

        <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 mt-0.5">
          {searching || verification.status === "checking" ? (
            <Loader2 size={15} className="animate-spin text-[#c89f6d]" />
          ) : verification.status === "verified" ? (
            <CheckCircle2 size={15} className="text-emerald-400" />
          ) : (
            <Search size={14} className="text-[#8e7a68]/70" />
          )}
        </div>
      </div>

      {/* Autocomplete Suggestions Dropdown */}
      {dropdownOpen && (searching || suggestions.length > 0 || searchNotice) && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 z-40 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-sand-border/30 bg-[#16100c] shadow-2xl backdrop-blur-xl"
        >
          {searching && suggestions.length === 0 && (
            <div className="flex items-center gap-2.5 px-4 py-3 text-xs font-mono text-[#9e8e7c]">
              <Loader2 size={14} className="animate-spin text-[#c89f6d]" />
              <span>Searching GitHub accounts...</span>
            </div>
          )}

          {suggestions.map((user, idx) => {
            const isExact =
              user.login.toLowerCase() === cleanGithubUsername(value).toLowerCase();
            const isActive = idx === activeIndex;
            return (
              <button
                key={user.login}
                id={`${listboxId}-opt-${idx}`}
                type="button"
                role="option"
                aria-selected={isActive}
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectSuggestion(user);
                }}
                onClick={() => handleSelectSuggestion(user)}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`flex w-full min-h-[46px] items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors ${
                  isActive
                    ? "bg-[#261a11] text-white"
                    : "text-[#e6ddd1] hover:bg-[#1f150e]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={user.avatarUrl}
                    alt=""
                    width={28}
                    height={28}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    className="h-7 w-7 shrink-0 rounded-full border border-sand-border/30 bg-[#0d0a08] object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-mono text-xs font-semibold text-[#f0eae1]">
                        @{user.login}
                      </span>
                      {isExact && (
                        <span className="rounded bg-[#c89f6d]/20 px-1.5 py-0.5 font-mono text-[10px] text-[#e0b885]">
                          Exact match
                        </span>
                      )}
                    </div>
                    {user.name && (
                      <p className="truncate text-[11px] text-[#9e8e7c]">{user.name}</p>
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {!searching && searchNotice && (
            <div className="border-t border-sand-border/15 px-4 py-2.5 text-[11px] font-mono text-[#9e8e7c]">
              {searchNotice}
            </div>
          )}
        </div>
      )}

      {/* Inline Error Message */}
      {error && (
        <p id={errorId} role="alert" className="mt-1.5 text-xs text-red-400">
          {error}
        </p>
      )}

      {/* Account Existence Status (shown only when there is no field error) */}
      {!error && verification.status === "verified" && (
        <p
          id={statusId}
          className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-emerald-400/90"
        >
          {verification.avatarUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={verification.avatarUrl}
              alt=""
              width={14}
              height={14}
              referrerPolicy="no-referrer"
              className="h-3.5 w-3.5 rounded-full object-cover"
            />
          )}
          <span>
            Verified GitHub account exists (@{verification.username}
            {verification.name ? ` · ${verification.name}` : ""})
          </span>
        </p>
      )}

      {!error && verification.status === "degraded" && (
        <p
          id={statusId}
          className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-amber-300/80"
        >
          <AlertTriangle size={12} className="shrink-0" />
          <span>{verification.message}</span>
        </p>
      )}
    </div>
  );
}
