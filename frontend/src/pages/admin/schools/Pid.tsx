/**
 * @file Schools Pid Page
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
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

import i18n from "i18n";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "style/pages/admin/schools.module.scss";

// components
import Tab from "components/tab/Tab";
import Skeleton from "components/skeleton/Skeleton";

// tab elements
import Dashboard from "./tab/Dashboard";
import Season from "./tab/seasons/Season";
import Archive from "./tab/archive/Index";
import User from "./tab/users/User";
import Links from "./tab/Links";
import GoalForm from "./tab/GoalForm";
import Remove from "./tab/Remove";
import Notifications from "./tab/Notifications";
import BoardManagement from "./tab/BoardManagement";
import SchoolFeatureToggle from "./tab/FeatureSettings";
import SchoolAISettings from "./tab/AISettings/Index";

import { useAuth } from "contexts/authContext";
import { useTheme } from "contexts/themeContext";
import useAPIv2 from "hooks/useAPIv2";
import { TSchool } from "types/schools";
import Loading from "components/loading/Loading";
import { TSeason } from "types/seasons";
import { isSchoolManager } from "utils/schoolManager";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import UserTextTrans from "i18n/UserTextTrans";
import DriveUsage from "./tab/DriveUsage";
import { SCHOOL_TAB_HASH } from "./schoolTabs";

type Props = {};

const CannotFindSchool = ({ schoolId }: { schoolId?: string }) => {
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
        <UserTextTrans i18n={i18n} ns="admin" i18nKey="schools.notFound" values={{ schoolId: schoolId ?? "" }} components={{ b: <strong /> }} />
        <br />
        <span
          style={{ cursor: "pointer" }}
          onClick={() => {
            navigate("../schools/list", { replace: true }); // 학교 목록의 「+ 학교 추가」로(#2567)
          }}
        >
          {i18n.t("admin:schools.addTitle")}
        </span>
      </div>
    </div>
  );
};

const School = (props: Props) => {
  const { pid } = useParams<"pid">();
  const { SchoolAPI, SeasonAPI } = useAPIv2();
  const { currentUser, currentSchool } = useAuth();
  const navigate = useAppNavigate();

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [schoolData, setSchoolData] = useState<TSchool>();
  const [seasonList, setSeasonList] = useState<TSeason[]>([]);
  const isModernStyle = useTheme().designStyle === "modern";
  const activeSeason = seasonList.find((season) => season.isActivated);
  const [isSchool, setIsSchool] = useState<boolean>(true);

  useEffect(() => {
    if (isLoading && pid) {
      if (
        currentUser.auth !== "admin" &&
        !isSchoolManager(currentUser, pid)
      ) {
        return navigate(
          isSchoolManager(currentUser, currentSchool?._id)
            ? "/admin/schools/" + currentSchool._id
            : "/"
        );
      }
      SchoolAPI.RSchool({ params: { _id: pid } })
        .then(({ school, academyFeatures }) => {
          setSchoolData({ ...school, academyFeatures });
          SeasonAPI.RSeasons({ query: { school: school._id } }).then(
            ({ seasons }) => {
              setSeasonList(seasons);
              setIsLoading(false);
            }
          );
        })
        .catch((err: any) => {
          setIsSchool(false);
        });
    }
  }, [isLoading, pid, currentSchool]);

  // Alter가 학교 기능 켜고 끄기 카드를 반영하면(refresh "school") 학교 정보를 다시 읽는다(#1260).
  useEffect(() => onAlterRefresh("school", () => {
    if (!pid) return;
    SchoolAPI.RSchool({ params: { _id: pid } })
      .then(({ school, academyFeatures }) => setSchoolData({ ...school, academyFeatures }))
      .catch(() => {});
  }), [pid]);

  // Alter가 확인 카드로 학기를 만들거나 바꾸면(refresh "season") 학기 목록을 다시 읽는다(#904).
  const schoolId = schoolData?._id;
  useEffect(() => {
    if (!schoolId) return;
    return onAlterRefresh("season", () => {
      SeasonAPI.RSeasons({ query: { school: schoolId } })
        .then(({ seasons }) => setSeasonList(seasons))
        .catch(() => {});
    });
  }, [schoolId]);

  // Alter가 기록 양식을 고치면(refresh "recordForm") 「기록」 탭을 새로 그려 목록과 휴지통을 다시 읽는다(#1159 P0-1).
  const [recordFormKey, setRecordFormKey] = useState(0);
  useEffect(() => onAlterRefresh("recordForm", () => setRecordFormKey((key) => key + 1)), []);

  if (!isSchool) {
    return <CannotFindSchool />;
  }

  /** 학원이 자료 드라이브를 켰을 때만 있는 탭 */
  const driveTabs =
    schoolData?.academyFeatures?.driveEnabled
      ? [{ key: SCHOOL_TAB_HASH.drive, label: i18n.t("admin:schools.tab.drive"), element: <DriveUsage schoolId={schoolData._id} /> }]
      : [];

  return !isLoading ? (
    <>
      <div className={style.section}>
        {isModernStyle && schoolData ? (
          <div className={style.hero}>
            <div className={style.heroEyebrow}>{i18n.t("admin:schools.manage")}</div>
            <div className={style.heroTitle}>{schoolData.schoolName}</div>
            <div className={style.heroMeta}>
              <span className={style.heroChip}>ID {schoolData.schoolId}</span>
              <span className={style.heroChip}>{i18n.t(seasonList.length === 1 ? "admin:schools.seasonCountOne" : "admin:schools.seasonCountMany", { n: seasonList.length })}</span>
              {activeSeason && (
                <span className={style.heroChip}>
                  {i18n.t("admin:schools.activeSeason", { year: activeSeason.year, term: activeSeason.term })}
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className={style.title}>
            {schoolData !== undefined ? (
              `${schoolData.schoolName} (${schoolData.schoolId})`
            ) : (
              <Skeleton height="22px" width="20%" />
            )}
          </div>
        )}
        {schoolData && (
          <Tab
            items={
              currentUser?.auth === "admin"
                ? [
                    { key: SCHOOL_TAB_HASH.seasons, label: i18n.t("admin:schools.tab.seasons"), element: (
                      <Season
                        school={schoolData._id}
                        seasonList={seasonList}
                        setSeasonList={setSeasonList}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.records, label: i18n.t("admin:schools.tab.records"), element: <Archive key={recordFormKey} school={schoolData._id} /> },
                    { key: SCHOOL_TAB_HASH.users, label: i18n.t("admin:schools.tab.users"), element: <User schoolData={schoolData} /> },
                    { key: SCHOOL_TAB_HASH.parents, label: i18n.t("admin:schools.tab.parents"), element: (
                      <SchoolFeatureToggle
                        featureKey="parentCoursesEnabled"
                        label={i18n.t("admin:schools.parentCourses")}
                        description={i18n.t("admin:schools.parentCoursesDesc")}
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.notifications, label: i18n.t("admin:schools.tab.notifications"), element: (
                      <Notifications
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ) },
                    ...(schoolData.academyFeatures?.chatEnabled !== false
                      ? [
                          { key: SCHOOL_TAB_HASH.chat, label: i18n.t("admin:schools.tab.chat"), element: (
                            <SchoolFeatureToggle
                              featureKey="chatEnabled"
                              label={i18n.t("admin:schools.chatOn")}
                              description={i18n.t("admin:schools.chatOnDesc")}
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ) },
                        ]
                      : []),
                    ...(schoolData.academyFeatures?.boardEnabled !== false
                      ? [
                          { key: SCHOOL_TAB_HASH.boards, label: i18n.t("admin:schools.tab.boards"), element: (
                            <BoardManagement
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ) },
                        ]
                      : []),
                    ...(schoolData.academyFeatures?.aiEnabled !== false
                      ? [
                          { key: SCHOOL_TAB_HASH.ai, label: i18n.t("admin:schools.tab.ai"), element: (
                            <SchoolAISettings
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                              seasonList={seasonList}
                            />
                          ) },
                        ]
                      : []),
                    ...driveTabs,
                    { key: SCHOOL_TAB_HASH.links, label: i18n.t("admin:schools.tab.links"), element: (
                      <Links
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.goals, label: i18n.t("admin:schools.tab.goals"), element: (
                      <GoalForm
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                        seasonList={seasonList}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.dashboard, label: i18n.t("admin:schools.tab.dashboard"), element: (
                      <Dashboard schoolId={schoolData._id} />
                    ) },
                    { key: SCHOOL_TAB_HASH.remove, label: i18n.t("admin:schools.tab.remove"), element: <Remove schoolData={schoolData} /> },
                  ]
                : [
                    { key: SCHOOL_TAB_HASH.seasons, label: i18n.t("admin:schools.tab.seasons"), element: (
                      <Season
                        school={schoolData._id}
                        seasonList={seasonList}
                        setSeasonList={setSeasonList}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.records, label: i18n.t("admin:schools.tab.records"), element: <Archive key={recordFormKey} school={schoolData._id} /> },
                    { key: SCHOOL_TAB_HASH.users, label: i18n.t("admin:schools.tab.users"), element: <User schoolData={schoolData} /> },
                    { key: SCHOOL_TAB_HASH.parents, label: i18n.t("admin:schools.tab.parents"), element: (
                      <SchoolFeatureToggle
                        featureKey="parentCoursesEnabled"
                        label={i18n.t("admin:schools.parentCourses")}
                        description={i18n.t("admin:schools.parentCoursesDesc")}
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.notifications, label: i18n.t("admin:schools.tab.notifications"), element: (
                      <Notifications
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ) },
                    ...(schoolData.academyFeatures?.chatEnabled !== false
                      ? [
                          { key: SCHOOL_TAB_HASH.chat, label: i18n.t("admin:schools.tab.chat"), element: (
                            <SchoolFeatureToggle
                              featureKey="chatEnabled"
                              label={i18n.t("admin:schools.chatOn")}
                              description={i18n.t("admin:schools.chatOnDesc")}
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ) },
                        ]
                      : []),
                    ...(schoolData.academyFeatures?.boardEnabled !== false
                      ? [
                          { key: SCHOOL_TAB_HASH.boards, label: i18n.t("admin:schools.tab.boards"), element: (
                            <BoardManagement
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ) },
                        ]
                      : []),
                    ...(schoolData.academyFeatures?.aiEnabled !== false
                      ? [
                          { key: SCHOOL_TAB_HASH.ai, label: i18n.t("admin:schools.tab.ai"), element: (
                            <SchoolAISettings
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                              seasonList={seasonList}
                            />
                          ) },
                        ]
                      : []),
                    ...driveTabs,
                    { key: SCHOOL_TAB_HASH.links, label: i18n.t("admin:schools.tab.links"), element: (
                      <Links
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.goals, label: i18n.t("admin:schools.tab.goals"), element: (
                      <GoalForm
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                        seasonList={seasonList}
                      />
                    ) },
                    { key: SCHOOL_TAB_HASH.dashboard, label: i18n.t("admin:schools.tab.dashboard"), element: (
                      <Dashboard schoolId={schoolData._id} />
                    ) },
                  ]
            }
          />
        )}
      </div>
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default School;
