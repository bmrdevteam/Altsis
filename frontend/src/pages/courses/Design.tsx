/**
 * @file Course Design Page
 * @page 수업 개설 페이지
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
import { useEffect } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";

// tab pages
import Add from "./view/Add/Index";

type Props = {};

// create new syllabus
const CourseDesign = (props: Props) => {
  const { currentRegistration } = useAuth();
  const navigate = useAppNavigate();

  useEffect(() => {
    if (!currentRegistration) {
      alert(i18n.t("courses:c.noSeason"));
      navigate("/", { replace: true });
    } else if (!currentRegistration?.permissionSyllabusV2) {
      alert(i18n.t("courses:design.noPermission"));
      navigate("/courses", { replace: true });
    }
  }, [currentRegistration]);

  return (
    <>
      <Add />
    </>
  );
};

export default CourseDesign;
