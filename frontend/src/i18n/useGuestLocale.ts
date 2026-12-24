import { useEffect } from "react";
import { useCookies } from "react-cookie";
import { useTranslation } from "react-i18next";
import { useAuthMaybe } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { getGuestAcademy, setGuestAcademy } from "./guestAcademy";

const usable = (academyId: unknown): academyId is string =>
  typeof academyId === "string" && academyId !== "" && academyId !== "0" && academyId !== "undefined";

/**
 * 로그인 전 화면이 부른다. 고른 학원의 언어 설정을 읽어 두고, 언어가 바뀌면 화면을 다시 그린다.
 * @param academyId 주소의 학원. 주지 않으면 지난번에 고른 학원(쿠키), null이면 「아직 고르지 않음」(한국어).
 */
export const useGuestLocale = (academyId?: string | null) => {
  useTranslation();
  const auth = useAuthMaybe();
  const [cookies] = useCookies(["academyId"]);
  const { AcademyAPI } = useAPIv2();
  const signedIn = Boolean(auth?.currentUser);
  const picked = academyId === null ? "" : usable(academyId) ? academyId : cookies.academyId;
  const wanted = usable(picked) ? picked : "";

  useEffect(() => {
    if (signedIn) return;
    if (!wanted) return setGuestAcademy(null);
    if (getGuestAcademy()?.academyId === wanted) return;
    let alive = true;
    AcademyAPI.RAcademy({ query: { academyId: wanted } })
      .then(({ academy }) => alive && setGuestAcademy(academy))
      .catch(() => alive && setGuestAcademy(null));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wanted, signedIn]);
};
