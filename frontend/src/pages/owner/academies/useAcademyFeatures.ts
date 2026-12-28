/**
 * 소유자가 아카데미마다 켜고 끄는 기능. 「켜고 끄기」 화면과 보드·AI 화면이 같은 것을 쓴다.
 * 학교마다 켜고 끄는 것은 관리자의 몫이다(pages/admin/schools/useSchoolFeatures.ts).
 */
import { useTranslation } from "react-i18next";
import { FeatureSwitch } from "components/featureSwitches/FeatureSwitches";
import useAPIv2 from "hooks/useAPIv2";
import useDatabase from "hooks/useDatabase";

export type AcademyFeatureKey = "chat" | "board" | "drive" | "site" | "email" | "ai";

type Args = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
  /** 기능의 화면을 여는 화살표가 있는 것 */
  onOpen?: Partial<Record<AcademyFeatureKey, () => void>>;
};

const useAcademyFeatures = ({ academyData, setAcademyData, onOpen = {} }: Args) => {
  const { t } = useTranslation("owner");
  const { AcademyAPI } = useAPIv2();
  const database = useDatabase();
  const params = { academyId: academyData.academyId as string };

  /** 파일을 쓰는 기능은 SHIFT가 꺼져 있으면 켤 수 없다(서버도 막는다) */
  const needShift =
    academyData.plans?.shift?.enabled === false ? t("feature.needShift") : undefined;
  const save = (request: (next: boolean) => Promise<{ academy: any }>) => async (next: boolean) =>
    setAcademyData((await request(next)).academy);

  const features: Record<AcademyFeatureKey, FeatureSwitch> = {
    chat: {
      key: "chat",
      label: t("feature.chat"),
      icon: "chat",
      tone: "blue",
      on: academyData.chatEnabled === true,
      blocked: needShift,
      save: save((chatEnabled) => AcademyAPI.UAcademyChatEnabled({ params, data: { chatEnabled } })),
    },
    board: {
      key: "board",
      label: t("feature.board"),
      icon: "dashboard",
      tone: "green",
      on: academyData.boardEnabled !== false,
      blocked: needShift,
      save: save((boardEnabled) => AcademyAPI.UAcademyBoardEnabled({ params, data: { boardEnabled } })),
      onOpen: onOpen.board,
    },
    drive: {
      key: "drive",
      label: t("feature.drive"),
      icon: "folder",
      tone: "orange",
      on: academyData.driveEnabled === true,
      blocked: needShift,
      save: save((driveEnabled) =>
        database.U({ location: `academies/${params.academyId}/drive`, data: { driveEnabled } })
      ),
    },
    site: {
      key: "site",
      label: t("feature.site"),
      icon: "globe",
      tone: "blue",
      on: academyData.sitePublishEnabled === true,
      blocked: needShift,
      // 서버가 공개를 함께 내리므로 다시 켜도 공개로 돌아오지 않는다
      confirmOff: t("feature.siteConfirmOff"),
      save: save((sitePublishEnabled) =>
        AcademyAPI.UAcademySitePublishEnabled({ params, data: { sitePublishEnabled } })
      ),
    },
    email: {
      key: "email",
      label: t("feature.email"),
      icon: "send",
      tone: "orange",
      on: academyData.emailNotifyEnabled === true,
      save: save((emailNotifyEnabled) =>
        AcademyAPI.UAcademyEmailNotifyEnabled({ params, data: { emailNotifyEnabled } })
      ),
    },
    ai: {
      key: "ai",
      label: t("feature.ai"),
      icon: "sparkle",
      tone: "violet",
      on: academyData.aiEnabled === true,
      save: save((aiEnabled) => AcademyAPI.UAcademyAiEnabled({ params, data: { aiEnabled } })),
      onOpen: onOpen.ai,
    },
  };

  return features;
};

export default useAcademyFeatures;
