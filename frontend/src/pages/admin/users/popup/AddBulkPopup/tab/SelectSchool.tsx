/**
 * @file User Add Bulk Popup Tab Item - Select school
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
import React from "react";

import style from "style/pages/admin/schools.module.scss";

// components
import Table from "components/tableV2/Table";

type Props = {
  schoolListRef: React.MutableRefObject<any[]>;
};

function SelectSchool(props: Props) {
  return (
    <div className={style.popup}>
      <div className={style.description} style={{ marginTop: "24px" }}>
        {i18n.t("admin:users.bulk.chooseSchool")}
      </div>

      <div style={{ marginTop: "24px" }}>
        <Table
          type="object-array"
          data={props.schoolListRef.current}
          onChange={(value: any[]) => {
            props.schoolListRef.current = value;
          }}
          header={[
            {
              text: i18n.t("admin:c.select"),
              key: "checkbox",
              type: "checkbox",
              width: "48px",
            },
            {
              text: i18n.t("admin:c.schoolName"),
              key: "schoolName",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.schoolId"),
              key: "schoolId",
              type: "text",
              textAlign: "center",
            },
          ]}
        />
      </div>
    </div>
  );
}

export default SelectSchool;
