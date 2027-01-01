import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import RouteErrorBoundary from "components/errorBoundary/RouteErrorBoundary";

//owner pages
import Academies from "../pages/owner/academies/Index";
import Academy from "../pages/owner/academies/Pid";
import AcademySchool from "../pages/owner/academies/School";
import OwnerUsage from "../pages/owner/usage/Index";
import OwnerTemplates from "../pages/owner/templates/Index";
import OwnerKeys from "../pages/owner/keys/Index";
import PlatformSettings from "../pages/owner/platform/Index";

//admin pages
import Users from "../pages/admin/users/Index";
import Schools from "../pages/admin/schools/Index";
import School from "../pages/admin/schools/Pid";
import Backup from "../pages/admin/Backup";
import AdminEmail from "../pages/admin/email/Index";
import AdminPlans from "../pages/admin/plans/Index";

//dev pages
import Test from "../pages/dev/Test";
import E from "../pages/dev/E";
import AlterEval from "../pages/dev/AlterEval";

// basic pages
import Home from "../pages/index/Home";
import Login from "../pages/login/Login";
import ResetPassword from "pages/login/ResetPassword";
import Register from "../pages/Register";

// course pages
import Course from "pages/courses/Index";
import CourseDesign from "../pages/courses/Design";
import CourseEnroll from "../pages/courses/Enroll";
import CourseEnrollStatus from "../pages/courses/EnrollStatus";
import CourseList from "pages/courses/List";
import CourseCreatedPid from "pages/courses/tab/Created/Index";
import CourseMentoringPid from "pages/courses/tab/Mentoring/Index";
import CourseEnrollmentPid from "pages/courses/tab/Enrolled/Index";
import CourseEditPid from "pages/courses/view/Edit/Index";

// notification pages
import Notifications from "pages/notifications/Index";

// board pages
import Boards from "pages/boards/Index";
import BoardPid from "pages/boards/BoardPid";
import PostPid from "pages/boards/PostPid";
import PostWrite from "pages/boards/PostWrite";

//error pages
import Http404 from "../pages/error/404";

// search result pages
import UserSearchResult from "pages/userSearchResult/Index";

//components
import Sidebar from "../layout/sidebar/Sidebar";
import Navbar from "layout/navbar/Navbar";
import { AlterProvider } from "contexts/alterContext";
import I18nSync from "i18n/I18nSync";

//hooks
import { useAuth } from "../contexts/authContext";
import { homeSchoolId } from "utils/lastContext";
import { hasAnySchoolManagerRole } from "utils/schoolManager";

import Settings from "../pages/settings/Index";
import RedirectToAppSettings from "../pages/app/RedirectToSettings";
import GoalsDashboard from "pages/goals/Index";
import Forms from "../pages/admin/forms/Index";
import Form from "../pages/admin/forms/Pid";
import Archive from "pages/archive/Index";
import ArchiveField from "pages/archive/Pid";
import ArchiveViewer from "pages/archiveViewer/Index";
import ArchiveViwerField from "pages/archiveViewer/Pid";
import ChildArchive from "pages/archiveViewer/ChildArchive";
import Docs from "pages/docs/Index";
import AlterLibrary from "pages/alterLibrary/Index";
import GuidePlace from "pages/altsis/GuidePlace";
import StylePreview from "pages/stylePreview/StylePreview";
import AcademySite from "pages/share/AcademySite";
import SharedDocument from "pages/share/SharedDocument";
import GuestForm from "pages/guest/GuestForm";
import GuestReceipt from "pages/guest/GuestReceipt";
import SharedSite from "pages/share/SharedSite";
import PublicAltApp from "pages/boards/altBoard/altApp/PublicAltApp";
import SharedAlterApp from "pages/alterApps/SharedAlterApp";
import ChooseAcademy from "pages/login/ChooseAcademy";
import Dev from "pages/dev/Index";
import Classrooms from "pages/dev/Classrooms";
import UrlContextSync from "./UrlContextSync";
import { ServerThemeSync } from "contexts/useServerTheme";
import RequireAuth from "./RequireAuth";
import {
  AdminFallback,
  HideOnPublicApp,
  LegacyRedirect,
  SchoolOptional,
} from "./redirects";
import { OAuthConsent, OpenAlterDraft } from "pages/oauth/aiAppPages";

function RouterPage() {
  const { currentUser, currentSchool } = useAuth();

  /** Home path for authenticated users (used to redirect away from login) */
  const getHomePath = (): string => {
    if (!currentUser) return "/login";
    const schoolId = homeSchoolId(currentUser, currentSchool);
    if (schoolId) return `/${currentUser.academyId}/${schoolId}/`;
    if (hasAnySchoolManagerRole(currentUser)) return "/admin/schools/list";
    if (currentUser.auth === "owner") return "/owner/academies";
    return "/settings"; // 학교 배정 전: 여기서 다시 로그인으로 보내면 빈 화면이 된다
  };

  return (
    <div className="main" id="main">
      <ServerThemeSync />
      <BrowserRouter>
        {/* 언어가 바뀌면 I18nSync 안쪽만 새로 그린다. Alter 제공자는 그 바깥이라 패널의 열림 상태가 남는다. */}
        <AlterProvider>
        <I18nSync>
        {currentUser && (
          <HideOnPublicApp>
            <Sidebar />
          </HideOnPublicApp>
        )}
        <div
          className="content"
          id="content"
        >
          {currentUser && (
            <HideOnPublicApp>
              <Navbar />
            </HideOnPublicApp>
          )}
          <RouteErrorBoundary>
          <Routes>
            {/* ----------------------------------------------------- */}

            {/* basic routes (no prefix) */}
            {/* 맨 앞 주소: 로그인했으면 제 학교로, 아니면 로그인으로. Altsis 소개와 안내는 /guide에 있다 */}
            <Route index element={<LegacyRedirect />} />
            <Route
              path="login"
              element={
                currentUser ? (
                  <Navigate to={getHomePath()} replace />
                ) : (
                  <ChooseAcademy />
                )
              }
            ></Route>
            <Route
              path=":pid/login"
              element={
                currentUser ? (
                  <Navigate to={getHomePath()} replace />
                ) : (
                  <Login />
                )
              }
            ></Route>
            <Route path=":pid/reset-password" element={<ResetPassword />}></Route>
            <Route path="register" element={<Register />}></Route>
            <Route path="apps/p/:token" element={<PublicAltApp />} />
            <Route path="share/:token" element={<SharedSite />} />
            <Route path="share/:academyId/:secret" element={<SharedDocument />} />
            <Route path="apply/:academyId/:secret" element={<GuestForm />} />
            <Route path="apply/receipt/:academyId/:secret" element={<GuestReceipt />} />
            <Route path="guide" element={<GuidePlace />} />
            {/* 「guide/*」만 두면 /guide/learn이 아래 :academyId/:schoolId의 첫 화면으로 읽힌다 */}
            <Route path="guide/:page" element={<GuidePlace />} />
            <Route path="guide/*" element={<GuidePlace />} />
            <Route path="style" element={<StylePreview />} />
            <Route path="oauth/consent" element={<OAuthConsent />} />
            <Route path="alter/open/:id" element={<OpenAlterDraft />} />
            {/* ----------------------------------------------------- */}

            {/* owner routes (no prefix - owner has no school context) */}
            <Route path="owner">
              <Route path="" element={<Navigate to="academies" replace />} />
              <Route
                path="academies"
                element={
                  <RequireAuth auth={["owner"]}>
                    <Academies />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="academies/:pid"
                element={
                  <RequireAuth auth={["owner"]}>
                    <Academy />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="usage"
                element={
                  <RequireAuth auth={["owner"]}>
                    <OwnerUsage />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="templates"
                element={
                  <RequireAuth auth={["owner"]}>
                    <OwnerTemplates />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="keys"
                element={
                  <RequireAuth auth={["owner"]}>
                    <OwnerKeys />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="platform"
                element={
                  <RequireAuth auth={["owner"]}>
                    <PlatformSettings />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="academies/:pid/:school"
                element={
                  <RequireAuth auth={["owner"]}>
                    <AcademySchool />
                  </RequireAuth>
                }
              ></Route>
            </Route>

            {/* ----------------------------------------------------- */}

            {/* legacy URL redirects (no /:academyId/:schoolId prefix) */}
            {/* Static segments score higher than dynamic params in React Router v6,
                so these will always match before :academyId/:schoolId for unprefixed URLs */}

            {/* admin routes: redirect to prefixed URL if school exists,
                otherwise render directly (admin with no schools yet) */}
            <Route path="admin" element={<AdminFallback />}>
              <Route path="" element={<Navigate to="schools/list" replace />} />
              <Route path="backup" element={<Backup />} />
              <Route path="email" element={<AdminEmail />} />
              <Route path="users" element={<Users />} />
              <Route path="plans" element={<AdminPlans />} />
              <Route path="users/add" element={<Schools />} />
              <Route path="schools/list" element={<Schools />} />
              <Route path="schools/:pid" element={<School />} />
              <Route path="schools" element={<Navigate to="list" replace />} />
              <Route path="forms" element={<Forms />} />
              <Route path="forms/:pid" element={<Form />} />
            </Route>
            <Route path="courses/*" element={<LegacyRedirect />} />
            <Route path="forms/*" element={<LegacyRedirect />} />
            <Route path="archive/*" element={<LegacyRedirect />} />
            <Route path="myArchive/*" element={<LegacyRedirect />} />
            <Route path="childArchive/*" element={<LegacyRedirect />} />
            <Route path="docs" element={<LegacyRedirect />} />
            <Route path="library" element={<LegacyRedirect />} />
            <Route path="notifications" element={<LegacyRedirect />} />
            <Route path="chat" element={<LegacyRedirect />} />
            <Route path="boards/*" element={<LegacyRedirect />} />
            <Route path="settings" element={<SchoolOptional><Settings /></SchoolOptional>} />
            <Route path="app" element={<LegacyRedirect />} />
            <Route path="myaccount" element={<SchoolOptional><Navigate to="/settings" replace /></SchoolOptional>} />
            <Route path="search/*" element={<LegacyRedirect />} />
            <Route path="dev/*" element={<LegacyRedirect />} />

            {/* Public academy sites — never treat "sites" as academyId */}
            <Route path="sites/:academyId/*" element={<AcademySite />} />

            {/* ----------------------------------------------------- */}

            {/* authenticated routes (under /:academyId/:schoolId) */}
            <Route
              path=":academyId/:schoolId"
              element={<UrlContextSync />}
            >
              {/* index */}
              <Route
                index
                element={
                  <RequireAuth>
                    <Home />
                  </RequireAuth>
                }
              ></Route>

              {/* ----------------------------------------------------- */}

              {/* academy admin & manager routes */}
              <Route path="admin">
                {/* 관리 첫 화면은 사이드바 '관리' 메뉴와 같은 학교 목록 */}
                <Route
                  path=""
                  element={<Navigate to="schools/list" replace />}
                />
                <Route
                  path="backup"
                  element={
                    <RequireAuth auth={["admin"]}>
                      <Backup />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path="email"
                  element={
                    <RequireAuth auth={["admin"]}>
                      <AdminEmail />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="users"
                  element={
                    <RequireAuth auth={["admin"]}>
                      <Users />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path="plans"
                  element={
                    <RequireAuth auth={["admin"]}>
                      <AdminPlans />
                    </RequireAuth>
                  }
                ></Route>
                <Route path="users/add" element={<RequireAuth auth={["admin"]}><Schools /></RequireAuth>}></Route>

                <Route
                  path="schools/list"
                  element={
                    <RequireAuth auth={["admin", "manager"]}>
                      <Schools />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path="schools/:pid"
                  element={
                    <RequireAuth auth={["admin", "manager"]}>
                      <School />
                    </RequireAuth>
                  }
                ></Route>
                {/* 어느 학교인지 없는 주소는 목록으로 */}
                <Route path="schools" element={<Navigate to="list" replace />} />

                <Route
                  path="forms"
                  element={
                    <RequireAuth auth={["admin", "manager"]}>
                      <Forms />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="forms/:pid"
                  element={
                    <RequireAuth auth={["admin", "manager"]}>
                      <Form />
                    </RequireAuth>
                  }
                ></Route>

                {/* ----------------------------------------------------- */}

                {/* dev routes */}
                <Route path="dev">
                  <Route path="test" element={<RequireAuth auth={["admin", "manager"]}><Test /></RequireAuth>}></Route>
                  <Route path="e" element={<RequireAuth auth={["admin", "manager"]}><E /></RequireAuth>}></Route>
                  <Route
                    path="alter-eval"
                    element={
                      <RequireAuth auth={["admin", "manager"]}>
                        <AlterEval />
                      </RequireAuth>
                    }
                  ></Route>
                  <Route path="*" element={<Http404 />}></Route>
                </Route>

                {/* ----------------------------------------------------- */}

                {/* error routes */}
                <Route path="*" element={<Http404 />}></Route>

                {/* ----------------------------------------------------- */}
              </Route>

              {/* ----------------------------------------------------- */}

              {/* forms routes */}
              <Route
                path="forms"
                element={
                  <RequireAuth auth={["admin", "manager"]}>
                    <Forms />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="forms/:pid"
                element={
                  <RequireAuth auth={["admin", "manager"]}>
                    <Form />
                  </RequireAuth>
                }
              ></Route>

              {/* ----------------------------------------------------- */}

              {/* courses routes */}
              <Route path="courses">
                <Route
                  path=""
                  element={
                    <RequireAuth>
                      <Course />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path="enroll"
                  element={
                    <RequireAuth>
                      <CourseEnroll />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path="status"
                  element={
                    <RequireAuth>
                      <CourseEnrollStatus />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path="design"
                  element={
                    <RequireAuth>
                      <CourseDesign />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="list"
                  element={
                    <RequireAuth>
                      <CourseList />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="classrooms"
                  element={
                    <RequireAuth>
                      <Classrooms />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="enrolled/:pid"
                  element={
                    <RequireAuth>
                      <CourseEnrollmentPid />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="created/:pid"
                  element={
                    <RequireAuth>
                      <CourseCreatedPid />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="edit/:pid"
                  element={
                    <RequireAuth>
                      <CourseEditPid />
                    </RequireAuth>
                  }
                ></Route>

                <Route
                  path="mentoring/:pid"
                  element={
                    <RequireAuth>
                      <CourseMentoringPid />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path=":pid"
                  element={
                    <RequireAuth>
                      <CourseEnrollmentPid />
                    </RequireAuth>
                  }
                ></Route>

                {/* error routes */}
                <Route path="*" element={<Http404 />}></Route>

                {/* ----------------------------------------------------- */}
              </Route>

              {/* ----------------------------------------------------- */}
              {/* teacher routes */}

              <Route
                path="archive"
                element={
                  <RequireAuth>
                    <Archive />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="archive/:pid"
                element={
                  <RequireAuth>
                    <ArchiveField />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="myArchive"
                element={
                  <RequireAuth>
                    <ArchiveViewer />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="myArchive/:pid"
                element={
                  <RequireAuth>
                    <ArchiveViwerField />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="childArchive/:pid"
                element={
                  <RequireAuth>
                    <ChildArchive />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="docs"
                element={
                  <RequireAuth>
                    <Docs />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="library"
                element={
                  <RequireAuth>
                    <AlterLibrary />
                  </RequireAuth>
                }
              ></Route>

              {/* ----------------------------------------------------- */}

              <Route
                path="notifications"
                element={
                  <RequireAuth>
                    <Notifications />
                  </RequireAuth>
                }
              ></Route>

              {/* boards routes */}
              <Route path="boards">
                <Route
                  path=""
                  element={
                    <RequireAuth>
                      <Boards />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path=":boardId"
                  element={
                    <RequireAuth>
                      <BoardPid />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path=":boardId/post/:postId"
                  element={
                    <RequireAuth>
                      <PostPid />
                    </RequireAuth>
                  }
                ></Route>
                {/* 새 문서와 고치기는 같은 부품이다: 처음 저장해 주소가 바뀌어도 쓰던 화면이 남는다(PostWrite) */}
                <Route
                  path=":boardId/create"
                  element={
                    <RequireAuth>
                      <PostWrite />
                    </RequireAuth>
                  }
                ></Route>
                <Route
                  path=":boardId/edit/:postId"
                  element={
                    <RequireAuth>
                      <PostWrite />
                    </RequireAuth>
                  }
                ></Route>
              </Route>

              <Route
                path="goals"
                element={
                  <RequireAuth>
                    <GoalsDashboard />
                  </RequireAuth>
                }
              ></Route>
              <Route path="settings" element={<RequireAuth><Settings /></RequireAuth>} />
              {/* Alter 웹 앱 학교 안 링크(같은 학교에 로그인한 사람만, 서버가 확인) */}
              <Route path="alter-apps/:appId" element={<RequireAuth><SharedAlterApp /></RequireAuth>} />
              <Route
                path="app"
                element={
                  <RequireAuth>
                    <RedirectToAppSettings />
                  </RequireAuth>
                }
              ></Route>
              <Route
                path="guide"
                element={
                  <RequireAuth>
                    <GuidePlace />
                  </RequireAuth>
                }
              />
              <Route
                path="guide/*"
                element={
                  <RequireAuth>
                    <GuidePlace />
                  </RequireAuth>
                }
              />
              {/* ----------------------------------------------------- */}

              {/* school routes */}
              {/* 나의 정보는 설정 › 사용자 정보로 합침 */}
              <Route
                path="myaccount"
                element={<Navigate to="../settings" replace />}
              />

              {/* ----------------------------------------------------- */}

              {/* search result routes */}
              <Route
                path="search/:uid"
                element={
                  <RequireAuth>
                    <UserSearchResult />
                  </RequireAuth>
                }
              ></Route>

              {/* dev routes */}
              <Route path="dev">
                <Route
                  path=""
                  element={
                    <RequireAuth>
                      <Dev />
                    </RequireAuth>
                  }
                ></Route>
                <Route path="test" element={<RequireAuth><Test /></RequireAuth>}></Route>
                <Route path="e" element={<RequireAuth><E /></RequireAuth>}></Route>
                <Route path="*" element={<Http404 />}></Route>
              </Route>
              {/* ----------------------------------------------------- */}

              {/* error routes */}
              <Route path="*" element={<Http404 />}></Route>

              {/* ----------------------------------------------------- */}
            </Route>

            {/* ----------------------------------------------------- */}

            {/* backward compatibility: redirect old paths to prefixed versions */}
            <Route path="*" element={<LegacyRedirect />} />

            {/* ----------------------------------------------------- */}
          </Routes>
          </RouteErrorBoundary>
        </div>
        </I18nSync>
        </AlterProvider>
      </BrowserRouter>
    </div>
  );
}

export default RouterPage;
