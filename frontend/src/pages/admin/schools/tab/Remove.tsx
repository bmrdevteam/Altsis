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
import Button from "components/button/Button";
import useAPIv2 from "hooks/useAPIv2";
import { ALERT_ERROR } from "hooks/useAPIv2";
import Callout from "components/callout/Callout";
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
    <div>
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          gap: "24px",
          flexDirection: "column",
        }}
      >
        <Callout
          type={"warning"}
          showIcon
          title={i18n.t("admin:schools.remove.title")}
          description={
            i18n.t("admin:schools.remove.desc")
          }
        />
        <Button
          type={"solid"}
          style={{
            borderRadius: "4px",
            height: "32px",
            color: "white",
            backgroundColor: "red",
          }}
          onClick={onClickRemoveHandler}
        >
          {i18n.t("admin:c.delete")}
        </Button>
      </div>
    </div>
  );
};

export default Index;
