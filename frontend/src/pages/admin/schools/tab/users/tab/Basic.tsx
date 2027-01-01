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
import { schoolLevelOf } from "utils/schoolManager";

type Props = {
  userData: any;
  /** 등급은 표와 같이 이 학교에서의 것 */
  schoolData: { _id: string };
};

const LEVEL_KEY = {
  owner: "admin:schools.owner",
  admin: "admin:c.admin",
  manager: "admin:c.manager",
  member: "admin:c.member",
} as const;

function Basic(props: Props) {
  return (
    <div>
      <div className={style.popup}>
        <div className={style.row}>
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={i18n.t(LEVEL_KEY[schoolLevelOf(props.userData, props.schoolData._id)])}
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
