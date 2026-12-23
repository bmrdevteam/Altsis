/**
 * @file Seasons Page Tab Item - Basic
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
import Input from "components/input/Input";
import Select from "components/select/Select";

import style from "style/pages/admin/schools.module.scss";

type Props = {
  academyId: string;
  registrationData: any;
};

function Basic(props: Props) {
  return (
    <div>
      <div className={style.popup}>
        <div className={style.row}>
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.registrationData.schoolId}
            appearence="flat"
            label={i18n.t("owner:col.schoolId")}
            required
            disabled
          />
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.registrationData.schoolName}
            appearence="flat"
            label={i18n.t("owner:col.schoolName")}
            required
            disabled
          />
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.registrationData.year}
            appearence="flat"
            label={i18n.t("owner:col.year")}
            required
            disabled
          />
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.registrationData.term}
            appearence="flat"
            label={i18n.t("owner:col.term")}
            required
            disabled
          />
        </div>

        <div className={style.row}>
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.registrationData.userId}
            appearence="flat"
            label={i18n.t("owner:col.userId")}
            required
            disabled
          />
          <Input
            style={{ maxHeight: "30px" }}
            defaultValue={props.registrationData.userName}
            appearence="flat"
            label={i18n.t("owner:col.userName")}
            required
            disabled
          />
        </div>

        <div className={style.row}>
          <Select
            style={{ minHeight: "30px" }}
            label="role"
            required
            options={[
              { text: "student", value: "student" },
              { text: "teacher", value: "teacher" },
            ]}
            appearence={"flat"}
            defaultSelectedValue={props.registrationData.role}
          />
        </div>
      </div>
    </div>
  );
}

export default Basic;
