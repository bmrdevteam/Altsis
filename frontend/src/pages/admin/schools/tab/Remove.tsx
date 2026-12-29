/**
 * @file School Pid Page Tab Item - Remove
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
import i18n from "i18n";
import Panel, { PanelButton, PanelRow } from "components/panel/Panel";
import useAPIv2 from "hooks/useAPIv2";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { useAppNavigate } from "hooks/useAppNavigate";
import { useAuth } from "contexts/authContext";
import _ from "lodash";

type Props = {
  schoolData: any;
};

const Index = (props: Props) => {
  const { SchoolAPI } = useAPIv2();
  const { currentUser } = useAuth();
  const navigate = useAppNavigate();

  const onClickRemoveHandler = async () => {
    if (
      !window.confirm(
        i18n.t("admin:schools.remove.confirm")
      )
    )
      return;
    try {
      await SchoolAPI.DSchool({
        params: {
          _id: props.schoolData._id,
        },
      });
      alert(SUCCESS_MESSAGE);
      if (
        _.find(
          currentUser.schools,
          (exSchool) => exSchool.school === props.schoolData._id
        )
      ) {
        // Current school was deleted — full reload to re-initialize auth context
        const otherSchool = currentUser.schools.find(
          (s: any) => s.school !== props.schoolData._id
        );
        if (otherSchool) {
          return window.location.replace(
            `/${currentUser.academyId}/${otherSchool.schoolId}/admin/schools/list`
          );
        }
        return window.location.replace("/login");
      } else {
        navigate("/admin/schools/list", { replace: true });
      }
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <Panel>
      <PanelRow label={i18n.t("admin:schools.remove.title")} hint={i18n.t("admin:schools.remove.desc")}>
        <PanelButton kind="danger" onClick={onClickRemoveHandler}>
          {i18n.t("admin:c.delete")}
        </PanelButton>
      </PanelRow>
    </Panel>
  );
};

export default Index;
