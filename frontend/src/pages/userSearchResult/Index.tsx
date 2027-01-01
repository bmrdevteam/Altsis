import i18n from "i18n";
/**
 * @file User search result page
 *
 * @author yeonwu <yeonwu319@gmail.com>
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

import { useAuth } from "contexts/authContext";
import { useEffect, useMemo, useState } from "react";
import { Navigate, useLocation, useParams } from "react-router-dom";
import _ from "lodash";

import Tab from "components/tab/Tab";
import ScheduleTab from "./tab/ScheduleTab";
import CoursesTab from "./tab/CoursesTab";
import UserInfo from "./UserInfo";

import style from "style/pages/userSearchResult/userSearchResult.module.scss";
import useAPIv2 from "hooks/useAPIv2";
import { useAppPrefix } from "hooks/useAppPrefix";
import { myInfoPath } from "utils/myInfoPath";
import { parentCoursesOpen } from "utils/parentCourses";
import { TRegistration } from "types/registrations";
import useRegisterAlterUserSearch from "hooks/useRegisterAlterUserSearch";
import { TabItem } from "components/tab/tabItems";
import {
  USER_SEARCH_TAB,
  USER_SEARCH_TAB_KO_NAME,
  USER_SEARCH_TAB_LABEL_KEY,
  TUserSearchTab,
  userSearchTabOfHash,
} from "./userSearchTabs";

type Props = {};

type TUser = TRegistration & { profile?: string };

type TCourseLists = {
  enrolled: any[];
  created: any[];
  mentoring: any[];
};

const UserSearchResult = (props: Props) => {
  const { currentUser, currentRegistration, currentSchool } = useAuth();
  const prefix = useAppPrefix();
  const { UserAPI, RegistrationAPI, SyllabusAPI, EnrollmentAPI } = useAPIv2();
  const location = useLocation();

  const params = useParams();
  const uid = params?.uid;
  const seasonId = currentRegistration?.season
    ? String(currentRegistration.season)
    : "";

  // 교사의 평가 입력 수는 수강 목록이 아니라 평가 조회에서 읽는다(수강 목록은 평가를 싣지 않는다).
  const evaluationSchoolId =
    currentRegistration?.role === "teacher" && currentRegistration.school
      ? String(currentRegistration.school)
      : "";

  const [user, setUser] = useState<TUser>();
  const [userLoading, setUserLoading] = useState(true);
  const [courseLists, setCourseLists] = useState<TCourseLists>({
    enrolled: [],
    created: [],
    mentoring: [],
  });
  const [coursesLoaded, setCoursesLoaded] = useState(false);

  const userId = user?._id != null ? String(user._id) : "";

  // Find match registration
  useEffect(() => {
    if (!seasonId || !uid) {
      setUser(undefined);
      setUserLoading(false);
      return;
    }

    let cancelled = false;
    setUserLoading(true);
    setUser(undefined);
    setCoursesLoaded(false);
    setCourseLists({ enrolled: [], created: [], mentoring: [] });

    (async () => {
      try {
        const { registrations: rawRegistrations } =
          await RegistrationAPI.RRegistrations({
            query: {
              season: seasonId,
              user: uid,
            },
          });
        const { profile } = await UserAPI.RUserProfile({
          params: { _id: uid },
        });
        if (!rawRegistrations.length) {
          throw new Error("No such user");
        }
        if (cancelled) return;
        setUser({
          ...rawRegistrations[0],
          _id: String(rawRegistrations[0].user),
          profile,
        });
      } catch {
        if (!cancelled) setUser(undefined);
      } finally {
        if (!cancelled) setUserLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [seasonId, uid]);

  // Course counts for conditional tabs
  useEffect(() => {
    if (!seasonId || !userId) return;

    let cancelled = false;
    setCoursesLoaded(false);

    (async () => {
      try {
        const [
          { enrollments: enrolled, syllabuses: syllabusesEnrolled },
          { syllabuses: created },
          { syllabuses: mentoring },
          { enrollments: evaluated },
        ] = await Promise.all([
          SyllabusAPI.RSyllabuses({
            query: { season: seasonId, student: userId },
          }),
          SyllabusAPI.RSyllabuses({
            query: { season: seasonId, user: userId },
          }),
          SyllabusAPI.RSyllabuses({
            query: { season: seasonId, teacher: userId },
          }),
          evaluationSchoolId
            ? EnrollmentAPI.REnrollmentsWithEvaluation({
                query: { school: evaluationSchoolId, student: userId },
              })
            : { enrollments: [] },
        ]);

        const evaluationById = _.keyBy(evaluated, "_id");
        const enrolledList = (enrolled ?? []).map((item: any) => ({
          ...item,
          evaluation: evaluationById[item._id]?.evaluation,
        }));
        for (const syllabus of syllabusesEnrolled ?? []) {
          const idx = _.findIndex(enrolledList, { syllabus: syllabus._id });
          if (idx !== -1) {
            enrolledList[idx].count = syllabus.count;
            enrolledList[idx]._id = syllabus._id;
          }
        }

        if (cancelled) return;
        setCourseLists({
          enrolled: enrolledList,
          created: created ?? [],
          mentoring: mentoring ?? [],
        });
      } catch {
        if (!cancelled) {
          setCourseLists({ enrolled: [], created: [], mentoring: [] });
        }
      } finally {
        if (!cancelled) setCoursesLoaded(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [seasonId, userId, evaluationSchoolId]);

  const tabItems = useMemo(() => {
    if (!currentRegistration?.role || !user) return null;

    const courseProps = {
      user,
      enrolledCourseList: courseLists.enrolled,
      createdCourseList: courseLists.created,
      mentoringCourseList: courseLists.mentoring,
    };

    const wrap = (panel: JSX.Element) => (
      <div className={style.tab_panel}>{panel}</div>
    );

    // 키는 주소·비교용(userSearchTabs.ts), 이름은 사전에서. legacy는 예전 주소의 해시 이름.
    const tabItem = (key: TUserSearchTab, panel: JSX.Element): TabItem => ({
      key,
      label: i18n.t(USER_SEARCH_TAB_LABEL_KEY[key]),
      element: wrap(panel),
      legacy: [USER_SEARCH_TAB_KO_NAME[key]],
    });

    const items: TabItem[] = [
      tabItem(USER_SEARCH_TAB.schedule, <ScheduleTab user={user} />),
    ];
    // 학교가 학부모에게 수업을 닫아 두었으면 자녀의 수업을 읽지 못하니 빈 시간표를 보이지 않는다.
    if (currentRegistration.role !== "parent" || parentCoursesOpen(currentSchool)) {
      items.push(tabItem(USER_SEARCH_TAB.timetable, <CoursesTab {...courseProps} view="timeTable" />));
    }

    if (coursesLoaded) {
      if (courseLists.enrolled.length > 0) {
        items.push(
          tabItem(USER_SEARCH_TAB.enrolled, <CoursesTab {...courseProps} view="enrollments" />)
        );
      }
      if (courseLists.created.length > 0) {
        items.push(
          tabItem(USER_SEARCH_TAB.created, <CoursesTab {...courseProps} view="myDesgins" />)
        );
      }
      if (courseLists.mentoring.length > 0) {
        items.push(
          tabItem(USER_SEARCH_TAB.mentoring, <CoursesTab {...courseProps} view="mentoring" />)
        );
      }
    }

    return items;
  }, [
    currentRegistration?.role,
    currentSchool,
    user,
    coursesLoaded,
    courseLists.enrolled,
    courseLists.created,
    courseLists.mentoring,
  ]);

  const activeTab = useMemo(() => userSearchTabOfHash(location.hash), [location.hash]);

  const seasonLabel =
    currentRegistration?.year && currentRegistration?.term
      ? `${currentRegistration.year} ${currentRegistration.term}`
      : "";

  const coursesForAlter = useMemo(() => {
    if (activeTab === USER_SEARCH_TAB.mentoring) return courseLists.mentoring;
    if (activeTab === USER_SEARCH_TAB.created) return courseLists.created;
    // 시간표·수강 현황·기본: 수강 목록(시간표 근거)
    return courseLists.enrolled;
  }, [activeTab, courseLists]);

  useRegisterAlterUserSearch({
    enabled:
      !!user &&
      activeTab !== USER_SEARCH_TAB.schedule &&
      (coursesLoaded || activeTab === USER_SEARCH_TAB.timetable),
    // Alter가 읽는 이름은 화면 언어와 무관하게 한국어
    tabLabel: USER_SEARCH_TAB_KO_NAME[activeTab],
    seasonLabel,
    user: user
      ? {
          userName: user.userName,
          userId: user.userId,
          role: user.role,
          schoolName: (user as { schoolName?: string }).schoolName,
          teacherName: user.teacherName,
          grade: user.grade,
        }
      : null,
    getCourses: () => coursesForAlter,
    includeTimetableSlots: activeTab === USER_SEARCH_TAB.timetable,
  });

  // 내 화면인데 등록한 학기가 없으면 여기 보일 것이 없다
  if (uid === currentUser?._id && !currentRegistration) {
    return <Navigate to={`${prefix}${myInfoPath(currentUser._id, currentRegistration)}`} replace />;
  }

  return (
    <>
      <div className={style.section}>
        <div className={style.container}>
          {userLoading ? (
            <div className={style.user_not_found_msg}>{i18n.t("pages:userSearchResult.loading")}</div>
          ) : !user || !tabItems ? (
            <div className={style.user_not_found_msg}>
              {i18n.t("pages:userSearchResult.notFound")}
            </div>
          ) : (
            <Tab
              key={`${userId}|${tabItems.map((item) => item.key).join("|")}`}
              headerStart={<UserInfo user={user} />}
              align="flex-end"
              items={tabItems}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default UserSearchResult;
