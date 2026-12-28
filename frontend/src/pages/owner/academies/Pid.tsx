/**
 * @file Academy Page
 *
 * @author jessie129j <jessie129j@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 *
 * -------------------------------------------------------
 *
 * IN MAINTENANCE
 *
 * -------------------------------------------------------
 *
 * IN DEVELOPMENT
 *
 * -------------------------------------------------------
 *
 * DEPRECATED
 *
 * -------------------------------------------------------
 *
 * NOTES
 *
 * @version 1.0
 *
 */

import { OwnerTabKey, ownerTab } from "./ownerTabs";
import i18n from "i18n";
import { Trans } from "react-i18next";
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import FeatureSwitches from "components/featureSwitches/FeatureSwitches";
import Loading from "components/loading/Loading";
import { Tone } from "components/panel/Panel";
import SideMenu, { SideMenuGroup, SideMenuItem, useOpenMenuItem } from "components/sideMenu/SideMenu";
import AcademyMark from "./AcademyMark";
import useAcademyFeatures from "./useAcademyFeatures";

// tab elements
import BasicInfo from "./tab/BasicInfo/Index";
import User from "./tab/User/Index";
import School from "./tab/School/Index";
import Backup from "./tab/Backup/Index";
import Remove from "./tab/Remove/Index";
import BoardSettings from "./tab/BoardSettings/Index";
import AISettings from "./tab/AISettings/Index";
import AlterAudit from "./tab/AlterAudit/Index";
import PlansTab from "./tab/Plans/Index";

type Props = {};

const CannotFindAcademy = ({ schoolId }: { schoolId?: string }) => {
  const navigate = useAppNavigate();
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        height: "100%",
      }}
    >
      <div style={{ textAlign: "center" }}>
        <Trans i18n={i18n} ns="owner" i18nKey="notFound.text" values={{ id: schoolId ?? "" }} components={{ b: <strong />, br: <br /> }} />
        <span
          style={{ cursor: "pointer" }}
          onClick={() => {
            navigate("/owner/academies", { replace: true });
          }}
        >
          {i18n.t("owner:notFound.back")}
        </span>
      </div>
    </div>
  );
};

const Academy = (props: Props) => {
  const { pid } = useParams<"pid">();
  const { AcademyAPI } = useAPIv2();

  const [isLoading, setIsLoading] = useState<boolean>(true);

  const [isAcademy, setIsAcademy] = useState<boolean>(true);
  const [academyData, setAcademyData] = useState<any>();

  useEffect(() => {
    if (isLoading && pid) {
      AcademyAPI.RAcademy({ query: { academyId: pid } })
        .then(({ academy }) => {
          setAcademyData(academy);
          setIsLoading(false);
        })
        .catch((err: any) => {
          ALERT_ERROR(err);
          setIsAcademy(false);
        });
    }
  }, [isLoading]);

  if (!isAcademy) {
    return <CannotFindAcademy />;
  }

  if (isLoading || !academyData) return <Loading height={"calc(100vh - 55px)"} />;
  return <AcademyMenu academyData={academyData} setAcademyData={setAcademyData} />;
};

/** 메뉴의 항목 하나. 이름과 예전 주소는 ownerTabs가 정한다 */
const menuItem = (key: OwnerTabKey, icon: string, tone: Tone, element: React.ReactNode): SideMenuItem => ({
  ...ownerTab(key, element),
  icon,
  tone,
});

const AcademyMenu = ({ academyData, setAcademyData }: { academyData: any; setAcademyData: React.Dispatch<any> }) => {
  const navigate = useAppNavigate();
  const open = useOpenMenuItem();
  const props = { academyData, setAcademyData };
  const { chat, board, drive, site, email, ai } = useAcademyFeatures({
    ...props,
    onOpen: { board: () => open("boards"), ai: () => open("ai") },
  });
  const switches = <FeatureSwitches features={[chat, board, drive, site, email, ai]} />;

  const groups: SideMenuGroup[] = [
    {
      key: "school",
      label: i18n.t("owner:menu.school"),
      items: [
        menuItem("schools", "school", "blue", <School />),
        menuItem("users", "users", "blue", <User />),
      ],
    },
    {
      key: "features",
      label: i18n.t("owner:menu.features"),
      items: [
        menuItem("features", "checkCircle", "violet", switches),
        menuItem("boards", "dashboard", "green", <BoardSettings {...props} />),
        menuItem("ai", "sparkle", "violet", (
          <>
            <FeatureSwitches features={[{ ...ai, onOpen: undefined }]} />
            <AISettings {...props} showKeyEditor={false} showExternalMcp />
          </>
        )),
      ],
      inline: { covers: ["features", "boards", "ai"], element: switches },
    },
    {
      key: "usage",
      label: i18n.t("owner:menu.usage"),
      items: [
        menuItem("plans", "analyze", "green", <PlansTab {...props} />),
        menuItem("alterAudit", "search", "gray", <AlterAudit academyId={academyData.academyId} isOwner />),
      ],
    },
    {
      key: "manage",
      label: i18n.t("owner:menu.manage"),
      items: [
        menuItem("academy", "description", "gray", <BasicInfo {...props} />),
        menuItem("backup", "save", "gray", <Backup />),
        menuItem("remove", "trash", "red", <Remove academyData={academyData} />),
      ],
    },
  ];

  return (
    <SideMenu
      mark={<AcademyMark academy={academyData} />}
      title={academyData.academyName}
      onHome={() => navigate("/owner/academies")}
      groups={groups}
    />
  );
};

export default Academy;
