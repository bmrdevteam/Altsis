/**
 * @file Seasons Page Tab Item - Remove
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

// components
import i18n from "i18n";
import Button from "components/button/Button";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import Callout from "components/callout/Callout";

type Props = {
  _id: string;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
};

const Form = (props: Props) => {
  const { SeasonAPI } = useAPIv2();

  const onClickRemoveHandler = async () => {
    if (
      !window.confirm(
        i18n.t("admin:seasons.remove.confirm")
      )
    )
      return;
    try {
      await SeasonAPI.DSeason({
        params: {
          _id: props._id,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setIsLoading(true);
      props.setPopupActive(false);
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
          title={i18n.t("admin:seasons.remove.title")}
          description={
            i18n.t("admin:seasons.remove.desc")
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

export default Form;
