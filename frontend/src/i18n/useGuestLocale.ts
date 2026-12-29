import { useEffect, useState } from "react";
import { useCookies } from "react-cookie";
import { useAuthMaybe } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { getGuestAcademy, setGuestAcademy, useGuestAcademy } from "./guestAcademy";

const usable = (academyId: unknown): academyId is string =>
  typeof academyId === "string" && academyId !== "" && academyId !== "0" && academyId !== "undefined";

/** 로그인 전 화면이 볼 학원: 주소의 학원, 없으면 지난번에 고른 학원(쿠키). 둘 다 없으면 "" */
export const guestAcademyId = (fromPath: unknown, fromCookie: unknown) =>
  usable(fromPath) ? fromPath : usable(fromCookie) ? fromCookie : "";

/**
 * 로그인 전 화면이 부른다. 고른 학원의 언어 설정을 읽어 둔다. 언어가 바뀌면 I18nSync가 화면을 새로 그린다.
 * @param academyId 주소의 학원. 주지 않으면 지난번에 고른 학원(쿠키), null이면 「아직 고르지 않음」(한국어).
 * @returns 언어가 정해졌는지. 입력 칸이 있는 화면은 참이 된 뒤에 칸을 그린다: 그 전에 그리면 언어가 바뀔 때 쓰던 글이 지워진다.
 */
export const useGuestLocale = (academyId?: string | null) => {
  const auth = useAuthMaybe();
  const [cookies] = useCookies(["academyId"]);
  const { AcademyAPI } = useAPIv2();
  const signedIn = Boolean(auth?.currentUser);
  const wanted = academyId === null ? "" : guestAcademyId(academyId, cookies.academyId);
  const guest = useGuestAcademy();
  const [failed, setFailed] = useState("");

  useEffect(() => {
    if (signedIn) return;
    if (!wanted) return setGuestAcademy(null);
    if (getGuestAcademy()?.academyId === wanted) return;
    let alive = true;
    AcademyAPI.RAcademy({ query: { academyId: wanted } })
      .then(({ academy }) => alive && setGuestAcademy(academy))
      .catch(() => {
        if (!alive) return;
        setGuestAcademy(null);
        setFailed(wanted);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, signedIn]);

  return signedIn || !wanted || guest?.academyId === wanted || failed === wanted;
};
