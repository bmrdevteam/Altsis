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
        학교<strong>{schoolId}</strong>
        를 찾을 수 없습니다 <br />
        <span
          style={{ cursor: "pointer" }}
          onClick={() => {
            navigate("../schools/list", { replace: true }); // 학교 목록의 「+ 학교 추가」로(#2567)
          }}
        >
          학교 추가하기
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

  return !isLoading ? (
    <>
      <div className={style.section}>
        {isModernStyle && schoolData ? (
          <div className={style.hero}>
            <div className={style.heroEyebrow}>학교 관리</div>
            <div className={style.heroTitle}>{schoolData.schoolName}</div>
            <div className={style.heroMeta}>
              <span className={style.heroChip}>ID {schoolData.schoolId}</span>
              <span className={style.heroChip}>학기 {seasonList.length}개</span>
              {activeSeason && (
                <span className={style.heroChip}>
                  활성 학기 {activeSeason.year} {activeSeason.term}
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
                ? {
                    학기: (
                      <Season
                        school={schoolData._id}
                        seasonList={seasonList}
                        setSeasonList={setSeasonList}
                      />
                    ),
                    기록: <Archive key={recordFormKey} school={schoolData._id} />,
                    사용자: <User schoolData={schoolData} />,
                    학부모: (
                      <SchoolFeatureToggle
                        featureKey="parentCoursesEnabled"
                        label="수업 목록"
                        description="학부모에게 수업 목록을 엽니다."
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ),
                    알림: (
                      <Notifications
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ),
                    ...(schoolData.academyFeatures?.chatEnabled !== false
                      ? {
                          채팅: (
                            <SchoolFeatureToggle
                              featureKey="chatEnabled"
                              label="채팅 기능 활성화"
                              description="이 학교에서 실시간 채팅 기능을 활성화합니다."
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ),
                        }
                      : {}),
                    ...(schoolData.academyFeatures?.boardEnabled !== false
                      ? {
                          보드: (
                            <BoardManagement
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ),
                        }
                      : {}),
                    ...(schoolData.academyFeatures?.aiEnabled !== false
                      ? {
                          AI: (
                            <SchoolAISettings
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                              seasonList={seasonList}
                            />
                          ),
                        }
                      : {}),
                    링크: (
                      <Links
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ),
                    목표: (
                      <GoalForm
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                        seasonList={seasonList}
                      />
                    ),
                    대시보드: (
                      <Dashboard schoolId={schoolData._id} />
                    ),
                    삭제: <Remove schoolData={schoolData} />,
                  }
                : {
                    학기: (
                      <Season
                        school={schoolData._id}
                        seasonList={seasonList}
                        setSeasonList={setSeasonList}
                      />
                    ),
                    기록: <Archive key={recordFormKey} school={schoolData._id} />,
                    사용자: <User schoolData={schoolData} />,
                    학부모: (
                      <SchoolFeatureToggle
                        featureKey="parentCoursesEnabled"
                        label="수업 목록"
                        description="학부모에게 수업 목록을 엽니다."
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ),
                    알림: (
                      <Notifications
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ),
                    ...(schoolData.academyFeatures?.chatEnabled !== false
                      ? {
                          채팅: (
                            <SchoolFeatureToggle
                              featureKey="chatEnabled"
                              label="채팅 기능 활성화"
                              description="이 학교에서 실시간 채팅 기능을 활성화합니다."
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ),
                        }
                      : {}),
                    ...(schoolData.academyFeatures?.boardEnabled !== false
                      ? {
                          보드: (
                            <BoardManagement
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                            />
                          ),
                        }
                      : {}),
                    ...(schoolData.academyFeatures?.aiEnabled !== false
                      ? {
                          AI: (
                            <SchoolAISettings
                              schoolData={schoolData}
                              setSchoolData={setSchoolData}
                              seasonList={seasonList}
                            />
                          ),
                        }
                      : {}),
                    링크: (
                      <Links
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                      />
                    ),
                    목표: (
                      <GoalForm
                        schoolData={schoolData}
                        setSchoolData={setSchoolData}
                        seasonList={seasonList}
                      />
                    ),
                    대시보드: (
                      <Dashboard schoolId={schoolData._id} />
                    ),
                  }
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
