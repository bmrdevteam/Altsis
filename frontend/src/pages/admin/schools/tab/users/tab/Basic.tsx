/**
 * @file User Page Tab Item - Basic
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
  userData: any;
};

const ROLE_KEY: Record<string, "admin:c.admin" | "admin:c.manager" | "admin:c.member"> = {
  admin: "admin:c.admin",
  manager: "admin:c.manager",
  member: "admin:c.member",
};

function Basic(props: Props) {
  return (
    <div>
      <div className={style.popup}>
        <div className={style.row}>
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={ROLE_KEY[props.userData.auth] ? i18n.t(ROLE_KEY[props.userData.auth]) : props.userData.auth}
            appearence="flat"
            label={i18n.t("admin:c.grade")}
            disabled
          />
        </div>

        <div className={style.row}>
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.userData.email}
            appearence="flat"
            label={i18n.t("admin:c.email")}
            disabled
          />
        </div>

        <div className={style.row}>
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.userData.tel}
            appearence="flat"
            label={i18n.t("admin:c.tel")}
            disabled
          />
        </div>
      </div>
    </div>
  );
}

export default Basic;
