/**
 * @file User Add Bulk Popup Tab Item - Help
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
import React, { useState, useRef, useEffect } from "react";
import * as xlsx from "xlsx";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Callout from "components/callout/Callout";
import Textarea from "components/textarea/Textarea";
import { CLASSROOM_SHEET_EXAMPLE } from "../classroomSheetFormat";

type Props = {};

const exampleDownload = () => {
  const ws = xlsx.utils.json_to_sheet(CLASSROOM_SHEET_EXAMPLE);
  const wb = xlsx.utils.book_new();

  xlsx.utils.book_append_sheet(wb, ws, "Sheet1");
  xlsx.writeFile(wb, `example.xlsx`);
};

function Help(props: Props) {
  return (
    <div className={style.popup}>
      <div style={{ marginTop: "24px" }}>
        <Callout
          type="info"
          title={i18n.t("admin:c.help")}
          showIcon
          child={
            <Textarea
              defaultValue={i18n.t("admin:seasons.classroom.help")}
              rows={3}
              style={{
                backgroundColor: "rgba(0, 0, 0, 0)",
                margin: "0px",
                padding: "0px",
              }}
              disabled
            />
          }
        />
      </div>
      <div>
        <Button
          type={"ghost"}
          onClick={() => {
            exampleDownload();
          }}
          style={{
            borderRadius: "4px",
            height: "32px",
            boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
            marginTop: "24px",
          }}
        >
          {i18n.t("admin:c.downloadTemplate")}
        </Button>
      </div>
    </div>
  );
}

export default Help;
