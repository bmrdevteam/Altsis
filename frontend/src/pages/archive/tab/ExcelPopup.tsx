import i18n from "i18n";
import { Trans } from "react-i18next";
import Button from "components/button/Button";
import Table from "components/tableV2/Table";
import style from "style/pages/archive.module.scss";
import React, { useRef, useEffect, useState } from "react";
import Popup from "components/popup/Popup";
import Callout from "components/callout/Callout";
import _ from "lodash";
import { objectDownloadAsXlxs } from "functions/functions";
import * as xlsx from "xlsx";
import { EXCEL_ROW_COLUMN, ROW_ID } from "../archiveChanges";

const ExcelPopup = (props: {
  type: "array" | "object";
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  onApply?: (rows: any[]) => void;
  fields: any[];
  pid: string;
  archiveList: any[];
  userNameStatus?: any;
  setIsUpdating: React.Dispatch<React.SetStateAction<boolean>>;
  archiveListRef: React.MutableRefObject<any>;
}) => {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<any>();

  // popup activation
  const [isAddPopupActive, setIsAddPopupActive] = useState<boolean>(false);

  const [data, setData] = useState<any[]>([]);

  useEffect(() => {
    if (selectedFile) {
      parseFile(selectedFile);
    }
  }, [selectedFile]);

  const parseFile = (file: any) => {
    var reader = new FileReader();

    reader.onload = function () {
      const fileData = reader.result;
      const wb = xlsx.read(fileData, { type: "binary" });
      let rowObjList: any[] = xlsx.utils.sheet_to_json(
        wb.Sheets[wb.SheetNames[0]]
      );
      const data: any[] = [];
      for (let i = 1; i < rowObjList.length; i++) {
        if ("#_id" in rowObjList[i]) {
          const archive = _.find(
            props.archiveList,
            (a) => a._id === rowObjList[i]["#_id"]
          );
          if (archive) {
            const item: { [key: string]: string } = {
              _id: archive._id,
              grade: archive.grade,
              userName: archive.userName,
              userId: archive.userId,
              registration: archive.registration,
              [ROW_ID]: rowObjList[i][EXCEL_ROW_COLUMN],
            };
            for (let field of props.fields) {
              if (field.type === "file" || field.type === "file-image") {
                item[field.label] = archive[field.label];
              } else {
                item[field.label] = rowObjList[i][field.label];
              }
            }
            data.push(item);
          }
        }
      }
      setData(data);
    };
    reader.readAsBinaryString(file);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files?.length === 0) return;
    if (
      e.target.files[0].type !==
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    ) {
      alert(i18n.t("pages:archive.badFileType"));
      return;
    }
    setSelectedFile(e.target.files[0]);
  };

  const handleProfileUploadButtonClick = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (fileInput.current) fileInput.current.click();
  };

  const exampleDownload = () => {
    const description: { [key: string]: string } = {};

    for (let field of props.fields) {
      if (field.type === "input") {
        description[field.label] = "문자열";
      } else if (field.type === "input-number") {
        description[field.label] = "숫자";
      } else if (field.type === "select") {
        description[field.label] = `선택(${_.join(field.options, "/")})`;
      }
    }

    objectDownloadAsXlxs({
      title: props.pid,
      sheets: [
        {
          title: props.pid,
          header: [
            "#_id",
            "#학년",
            "#이름",
            "#ID",
            ...(props.type === "array" ? [EXCEL_ROW_COLUMN] : []),
            ...props.fields
              .filter(
                (field) => field.type !== "file" && field.type !== "file-image"
              )
              .map((field) => field.label),
          ],
          data: [
            description,
            ...props.archiveListRef.current.map((a: any) => {
              return {
                "#_id": a._id,
                "#학년": a.grade,
                "#이름": a.userName,
                "#ID": a.userId,
                [EXCEL_ROW_COLUMN]: a[ROW_ID],
                ...a,
              };
            }),
          ],
        },
        {
          title: "학생 목록",
          header: ["#_id", "#학년", "#이름", "#ID"],
          data: props.archiveList.map((a) => {
            return {
              "#_id": a._id,
              "#학년": a.grade,
              "#이름": a.userName,
              "#ID": a.userId,
            };
          }),
        },
      ],
    });
  };

  const header = () => {
    const arr: any[] = [
      props.type === "array"
        ? {
            text: "#이름",
            whiteSpace: "pre",
            key: "_id",
            type: "status",
            width: "124px",
            textAlign: "center",
            status: props.userNameStatus,
            fontWeight: "600",
          }
        : {
            text: "#이름",
            whiteSpace: "pre",
            key: "userName",
            width: "124px",
            textAlign: "center",
            fontWeight: "600",
          },
    ];
    for (let field of props.fields.filter(
      (field) => field.type !== "file" && field.type !== "file-image"
    )) {
      arr.push({
        text: field.label,
        whiteSpace: "pre",
        key: field.label,
      });
    }
    return arr;
  };

  const description = () => {
    if (props.type === "array") {
      return (
        <ol>
          <li>
            <Trans i18n={i18n} ns="pages" i18nKey="archive.excel.help1" components={{ b: <b /> }} />
          </li>
          <li>{i18n.t("pages:archive.excel.help2")}</li>
          <li>{i18n.t("pages:archive.excel.help3")}</li>
          <li>{i18n.t("pages:archive.excel.help4")}</li>
          <li>{i18n.t("pages:archive.excel.helpDeleteRow")}</li>
          <li>
            {i18n.t("pages:archive.excel.helpLock")}
          </li>
          <li>
            {i18n.t("pages:archive.excel.helpAddRow")}
            <ul>
              <li>
                {i18n.t("pages:archive.excel.helpCopyKey")}
              </li>
              <li>
                {i18n.t("pages:archive.excel.helpSecondSheet")}
              </li>
            </ul>
          </li>
        </ol>
      );
    }
    return (
      <ol>
        <li>
          <Trans i18n={i18n} ns="pages" i18nKey="archive.excel.help1" components={{ b: <b /> }} />
        </li>
        <li>{i18n.t("pages:archive.excel.help2")}</li>
        <li>{i18n.t("pages:archive.excel.help3")}</li>
        <li>{i18n.t("pages:archive.excel.help4")}</li>
        <li>{i18n.t("pages:archive.excel.helpKeyFixed")}</li>
        <li>{i18n.t("pages:archive.excel.helpNoFile")}</li>
        <li>
          {i18n.t("pages:archive.excel.helpLock")}
        </li>
      </ol>
    );
  };
  return (
    <>
      <Popup
        setState={props.setPopupActive}
        style={{ maxWidth: "1000px", width: "100%" }}
        closeBtn
        title={i18n.t("pages:archive.editByExcel")}
        contentScroll
        footer={
          <Button
            type={"ghost"}
            onClick={() => {
              if (!selectedFile) {
                alert(i18n.t("pages:archive.excel.pickFile"));
              } else if (props.onApply) {
                props.onApply(data);
              } else {
                props.archiveListRef.current = data;
                props.setPopupActive(false);
                props.setIsUpdating(true);
              }
            }}
            style={{
              borderRadius: "4px",
              height: "32px",
              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
            }}
          >
            {i18n.t("pages:archive.col.edit")}
          </Button>
        }
      >
        <div className={style.popup}>
          <Callout
            style={{ marginBottom: "24px" }}
            type={"info"}
            title={i18n.t("pages:archive.excel.help")}
            child={description()}
            showIcon
          />

          <Button
            type={"ghost"}
            onClick={() => {
              exampleDownload();
            }}
            style={{
              borderRadius: "4px",
              height: "32px",
              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
              width: "120px",
            }}
          >
            {i18n.t("pages:archive.excel.download")}
          </Button>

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
                {selectedFile ? i18n.t("pages:archive.excel.fileChange") : i18n.t("pages:archive.excel.fileSelect")}
              </Button>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  color: "gray",
                }}
              >
                {selectedFile ? selectedFile.name : i18n.t("pages:archive.excel.noFile")}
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
            <Table type="object-array" data={data} header={header()} />
          </div>
        </div>
      </Popup>
      {isAddPopupActive && (
        <Popup
          title={i18n.t("pages:archive.excel.create")}
          closeBtn
          setState={setIsAddPopupActive}
          style={{ maxWidth: "1000px", width: "100%" }}
        >
          <div className={style.popup}>
            <div style={{ display: "flex", gap: "24px", marginTop: "24px" }}>
              {i18n.t("pages:archive.excel.registerInfo")}
            </div>
            <div style={{ marginTop: "24px" }}>
              <Table
                type="object-array"
                data={[]}
                onChange={(value: any[]) => {}}
                header={header()}
              />
            </div>

            <Button
              type={"ghost"}
              onClick={() => {
                alert("clicked");
              }}
              style={{
                borderRadius: "4px",
                height: "32px",
                boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
                marginTop: "24px",
              }}
            >
              {i18n.t("pages:archive.excel.createUser")}
            </Button>
          </div>
        </Popup>
      )}
    </>
  );
};
export default ExcelPopup;
