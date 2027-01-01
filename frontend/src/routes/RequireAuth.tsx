import i18n from "i18n";
import { Navigate, useLocation, useParams } from "react-router-dom";
import { useAuth } from "contexts/authContext";
import { loginPathWithReturn } from "utils/loginReturn";
import { isAllowedGrade } from "utils/schoolManager";

/**
 * 로그인·권한을 확인하는 감싸개.
 * RouterPage 함수 안에서 만들면 RouterPage가 다시 그려질 때마다 다른 컴포넌트가 되어
 * 그 아래 화면 전체가 새로 만들어졌다(테마 문맥이 바뀌면 「테마」 화면이 끝없이 새로 만들어짐, #2496).
 */
const RequireAuth = ({
  children,
  auth,
}: {
  children: JSX.Element;
  auth?: string[];
}) => {
  const { currentUser, currentSchool } = useAuth();
  const { academyId: urlAcademyId } = useParams<{ academyId: string }>();
  const location = useLocation();

  if (currentUser && auth !== undefined && !isAllowedGrade(currentUser, auth)) {
    alert(i18n.t("common:util.badAccess"));
    if (currentUser.academyId && currentSchool?.schoolId) {
      return (
        <Navigate to={`/${currentUser.academyId}/${currentSchool.schoolId}/`} replace />
      );
    }
    return <Navigate to="/login" replace />;
  }

  if (!currentUser) {
    // 주소에 학원이 있으면 그 학원 로그인 화면으로. 로그인하면 열려던 주소로 돌아온다(#2667)
    if (urlAcademyId) {
      return <Navigate to={loginPathWithReturn(`/${urlAcademyId}/login`, urlAcademyId, location)} replace />;
    }
    return <Navigate to="/login" replace />;
  }

  return children;
};

export default RequireAuth;
