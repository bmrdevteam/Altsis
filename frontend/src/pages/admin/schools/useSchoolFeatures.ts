/**
 * 학교마다 켜고 끄는 기능. 「켜고 끄기」 화면과 보드·AI·목표 화면이 같은 것을 쓴다.
 * 소유자가 아카데미에서 끈 기능은 여기서 켤 수 없다(pages/owner/academies/useAcademyFeatures.ts).
 */
import { Dispatch, SetStateAction } from "react";
import { useTranslation } from "react-i18next";
import { FeatureSwitch } from "components/featureSwitches/FeatureSwitches";
import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { invalidateGoalsCache } from "pages/goals/goalsCache";
import { TSchool } from "types/schools";

export type SchoolFeatureKey = "chat" | "board" | "ai" | "goals" | "share" | "guest" | "parents";

type SchoolFlag =
  | "chatEnabled"
  | "boardEnabled"
  | "aiEnabled"
  | "goalsEnabled"
  /** 보드 문서와 드라이브 파일의 외부 공유 링크(backend services/share) */
  | "shareEnabled"
  /** 활동을 계정 없이 내는 링크(backend services/guest) */
  | "guestSubmitEnabled"
  /** 학부모에게 수업 목록을 열지(School.parentAccess.courses) */
  | "parentCoursesEnabled";

export type SetSchool = Dispatch<SetStateAction<TSchool | undefined>>;

type Args = {
  schoolData: TSchool;
  setSchoolData: SetSchool;
  /** 기능의 화면을 여는 화살표가 있는 것 */
  onOpen?: Partial<Record<SchoolFeatureKey, () => void>>;
};

const useSchoolFeatures = ({ schoolData, setSchoolData, onOpen = {} }: Args) => {
  const { t } = useTranslation("admin");
  const { SchoolAPI } = useAPIv2();
  const { currentSchool, patchCurrentSchool } = useAuth();
  const { academyFeatures } = schoolData;

  const save = (flag: SchoolFlag) => async (next: boolean) => {
    const { features } = await SchoolAPI.USchoolFeatureFlags({
      params: { _id: schoolData._id },
      data: { [flag]: next },
    });
    const flags = {
      chatEnabled: features.chatEnabled,
      boardEnabled: features.boardEnabled,
      aiEnabled: features.aiEnabled,
      goalsEnabled: features.goalsEnabled,
      shareEnabled: features.shareEnabled === true,
      guestSubmitEnabled: features.guestSubmitEnabled === true,
      parentAccess: { courses: features.parentCoursesEnabled !== false },
    };
    setSchoolData((prev) => (prev ? { ...prev, ...flags } : prev));
    if (currentSchool?._id === schoolData._id) patchCurrentSchool(flags);
    if (flag === "goalsEnabled") invalidateGoalsCache();
  };

  /** 아카데미에서 껐으면 학교의 값과 상관없이 꺼진 것이다 */
  const byAcademy = (flag: "chatEnabled" | "boardEnabled" | "aiEnabled") =>
    academyFeatures?.[flag] === false
      ? { on: false, blocked: t("schools.feature.offByAcademy") }
      : { on: schoolData[flag] !== false };

  const features: Record<SchoolFeatureKey, FeatureSwitch> = {
    chat: {
      key: "chat",
      label: t("schools.tab.chat"),
      icon: "chat",
      tone: "blue",
      ...byAcademy("chatEnabled"),
      save: save("chatEnabled"),
    },
    board: {
      key: "board",
      label: t("schools.tab.boards"),
      icon: "dashboard",
      tone: "green",
      ...byAcademy("boardEnabled"),
      save: save("boardEnabled"),
      onOpen: onOpen.board,
    },
    ai: {
      key: "ai",
      label: t("schools.tab.ai"),
      icon: "sparkle",
      tone: "violet",
      ...byAcademy("aiEnabled"),
      save: save("aiEnabled"),
      onOpen: onOpen.ai,
    },
    goals: {
      key: "goals",
      label: t("schools.tab.goals"),
      icon: "checklist",
      tone: "orange",
      on: schoolData.goalsEnabled !== false,
      save: save("goalsEnabled"),
      onOpen: onOpen.goals,
    },
    share: {
      key: "share",
      label: t("schools.share"),
      icon: "globe",
      tone: "gray",
      on: schoolData.shareEnabled === true,
      save: save("shareEnabled"),
    },
    guest: {
      key: "guest",
      label: t("schools.guest"),
      icon: "edit",
      tone: "pink",
      on: schoolData.guestSubmitEnabled === true,
      save: save("guestSubmitEnabled"),
    },
    parents: {
      key: "parents",
      label: t("schools.parentCourses"),
      icon: "menuBook",
      tone: "teal",
      on: schoolData.parentAccess?.courses !== false,
      save: save("parentCoursesEnabled"),
    },
  };

  return features;
};

export default useSchoolFeatures;
