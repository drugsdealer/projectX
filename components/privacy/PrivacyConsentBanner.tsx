"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  getStoredPrivacyConsent,
  PRIVACY_CONSENT_EVENT,
  setStoredPrivacyConsent,
  type PrivacyConsentValue,
} from "@/lib/privacy-consent";

export function PrivacyConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const sync = () => setVisible(!getStoredPrivacyConsent());

    sync();
    window.addEventListener(PRIVACY_CONSENT_EVENT, sync);
    window.addEventListener("auth:changed", sync);
    return () => {
      window.removeEventListener(PRIVACY_CONSENT_EVENT, sync);
      window.removeEventListener("auth:changed", sync);
    };
  }, []);

  const choose = (value: PrivacyConsentValue) => {
    setStoredPrivacyConsent(value);
    setVisible(false);
  };

  if (!visible) return null;

  // Компактная полоска внизу: раньше окно занимало половину экрана телефона и закрывало товары.
  // Смысл согласия прежний — технические cookies всегда, аналитика только после «Согласен».
  return (
    <section
      aria-label="Согласие на обработку данных и cookies"
      className="fixed inset-x-2 bottom-2 z-[10000] mx-auto max-w-3xl sm:bottom-4"
    >
      <div className="flex flex-col gap-2.5 rounded-2xl border border-black/10 bg-white/95 px-3.5 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.18)] backdrop-blur-xl sm:flex-row sm:items-center sm:gap-4 sm:px-4">
        <p className="text-[12.5px] leading-snug text-black/70 sm:flex-1 sm:text-[13px]">
          <span aria-hidden className="mr-1">🍪</span>
          Технические cookies нужны для корзины и входа. Аналитику и рекомендации включим только
          с вашего согласия.{" "}
          <Link href="/privacy" className="whitespace-nowrap underline underline-offset-2 hover:text-black">
            Политика
          </Link>{" "}
          ·{" "}
          <Link href="/personal-data" className="whitespace-nowrap underline underline-offset-2 hover:text-black">
            Согласие
          </Link>
        </p>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
          <button
            type="button"
            onClick={() => choose("declined")}
            className="h-9 rounded-full border border-black/15 bg-white px-4 text-[13px] font-semibold text-black/70 transition hover:border-black/40 hover:text-black"
          >
            Отказаться
          </button>
          <button
            type="button"
            onClick={() => choose("accepted")}
            className="h-9 rounded-full bg-black px-5 text-[13px] font-semibold text-white transition hover:bg-black/85"
          >
            Согласен
          </button>
        </div>
      </div>
    </section>
  );
}
