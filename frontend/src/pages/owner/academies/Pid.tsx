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

import { ownerTab } from "./ownerTabs";
import i18n from "i18n";
import { Trans } from "react-i18next";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

import style from "style/pages/admin/schools.module.scss";

// tab component
import Tab from "components/tab/Tab";

// tab elements
import BasicInfo from "./tab/BasicInfo/Index";
import User from "./tab/User/Index";
import School from "./tab/School/Index";
import Backup from "./tab/Backup/Index";
import Remove from "./tab/Remove/Index";
import ChatSettings from "./tab/ChatSettings/Index";
import BoardSettings from "./tab/BoardSettings/Index";
import SiteSettings from "./tab/SiteSettings/Index";
import EmailSettings from "./tab/EmailSettings/Index";
import AISettings from "./tab/AISettings/Index";
import AlterAudit from "./tab/AlterAudit/Index";
import PlansTab from "./tab/Plans/Index";

// import Setting from "./tab/Setting";
import Skeleton from "components/skeleton/Skeleton";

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

  return (
    <>
      <div className={style.section}>
        <div style={{ display: "flex", gap: "24px" }}>
          <div style={{ flex: "1 1 0" }}>
            <div className={style.title}>
              {academyData !== undefined ? (
                `${academyData.academyName}(${academyData.academyId})`
              ) : (
                <Skeleton height="22px" width="20%" />
              )}
            </div>
          </div>
        </div>

        {!isLoading ? (
          <>
            <Tab
              items={[
                ownerTab("plans", (
                  <PlansTab
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                  />
                )),
                ownerTab("academy", (
                  <BasicInfo
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                  />
                )),
                ownerTab("schools", <School />),
                ownerTab("users", <User />),
                ownerTab("chat", (
                  <ChatSettings
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                  />
                )),
                ownerTab("boards", (
                  <BoardSettings
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                  />
                )),
                ownerTab("site", (
                  <SiteSettings
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                  />
                )),
                ownerTab("email", (
                  <EmailSettings
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                  />
                )),
                ownerTab("ai", (
                  <AISettings
                    academyData={academyData}
                    setAcademyData={setAcademyData}
                    showModuleToggle={false}
                    showKeyEditor={false}
                    showExternalMcp
                  />
                )),
                ownerTab("alterAudit", (
                  <AlterAudit academyId={academyData.academyId} isOwner />
                )),
                ownerTab("backup", <Backup />),
                ownerTab("remove", <Remove academyData={academyData} />),
              ]}
            />
          </>
        ) : (
          <></>
        )}
      </div>
    </>
  );
};

export default Academy;
