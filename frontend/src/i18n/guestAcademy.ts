/**
 * 로그인 전에 고른 학원(이름과 언어 설정). 로그인 화면이 학원을 읽으면 여기에 두고,
 * I18nSync가 읽어 화면 언어를 정한다(판단은 locale.ts의 resolveScreenLocale).
 * 언어가 바뀌어 화면이 새로 마운트돼도 여기 남으므로 학원을 다시 읽지 않는다.
 * 새로 고치면 사라진다 — 로그인 전 화면이 다시 읽어 채운다(useGuestLocale).
 */
import { useSyncExternalStore } from "react";
import type { AcademyLocaleSetting } from "./locale";

export type GuestAcademy = AcademyLocaleSetting & { academyId: string; academyName: string };

let current: GuestAcademy | null = null;
const listeners = new Set<() => void>();

export const getGuestAcademy = () => current;

/** 학원을 고르면 그 학원을, 학원 고르기 화면으로 돌아가면 null을 넣는다. */
export const setGuestAcademy = (academy: GuestAcademy | null) => {
  const next = academy
    ? {
        academyId: academy.academyId,
        academyName: academy.academyName,
        i18nEnabled: academy.i18nEnabled,
        defaultLocale: academy.defaultLocale,
      }
    : null;
  if (
    current?.academyId === next?.academyId &&
    current?.academyName === next?.academyName &&
    current?.i18nEnabled === next?.i18nEnabled &&
    current?.defaultLocale === next?.defaultLocale
  )
    return;
  current = next;
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const useGuestAcademy = () => useSyncExternalStore(subscribe, getGuestAcademy);
