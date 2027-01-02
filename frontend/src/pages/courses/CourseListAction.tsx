/** 「내 수업」 탭 요약 줄 오른쪽의 단추. 메뉴를 펼치지 않아도 개설·신청으로 간다. 권한이 없으면 그리지 않는다. */
import Button from "components/button/Button";
import { useAuth } from "contexts/authContext";
import { useAppNavigate } from "hooks/useAppNavigate";
import i18n from "i18n";

const ACTIONS = {
  design: { path: "/courses/design", name: "common:nav.courseDesign", permission: "permissionSyllabusV2" },
  enroll: { path: "/courses/enroll", name: "common:nav.enroll", permission: "permissionEnrollmentV2" },
} as const;

const CourseListAction = ({ to }: { to: keyof typeof ACTIONS }) => {
  const navigate = useAppNavigate();
  const { currentRegistration } = useAuth();
  const { path, name, permission } = ACTIONS[to];
  if (!currentRegistration?.[permission]) return null;
  return (
    <Button type="ghost" style={{ marginLeft: "auto", height: "32px", borderRadius: "4px" }} onClick={() => navigate(path)}>
      {i18n.t(name)}
    </Button>
  );
};

export default CourseListAction;
