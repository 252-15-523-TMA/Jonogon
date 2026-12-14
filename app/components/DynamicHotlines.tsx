"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { Check, PhoneCall } from "lucide-react";

export type HotlineEntry = {
  num: string;
  titleBn: string;
  titleEn: string;
  descBn: string;
  descEn: string;
  accentHex: string;
  glowRgba: string;
  pillClass: string;
};

export const NATIONAL_HOTLINES: HotlineEntry[] = [
  {
    num: "999",
    titleBn: "জাতীয় জরুরি সেবা",
    titleEn: "National Emergency Service",
    descBn: "পুলিশ, ফায়ার সার্ভিস ও অ্যাম্বুলেন্স (২৪/৭)",
    descEn: "Police, Fire Service & Ambulance (24/7)",
    accentHex: "#DC2626",
    glowRgba: "rgba(220, 38, 38, 0.72)",
    pillClass: "text-red-600 dark:text-red-400 border-red-300/80 dark:border-red-700/70 bg-red-500/10",
  },
  {
    num: "333",
    titleBn: "জাতীয় তথ্য ও নাগরিক সেবা",
    titleEn: "National Gov Info Helpline",
    descBn: "সরকারি সেবা তথ্য ও সামাজিক সমস্যা সহায়তা",
    descEn: "Public service guidance & citizen support",
    accentHex: "#059669",
    glowRgba: "rgba(16, 185, 129, 0.72)",
    pillClass: "text-emerald-700 dark:text-emerald-400 border-emerald-300/80 dark:border-emerald-700/70 bg-emerald-500/10",
  },
  {
    num: "106",
    titleBn: "দুর্নীতি দমন কমিশন (দুদক)",
    titleEn: "Anti-Corruption Commission (ACC)",
    descBn: "ঘুষ, দুর্নীতি ও অনিয়মের অভিযোগ হটলাইন",
    descEn: "Report bribery, extortion & corruption",
    accentHex: "#D97706",
    glowRgba: "rgba(245, 158, 11, 0.75)",
    pillClass: "text-amber-700 dark:text-amber-400 border-amber-300/80 dark:border-amber-700/70 bg-amber-500/10",
  },
];

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall back to execCommand below
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function DynamicHotlines({
  lang,
  variant = "header",
}: {
  lang: "bn" | "en";
  variant?: "header" | "drawer";
}) {
  const t = (bn: string, en: string) => (lang === "bn" ? bn : en);
  const [activeNum, setActiveNum] = useState<string | null>(null);
  const [holdingNum, setHoldingNum] = useState<string | null>(null);
  const [copiedNum, setCopiedNum] = useState<string | null>(null);

  const holdTimerRef = useRef<number | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const copiedByHoldRef = useRef(false);
  const lastPointerTypeRef = useRef<string>("mouse");

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    setHoldingNum(null);
  }, []);

  useEffect(() => {
    return () => {
      clearHoldTimer();
      if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    };
  }, [clearHoldTimer]);

  const triggerCopy = useCallback(async (num: string) => {
    await copyTextToClipboard(num);
    setCopiedNum(num);
    if (copiedTimerRef.current !== null) window.clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = window.setTimeout(() => {
      setCopiedNum(null);
    }, 2000);
  }, []);

  const getHotlineProps = (hl: HotlineEntry) => ({
    href: `tel:${hl.num}`,
    onMouseEnter: () => setActiveNum(hl.num),
    onMouseLeave: () => {
      setActiveNum((curr) => (curr === hl.num ? null : curr));
      clearHoldTimer();
    },
    onFocus: () => setActiveNum(hl.num),
    onBlur: () => setActiveNum((curr) => (curr === hl.num ? null : curr)),
    onPointerDown: (e: PointerEvent<HTMLAnchorElement>) => {
      lastPointerTypeRef.current = e.pointerType || "mouse";
      if (e.pointerType === "mouse") {
        // On PC mouse: click copies immediately, no hold timer needed
        return;
      }
      if (e.button !== 0 && e.pointerType !== "touch" && e.pointerType !== "pen") return;
      clearHoldTimer();
      copiedByHoldRef.current = false;
      setActiveNum(hl.num);
      setHoldingNum(hl.num);
      holdTimerRef.current = window.setTimeout(() => {
        copiedByHoldRef.current = true;
        setHoldingNum(null);
        void triggerCopy(hl.num);
      }, 450);
    },
    onPointerUp: (e: PointerEvent<HTMLAnchorElement>) => {
      clearHoldTimer();
      if (e.pointerType !== "mouse") {
        setActiveNum((curr) => (curr === hl.num ? null : curr));
      }
    },
    onPointerCancel: () => {
      clearHoldTimer();
      setActiveNum(null);
    },
    onContextMenu: (e: React.MouseEvent<HTMLAnchorElement>) => e.preventDefault(),
    onClick: (e: React.MouseEvent<HTMLAnchorElement>) => {
      // On PC mouse/keyboard: single click immediately copies the hotline number
      if (lastPointerTypeRef.current === "mouse") {
        e.preventDefault();
        void triggerCopy(hl.num);
        return;
      }
      // On touch phone: if copied by holding, prevent dialing; short tap can still dial tel:
      if (copiedByHoldRef.current) {
        e.preventDefault();
        copiedByHoldRef.current = false;
      }
    },
  });

  const activeEntry = NATIONAL_HOTLINES.find((h) => h.num === activeNum) ?? null;

  return (
    <div className="relative inline-flex items-center w-full sm:w-auto">
      {variant === "header" ? (
        <div className="flex flex-wrap items-center gap-1.5 font-semibold">
          <span className="inline-flex items-center gap-1" style={{ color: "var(--alert-red)" }}>
            <PhoneCall className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t("জরুরি হটলাইন:", "Hotlines:")}</span>
          </span>
          <div className="inline-flex items-center gap-1">
            {NATIONAL_HOTLINES.map((hl, idx) => {
              const isHighlighted = activeNum === hl.num || holdingNum === hl.num;
              return (
                <div key={hl.num} className="relative inline-flex items-center">
                  <a
                    {...getHotlineProps(hl)}
                    className={`select-none rounded-md border px-1.5 py-0.5 text-[11px] font-extrabold transition-[box-shadow,border-color,background-color] duration-200 cursor-pointer ${hl.pillClass}`}
                    style={{
                      WebkitTouchCallout: "none",
                      borderColor: isHighlighted ? hl.accentHex : undefined,
                      boxShadow: isHighlighted
                        ? `0 0 14px ${hl.glowRgba}, 0 0 4px ${hl.glowRgba}`
                        : "none",
                    }}
                    aria-label={`${hl.num} - ${t(hl.titleBn, hl.titleEn)} (${t("কপি করতে ক্লিক বা ধরে রাখুন", "Click or hold to copy")})`}
                  >
                    {hl.num}
                  </a>
                  {idx < NATIONAL_HOTLINES.length - 1 && (
                    <span className="ml-1 opacity-40" aria-hidden="true">|</span>
                  )}

                  {activeNum === hl.num && activeEntry && (
                    <div
                      role="tooltip"
                      className="pointer-events-none absolute right-0 sm:left-1/2 sm:-translate-x-1/2 top-full z-50 mt-2 w-56 rounded-xl border p-2.5 shadow-xl"
                      style={{
                        backgroundColor: "var(--surface)",
                        borderColor: hl.accentHex,
                        boxShadow: `0 8px 24px rgba(0,0,0,0.16), 0 0 14px ${hl.glowRgba}`,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-black" style={{ color: hl.accentHex }}>
                          {hl.num}
                        </span>
                        <span className="text-[9px] font-semibold uppercase tracking-wider" style={{ color: "var(--text-subtle)" }}>
                          <span className="hidden md:inline">{t("কপি করতে ক্লিক করুন", "Click to copy")}</span>
                          <span className="md:hidden">{t("কপি করতে ধরে রাখুন", "Hold to copy")}</span>
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] font-bold leading-snug" style={{ color: "var(--text-main)" }}>
                        {t(hl.titleBn, hl.titleEn)}
                      </p>
                      <p className="mt-0.5 text-[10px] leading-snug" style={{ color: "var(--text-muted)" }}>
                        {t(hl.descBn, hl.descEn)}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          className="w-full space-y-2"
          onMouseLeave={() => {
            setActiveNum(null);
            clearHoldTimer();
          }}
        >
          <div className="grid grid-cols-3 gap-1.5 text-center">
            {NATIONAL_HOTLINES.map((hl) => {
              const isHighlighted = activeNum === hl.num || holdingNum === hl.num;
              return (
                <a
                  key={hl.num}
                  {...getHotlineProps(hl)}
                  className={`block select-none p-1.5 rounded-lg border text-center transition-[box-shadow,border-color,background-color] duration-200 cursor-pointer ${hl.pillClass}`}
                  style={{
                    WebkitTouchCallout: "none",
                    borderColor: isHighlighted ? hl.accentHex : undefined,
                    boxShadow: isHighlighted ? `0 0 14px ${hl.glowRgba}` : "none",
                  }}
                >
                  <div className="text-xs font-black">{hl.num}</div>
                  <div className="text-[9px] font-medium leading-tight">
                    {t(hl.titleBn.split(" ")[0], hl.num === "999" ? "Emergency" : hl.num === "333" ? "Gov Info" : "Anti-Bribery")}
                  </div>
                </a>
              );
            })}
          </div>

          {/* Fixed-height info slot prevents layout jump & hover flicker inside the drawer */}
          <div
            className="h-[52px] flex flex-col justify-center rounded-lg border px-2.5 py-1.5 text-[10px] transition-[border-color,box-shadow] duration-200 overflow-hidden"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: activeEntry ? activeEntry.accentHex : "var(--border-color)",
              boxShadow: activeEntry ? `0 0 10px ${activeEntry.glowRgba}` : "none",
            }}
          >
            {activeEntry ? (
              <>
                <div className="flex items-center justify-between gap-1.5 truncate">
                  <span className="font-bold truncate" style={{ color: activeEntry.accentHex }}>
                    {activeEntry.num} · {t(activeEntry.titleBn, activeEntry.titleEn)}
                  </span>
                  <span className="shrink-0 text-[9px] font-semibold" style={{ color: "var(--text-subtle)" }}>
                    <span className="hidden md:inline">{t("ক্লিকে কপি", "Click")}</span>
                    <span className="md:hidden">{t("ধরে কপি", "Hold")}</span>
                  </span>
                </div>
                <div className="truncate text-[9.5px]" style={{ color: "var(--text-muted)" }}>
                  {t(activeEntry.descBn, activeEntry.descEn)}
                </div>
              </>
            ) : (
              <div className="text-center text-[10px]" style={{ color: "var(--text-muted)" }}>
                <span className="hidden md:inline">
                  {t("বিস্তারিত দেখতে হটলাইনে মাউস রাখুন; কপি করতে ক্লিক করুন", "Hover a hotline for details; click to copy")}
                </span>
                <span className="md:hidden">
                  {t("বিস্তারিত দেখতে ও কপি করতে হটলাইন ধরে রাখুন", "Hold a hotline for details & to copy")}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {copiedNum && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[90] inline-flex items-center gap-2 rounded-full border border-emerald-400 px-4 py-2 text-xs font-bold text-white shadow-2xl"
          style={{
            background: "linear-gradient(135deg, #047857 0%, #10B981 100%)",
            boxShadow: "0 0 22px rgba(16, 185, 129, 0.7), 0 10px 25px rgba(0,0,0,0.25)",
          }}
        >
          <Check className="h-4 w-4 text-white" />
          <span>Hotline Copied ({copiedNum})</span>
        </div>
      )}
    </div>
  );
}
