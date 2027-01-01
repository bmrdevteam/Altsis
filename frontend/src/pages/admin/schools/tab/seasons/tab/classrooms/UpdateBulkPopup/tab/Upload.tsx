/**
 * @file Seasons - Classrooms - UpdateBulkPopup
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
import { classroomNamesFromRows } from "utils/seasonListFile";
import * as xlsx from "xlsx";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";

type Props = {
  classroomListRef: React.MutableRefObject<string[]>;
};

function Upload(props: Props) {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<any>();

  /* classroom list */
  const [classroomList, setClassroomList] = useState<any[]>(
    props.classroomListRef.current
  );

  const fileToClassroomList = (file: any) => {
    var reader = new FileReader();

    reader.onload = function () {
      const res: any[] = [];
      var fileData = reader.result;
      var wb = xlsx.read(fileData, { type: "binary" });
      wb.SheetNames.forEach(function (sheetName) {
        var rowObjList = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
        res.push(...classroomNamesFromRows(rowObjList as Record<string, unknown>[]));
      });
      setClassroomList(res);
      props.classroomListRef.current = res;
    };

    reader.readAsBinaryString(file);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (
      e.target.files[0].type !==
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ) {
      alert(i18n.t("admin:users.bulk.badFile"));
      return;
    }
    setSelectedFile(e.target.files[0]);
  };

  useEffect(() => {
    if (selectedFile) {
      fileToClassroomList(selectedFile);
    }
    return () => {};
  }, [selectedFile]);

  const handleProfileUploadButtonClick = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (fileInput.current) fileInput.current.click();
  };

  return (
    <div>
      <div style={{ display: "flex", gap: "24px", marginTop: "24px" }}>
        <React.Fragment>
          <Button
            type={"ghost"}
            style={{
              borderRadius: "4px",
              height: "32px",
              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
              width: "120px",
            }}
            onClick={handleProfileUploadButtonClick}
          >
            {selectedFile ? i18n.t("admin:users.bulk.changeFile") : i18n.t("admin:users.bulk.chooseFile")}
          </Button>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              color: "gray",
            }}
          >
            {selectedFile ? selectedFile.name : i18n.t("admin:users.bulk.noFile")}
          </div>

          <input
            type="file"
            ref={fileInput}
            style={{ display: "none" }}
            onChange={(e: any) => {
              handleFileChange(e);
              e.target.value = "";
            }}
          />
        </React.Fragment>
      </div>
      <div style={{ marginTop: "24px" }}>
        <Table
          data={classroomList}
          type="string-array"
          header={[
            {
              text: "No",
              key: "tableRowIndex",
              type: "text",
              width: "48px",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:seasons.classroom.name"),
              key: "0",
              type: "text",
            },
          ]}
        />
      </div>
    </div>
  );
}

export default Upload;
