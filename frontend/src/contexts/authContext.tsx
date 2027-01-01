import Loading from "components/loading/Loading";
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
} from "react";

import _ from "lodash";
import { useCookies } from "react-cookie";

import { TCurrentUser, TCurrentRegistration, TCurrentSeason } from "types/auth";
import useAPIv2 from "hooks/useAPIv2";
import { TSchool } from "types/schools";
import { AcademyLocaleSetting } from "i18n/locale";
import { SESSION_COOKIE_OPTS, clearAuthClientCookies } from "utils/authCookies";
import {
  lastRegistrationFor,
  lastSchool,
  pickRegistration,
  rememberRegistration,
  rememberSchool,
} from "utils/lastContext";
import {
  decideResumeSessionCheck,
  isSessionAuthFailure,
  loginPathForAcademy,
} from "utils/sessionAuth";
import { loginPathWithReturn } from "utils/loginReturn";
import { installTabResumeListener } from "utils/tabResume";
import { dropOwnerlessItems, setStorageAccount } from "utils/accountStorage";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";

const AuthContext = createContext<any>(null);

export function useAuth(): {
  loading: boolean;
  setLoading: React.Dispatch<React.SetStateAction<boolean>>;
  currentUser: TCurrentUser;
  setCurrentUser: React.Dispatch<TCurrentUser>;
  currentSchool: TSchool;
  changeSchool: (to: string) => Promise<void>;
  /** 현재 학교 필드만 부분 갱신 (기능 토글 등) */
  patchCurrentSchool: (partial: Partial<TSchool>) => void;
  currentRegistration: TCurrentRegistration;
  changeRegistration: (rid: string) => void;
  reloadRegistration: () => void;
  currentSeason: TCurrentSeason;
  /** 소속 학교가 없는 계정(플랫폼 소유자 등)의 학원 언어 설정. 학교가 있으면 currentSchool.academyFeatures를 쓴다 */
  schoollessAcademy?: AcademyLocaleSetting | null;
} {
  return useContext(AuthContext);
}

/** 로그인 문맥 밖(시험·공개 화면)에서도 쓰는 부품용: 문맥이 없으면 null. */
export function useAuthMaybe(): ReturnType<typeof useAuth> | null {
  return useContext(AuthContext);
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const { UserAPI, SchoolAPI, SeasonAPI, RegistrationAPI } = useAPIv2();
  const [cookies, setCookie, removeCookie] = useCookies([
    "currentSchool",
    "currentRegistration",
  ]);
  const [current, setCurrent] = useState<{
    user: any;
    school: any;
    loading: boolean;
  }>({
    user: {},
    school: {},
    loading: true,
  });
  const [currentUser, setCurrentUser] = useState<TCurrentUser>();
  const [currentSchool, setCurrentSchool] = useState<TSchool>();
  const [currentRegistration, setCurrentRegistration] =
    useState<TCurrentRegistration>();
  const [currentSeason, setCurrentSeason] = useState<TCurrentSeason>();
  const [schoollessAcademy, setSchoollessAcademy] = useState<AcademyLocaleSetting | null>();

  const [loading, setLoading] = useState<boolean>(true);

  const userApiRef = useRef(UserAPI);
  userApiRef.current = UserAPI;
  const currentUserRef = useRef(currentUser);
  currentUserRef.current = currentUser;
  const loadingRef = useRef(loading);
  loadingRef.current = loading;
  const removeCookieRef = useRef(removeCookie);
  removeCookieRef.current = removeCookie;
  const resumeCheckInFlightRef = useRef(false);
  const lastResumeOkAtRef = useRef(0);

  async function getLoggedInUser() {
    const { user, academy } = await UserAPI.RMySelf();

    /* 브라우저에 둔 것은 이 계정의 것만 읽고 쓴다 */
    setStorageAccount(user._id);

    /* set currentUser */
    setCurrentUser({ ...user });
    setSchoollessAcademy(academy);
    document.title = user.academyName;

    /* set currentSchool: localStorage → cookie → first school */
    let schoolIdx = 0;
    const savedSchoolId = lastSchool() || cookies.currentSchool;
    if (savedSchoolId) {
      const idx = user.schools.findIndex(
        (s: { school: string }) => String(s.school) === String(savedSchoolId)
      );
      if (idx !== -1) schoolIdx = idx;
      else if (cookies.currentSchool) {
        removeCookie("currentSchool", SESSION_COOKIE_OPTS);
      }
    }

    if (user.schools.length > schoolIdx) {
      const { school, academyFeatures } = await SchoolAPI.RSchool({
        params: { _id: user.schools[schoolIdx].school },
      });
      setCurrentSchool({ ...school, school: school._id, academyFeatures });
      setCookie("currentSchool", school._id, SESSION_COOKIE_OPTS);
      rememberSchool(school._id);
      document.title = school.schoolName;

      const schoolKey = String(school._id);
      const re = user.registrations.filter(
        (r: any) => String(r.school) === schoolKey
      );

      const savedRegId =
        lastRegistrationFor(schoolKey) || cookies.currentRegistration;
      const savedReg = savedRegId
        ? re.find((r: { _id: string }) => String(r._id) === String(savedRegId))
        : undefined;
      const nextReg = savedReg ?? pickRegistration(re);

      if (nextReg) {
        setCurrentRegistration(nextReg);
        setCookie("currentRegistration", nextReg._id, SESSION_COOKIE_OPTS);
        rememberRegistration(schoolKey, nextReg._id);
        SeasonAPI.RSeason({ params: { _id: nextReg.season } }).then(
          ({ season }) => {
            setCurrentSeason(season);
          }
        );
      } else if (cookies.currentRegistration) {
        removeCookie("currentRegistration", SESSION_COOKIE_OPTS);
      }
    }
  }

  useEffect(dropOwnerlessItems, []);

  useEffect(() => {
    if (!loading) return;
    let stopped = false;
    let tries = 0;
    const attempt = () =>
      getLoggedInUser()
        .then(() => {
          lastResumeOkAtRef.current = Date.now();
          setLoading(false);
        })
        .catch((err) => {
          // 서버에 닿지 않은 것(배포 중 다시 켜짐 등)은 로그인이 풀린 것이 아니다: 잠시 뒤 다시 묻는다(#2667)
          if (!stopped && !isSessionAuthFailure(err) && tries < 5) {
            tries += 1;
            setTimeout(attempt, 1000 * 2 ** (tries - 1));
            return;
          }
          setLoading(false);
        });
    attempt();
    return () => {
      stopped = true;
    };
  }, [loading]);

  useEffect(() => {
    const resumeSession = async () => {
      const decision = decideResumeSessionCheck({
        loading: loadingRef.current,
        hasUser: Boolean(currentUserRef.current),
        pathname:
          typeof window !== "undefined" ? window.location.pathname : "",
        inFlight: resumeCheckInFlightRef.current,
        lastOkAt: lastResumeOkAtRef.current,
        now: Date.now(),
      });
      if (decision !== "check") return;

      resumeCheckInFlightRef.current = true;
      try {
        await userApiRef.current.RMySelf();
        lastResumeOkAtRef.current = Date.now();
      } catch (err) {
        if (!isSessionAuthFailure(err)) return;
        const academyId = currentUserRef.current?.academyId;
        clearAuthClientCookies(removeCookieRef.current);
        setStorageAccount(null);
        setCurrentUser(undefined);
        setCurrentSchool(undefined);
        setCurrentRegistration(undefined);
        setCurrentSeason(undefined);
        const loginPath = loginPathForAcademy(academyId);
        if (
          typeof window !== "undefined" &&
          !window.location.pathname.includes("/login")
        ) {
          window.location.replace(loginPathWithReturn(loginPath, academyId ?? "", window.location));
        }
      } finally {
        resumeCheckInFlightRef.current = false;
      }
    };

    return installTabResumeListener(() => {
      void resumeSession();
    });
  }, []);

  async function changeSchool(to: string) {
    const { school, academyFeatures } = await SchoolAPI.RSchool({
      params: { _id: to },
    });
    const schoolKey = String(school._id);
    setCurrentSchool({ ...school, school: school._id, academyFeatures });
    setCookie("currentSchool", school._id, SESSION_COOKIE_OPTS);
    rememberSchool(schoolKey);
    document.title = school.schoolName;

    if (String(currentSchool?._id) === schoolKey) {
      return;
    }

    const re =
      currentUser?.registrations.filter(
        (reg) => String(reg.school) === schoolKey
      ) ?? [];

    const savedRegId = lastRegistrationFor(schoolKey);
    const savedReg = savedRegId
      ? re.find((reg) => String(reg._id) === String(savedRegId))
      : undefined;
    const nextReg = savedReg ?? pickRegistration(re);

    if (nextReg) {
      setCookie("currentRegistration", nextReg._id, SESSION_COOKIE_OPTS);
      rememberRegistration(schoolKey, nextReg._id);
      setCurrentRegistration(nextReg);
      const { season } = await SeasonAPI.RSeason({
        params: { _id: nextReg.season },
      });
      setCurrentSeason(season);
    } else {
      removeCookie("currentRegistration", SESSION_COOKIE_OPTS);
      setCurrentRegistration(undefined);
      setCurrentSeason(undefined);
    }
  }

  // Alter가 학교 기록 양식·학교 기능을 바꾸면 들고 있는 현재 학교도 다시 읽는다. 새 기록 양식의 「열기」 바로가기가
  // 옛 목록을 봐 "접근 권한이 없습니다"로 튕겼다(#1244). 그사이 다른 학교로 바꿨으면 덮어쓰지 않는다.
  const currentSchoolId = currentSchool?._id ? String(currentSchool._id) : "";
  useEffect(() => {
    if (!currentSchoolId) return;
    const reload = () => {
      SchoolAPI.RSchool({ params: { _id: currentSchoolId } })
        .then(({ school, academyFeatures }) =>
          setCurrentSchool((prev) =>
            prev && String(prev._id) === currentSchoolId ? { ...school, school: school._id, academyFeatures } : prev
          )
        )
        .catch(() => {});
    };
    const stops = [onAlterRefresh("recordForm", reload), onAlterRefresh("school", reload)];
    return () => stops.forEach((stop) => stop());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentSchoolId]);

  function patchCurrentSchool(partial: Partial<TSchool>) {
    setCurrentSchool((prev) => (prev ? { ...prev, ...partial } : prev));
  }

  async function changeRegistration(rid: string) {
    const registration = _.find(
      currentUser?.registrations,
      (reg) => String(reg._id) === String(rid)
    );
    if (!registration) return;

    setCurrentRegistration(registration);
    setCookie("currentRegistration", registration._id, SESSION_COOKIE_OPTS);
    const schoolKey = String(
      registration.school || currentSchool?._id || ""
    );
    if (schoolKey) {
      rememberRegistration(schoolKey, registration._id);
    }

    const { season } = await SeasonAPI.RSeason({
      params: { _id: registration.season },
    });
    setCurrentSeason(season);
  }

  const reloadRegistration = async () => {
    if (currentRegistration?._id) {
      const { registration } = await RegistrationAPI.RRegistration({
        params: { _id: currentRegistration._id },
      });
      setCurrentRegistration(registration);
    }
  };

  const value = {
    loading,
    setLoading,
    currentUser,
    setCurrentUser,
    currentSchool,
    changeSchool,
    patchCurrentSchool,
    currentRegistration,
    changeRegistration,
    reloadRegistration,
    currentSeason,
    schoollessAcademy,
  };
  return (
    <AuthContext.Provider value={value}>
      {!loading ? children : <Loading height={"100vh"} />}
    </AuthContext.Provider>
  );
};
