/**
 * @file Season Page Tab Item - Basic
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
import style from "style/pages/admin/schools.module.scss";

// components
import Input from "components/input/Input";

type Props = {
  seasonData: any;
};

function Basic(props: Props) {
  return (
    <div className={style.popup}>
      <div className={style.row} style={{ marginTop: "24px" }}>
        <Input
          style={{ maxHeight: "30px" }}
          type="string"
          label={i18n.t("owner:col.status")}
          appearence="flat"
          defaultValue={
            props.seasonData.isActivated ? i18n.t("owner:state.activated") : i18n.t("owner:state.deactivated")
          }
          disabled
        />
      </div>
      <div className={style.row} style={{ marginTop: "24px" }}>
        <Input
          style={{ maxHeight: "30px" }}
          type="date"
          label={i18n.t("owner:season.start")}
          appearence="flat"
          defaultValue={props.seasonData.period?.start}
          disabled
        />
        <Input
          style={{ maxHeight: "30px" }}
          type="date"
          appearence="flat"
          label={i18n.t("owner:season.end")}
          defaultValue={props.seasonData.period?.end}
          disabled
        />
      </div>
    </div>
  );
}

export default Basic;
