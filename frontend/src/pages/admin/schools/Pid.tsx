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
import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";

// components
import FeatureSwitches from "components/featureSwitches/FeatureSwitches";
import { Tone } from "components/panel/Panel";
import SideMenu, { SideMenuGroup, SideMenuItem, useOpenMenuItem } from "components/sideMenu/SideMenu";
import SchoolMark from "components/schoolMark/SchoolMark";

// tab elements
import Dashboard from "./tab/Dashboard";
import Season from "./tab/seasons/Season";
import Archive from "./tab/archive/Index";
import User from "./tab/users/User";
import Links from "./tab/Links";
import Logo from "./tab/Logo";
import GoalForm from "./tab/GoalForm";
import Remove from "./tab/Remove";
import Notifications from "./tab/Notifications";
import BoardManagement from "./tab/BoardManagement";
import SchoolAISettings from "./tab/AISettings/Index";

import { useAuth } from "contexts/authContext";
import useAPIv2 from "hooks/useAPIv2";
import { TSchool } from "types/schools";
import Loading from "components/loading/Loading";
import { TSeason } from "types/seasons";
import { pickRegistration } from "utils/lastContext";
import { isSchoolManager } from "utils/schoolManager";
import { onAlterRefresh } from "layout/navbar/alterUi/alterRefresh";
import UserTextTrans from "i18n/UserTextTrans";
import DriveUsage from "./tab/DriveUsage";
import { SCHOOL_FEATURES_LEGACY, SCHOOL_TAB_HASH } from "./schoolTabs";
import useSchoolFeatures, { SetSchool } from "./useSchoolFeatures";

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
            : "/",
          { replace: true }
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

  if (isLoading || !schoolData) return <Loading height={"calc(100vh - 55px)"} />;

  return (
    <SchoolMenu
      schoolData={schoolData}
      setSchoolData={setSchoolData}
      seasonList={seasonList}
      setSeasonList={setSeasonList}
      recordFormKey={recordFormKey}
    />
  );
};

type MenuProps = {
  schoolData: TSchool;
  setSchoolData: SetSchool;
  seasonList: TSeason[];
  setSeasonList: React.Dispatch<React.SetStateAction<TSeason[]>>;
  recordFormKey: number;
};

const SchoolMenu = ({ schoolData, setSchoolData, seasonList, setSeasonList, recordFormKey }: MenuProps) => {
  const { currentUser, currentSeason } = useAuth();
  const navigate = useAppNavigate();
  const open = useOpenMenuItem();
  const isAdmin = currentUser?.auth === "admin";
  // 활성 학기가 둘이면 지금 쓰는 학기를, 이 학교의 것이 아니면 오늘이 든 학기를 적는다
  const activeSeasons = seasonList.filter((season) => season.isActivated);
  const activeSeason = activeSeasons.find(({ _id }) => _id === currentSeason?._id) ?? pickRegistration(activeSeasons);
  const academy = schoolData.academyFeatures;
  const boardsOpen = academy?.boardEnabled !== false;
  const aiOpen = academy?.aiEnabled !== false;
  const props = { schoolData, setSchoolData };

  const { chat, board, ai, goals, share, guest, parents } = useSchoolFeatures({
    ...props,
    onOpen: {
      board: boardsOpen ? () => open(SCHOOL_TAB_HASH.boards) : undefined,
      ai: aiOpen ? () => open(SCHOOL_TAB_HASH.ai) : undefined,
      goals: () => open(SCHOOL_TAB_HASH.goals),
    },
  });
  const switches = <FeatureSwitches features={[chat, board, ai, goals, share, parents, guest]} />;

  const item = (
    key: keyof typeof SCHOOL_TAB_HASH,
    icon: string,
    tone: Tone,
    element: React.ReactNode,
    more?: Partial<SideMenuItem>
  ): SideMenuItem => ({
    key: SCHOOL_TAB_HASH[key],
    label: i18n.t(`admin:schools.tab.${key}` as const),
    icon,
    tone,
    element,
    ...more,
  });

  const groups: SideMenuGroup[] = [
    {
      key: "school",
      label: i18n.t("admin:schools.menu.school"),
      items: [
        item("seasons", "eventCalendar", "blue", (
          <Season school={schoolData._id} seasonList={seasonList} setSeasonList={setSeasonList} />
        ), { count: seasonList.length }),
        item("records", "editNote", "green", <Archive key={recordFormKey} school={schoolData._id} />),
        item("users", "users", "teal", <User schoolData={schoolData} />),
        item("links", "link", "gray", <Links {...props} />),
        item("logo", "image", "orange", <Logo {...props} />),
      ],
    },
    {
      key: "features",
      label: i18n.t("admin:schools.menu.features"),
      items: [
        item("features", "checkCircle", "gray", switches, { legacy: SCHOOL_FEATURES_LEGACY }),
        ...(boardsOpen ? [item("boards", "dashboard", "green", <BoardManagement {...props} />)] : []),
        ...(aiOpen ? [item("ai", "sparkle", "violet", <SchoolAISettings {...props} seasonList={seasonList} />)] : []),
        item("goals", "checklist", "orange", <GoalForm {...props} seasonList={seasonList} />),
        item("notifications", "notification", "pink", <Notifications {...props} />),
      ],
      inline: {
        covers: [SCHOOL_TAB_HASH.features, SCHOOL_TAB_HASH.boards, SCHOOL_TAB_HASH.ai, SCHOOL_TAB_HASH.goals],
        element: switches,
      },
    },
    {
      key: "usage",
      label: i18n.t("admin:schools.menu.usage"),
      items: [
        item("dashboard", "chart", "green", <Dashboard schoolId={schoolData._id} />),
        // 학원이 자료 드라이브를 켰을 때만 있다
        ...(academy?.driveEnabled ? [item("drive", "folder", "orange", <DriveUsage schoolId={schoolData._id} />)] : []),
      ],
    },
    ...(isAdmin
      ? [
          {
            key: "manage",
            label: i18n.t("admin:schools.menu.manage"),
            items: [item("remove", "trash", "red", <Remove schoolData={schoolData} />)],
          },
        ]
      : []),
  ];

  return (
    <SideMenu
      mark={<SchoolMark school={schoolData} />}
      title={schoolData.schoolName}
      subtitle={activeSeason && `${activeSeason.year} ${activeSeason.term}`}
      onHome={isAdmin ? () => navigate("/admin/schools/list") : undefined}
      groups={groups}
    />
  );
};

export default School;
