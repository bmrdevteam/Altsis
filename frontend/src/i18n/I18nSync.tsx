import { Fragment, ReactNode, useEffect, useLayoutEffect, useSyncExternalStore } from "react";
import { useAuthMaybe } from "contexts/authContext";
import { useAlterOptional } from "contexts/alterContext";
import i18n from "./index";
import { useGuestAcademy } from "./guestAcademy";
import { useVisitorLocale } from "./visitorLocale";
import { resolveScreenLocale } from "./locale";
import { saveLastLocale } from "./lastLocale";
import { displayTimeZone, setSchoolTimeSetting } from "./schoolTime";

type Props = {
  children?: ReactNode;
  /** 소개 페이지를 보고 있다. 로그인했어도 거기서 고른 언어로 보이고, 앱으로 돌아오면 설정의 언어다 */
  intro?: boolean;
};

const subscribe = (listener: () => void) => {
  i18n.on("languageChanged", listener);
  return () => i18n.off("languageChanged", listener);
};
const appliedLocale = () => i18n.language;

/**
 * 화면 언어를 바꾸는 한 곳. 로그인한 사용자와 학원 설정(로그인 전에는 고른 학원의 기본 언어)에 맞춰
 * 사전의 언어와 <html lang>을 맞추고, 안쪽 화면을 그 언어로 새로 그린다. 학원이 저장한 학교 시간대(schoolTime.ts)도 여기서 넣는다.
 *
 * 화면은 대부분 `i18n.t()`를 바로 부른다 — 언어가 바뀐 것을 스스로 알지 못하고, 한 번 계산해 둔 글
 * (useMemo·state)도 남는다. 그래서 언어가 실제로 바뀔 때 안쪽을 새로 마운트한다(언어가 같으면 그대로 둔다).
 * 언어가 아직 맞지 않은 동안에는 안쪽을 그리지 않아, 처음 켤 때 옛 언어로 한 번 그렸다 다시 그리지 않는다.
 * 인증·테마·라우터·Alter 제공자는 이 바깥에 둔다(다시 만들지 않는다).
 * Alter가 답을 쓰는 동안에는 미룬다 — 새로 마운트하면 받고 있던 답이 끊긴다.
 */
const I18nSync = ({ children, intro = false }: Props) => {
  const auth = useAuthMaybe();
  const guestAcademy = useGuestAcademy();
  const visitorLocale = useVisitorLocale();
  const alterWorking = useAlterOptional()?.isWorking === true;
  const own = resolveScreenLocale({
    user: auth?.currentUser,
    academy: auth?.currentSchool?.academyFeatures ?? auth?.schoollessAcademy,
    guestAcademy,
    visitorLocale,
  });
  const locale = (intro && visitorLocale) || own;
  const applied = useSyncExternalStore(subscribe, appliedLocale);
  // 학교 시간대도 여기서 맞춘다. 안쪽 화면이 그릴 때 읽으므로 그리기 전에 넣는다(같은 값을 다시 넣어도 달라지지 않는다).
  setSchoolTimeSetting(auth?.currentUser ? auth.currentSchool?.academyFeatures : null);
  const zone = displayTimeZone();
  const hold = alterWorking && Boolean(auth?.currentUser);
  const pending = applied !== locale && !hold;

  // 그리기 전에 바꾼다: 바뀌면 곧바로 다시 그려져 빈 화면이 보이지 않는다.
  useLayoutEffect(() => {
    if (pending) void i18n.changeLanguage(locale);
  }, [pending, locale]);
  useEffect(() => {
    document.documentElement.lang = applied;
    if (!pending) saveLastLocale(applied);
  }, [applied, pending]);

  if (pending) return null;
  // 시간대를 저장한 학원은 시간대가 바뀔 때도 새로 그린다(계산해 둔 시각 글이 남지 않게). 저장하지 않은 학원은 전과 같다.
  return <Fragment key={zone ? `${applied}@${zone}` : applied}>{children}</Fragment>;
};

export default I18nSync;
