/**
 * @file User Add Bulk Popup Tab Item - Upload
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
import { parseParentCell } from "../../../parentAccount";
import { USER_SHEET } from "../userSheetFormat";
import React, { useState, useRef, useEffect } from "react";
import * as xlsx from "xlsx";
import _ from "lodash";

import style from "style/pages/admin/schools.module.scss";

// components
import Button from "components/button/Button";
import Table from "components/tableV2/Table";

import { validate } from "functions/functions";
import Loading from "components/loading/Loading";

// functions

type Props = {
  exUserList: any[];
  userListRef: React.MutableRefObject<any[]>;
  invalidUserCntRef: React.MutableRefObject<number>;
};

/** 유효성 칸에 적는 까닭의 사전 키. 글은 파일을 검사할 때 찾는다. */
const INVALID_KEY = {
  userId: "admin:users.bulk.invalid.userId",
  userName: "admin:c.name",
  password: "admin:c.password",
  email: "admin:c.email",
  tel: "admin:c.tel",
  googleLoginEmail: "admin:c.googleEmail",
  dupId: "admin:users.bulk.invalid.dupId",
  dupGoogle: "admin:users.bulk.invalid.dupGoogle",
} as const;
type InvalidField = keyof typeof INVALID_KEY;

function Upload(props: Props) {
  const fileInput = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<any>();

  const [refresh, setRefresh] = useState<boolean>(false);

  const handleFileUploadButtonClick = (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    if (fileInput.current) fileInput.current.click();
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

  const fileToUserList = (file: any) => {
    var reader = new FileReader();

    reader.onload = function () {
      const res: any[] = [];
      var fileData = reader.result;
      var wb = xlsx.read(fileData, { type: "binary" });
      wb.SheetNames.forEach(function (sheetName) {
        var rowObjList = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);
        res.push(...rowObjList);
      });

      /* parse userList */
      const newUserList: any[] = [];
      for (let _user of res) {
        newUserList.push({
          userId: _user[USER_SHEET.userId]?.toString().trim(),
          userName: _user[USER_SHEET.userName]?.toString().trim(),
          password: _user[USER_SHEET.password]?.toString().trim(),
          email:
            _user[USER_SHEET.email]?.toString().trim() !== ""
              ? _user[USER_SHEET.email]?.toString().trim()
              : undefined,
          tel:
            _user[USER_SHEET.tel]?.toString().trim() !== ""
              ? _user[USER_SHEET.tel]?.toString().trim()
              : undefined,
          snsId: {
            google:
              _user[USER_SHEET.google]?.toString().trim() !== ""
                ? _user[USER_SHEET.google]?.toString().trim()
                : undefined,
          },
          isParent: parseParentCell(_user[USER_SHEET.parent]),
          isParentTxt: parseParentCell(_user[USER_SHEET.parent]) ? "Y" : "",
        });
      }

      /* validate userList */
      const exUserIds = props.exUserList.map((exUser) => exUser.userId);
      const exGoogleLoginEmails = props.exUserList
        .map((exUser) => exUser.snsId?.google)
        .filter((val) => val);

      let invalidUserCnt = 0;
      for (let user of newUserList) {
        let invalidFields: string[] = [];

        // validate userId, userName, password
        for (let field of ["userId", "userName", "password"]) {
          if (!user[field]) {
            invalidFields.push(field);
          } else if (!validate(field, user[field])) {
            invalidFields.push(field);
          }
        }

        // validate email, tel
        for (let field of ["email", "tel"]) {
          if (user[field] && !validate(field, user[field])) {
            invalidFields.push(field);
          }
        }

        // validate googleLoginEmail
        if (user.snsId.google && !validate("email", user.snsId.google)) {
          invalidFields.push("googleLoginEmail");
        }

        /* check duplication */
        if (_.find(exUserIds, (exUserId) => exUserId === user.userId)) {
          invalidFields.push("dupId");
        } else {
          exUserIds.push(user.userId);
        }

        if (user.snsId.google) {
          if (
            _.find(
              exGoogleLoginEmails,
              (exGoogleLoginEmail) => exGoogleLoginEmail === user.snsId.google
            )
          ) {
            invalidFields.push("dupGoogle");
          } else {
            exGoogleLoginEmails.push(user.snsId.google);
          }
        }

        if (invalidFields.length !== 0) {
          user.isValid = _.join(
            invalidFields.map((field) => (field in INVALID_KEY ? i18n.t(INVALID_KEY[field as InvalidField]) : field)),
            ", "
          );
          invalidUserCnt += 1;
        }
      }

      props.userListRef.current = newUserList;
      props.invalidUserCntRef.current = invalidUserCnt;
      setRefresh(true);
    };

    reader.readAsBinaryString(file);
  };

  useEffect(() => {
    if (selectedFile) {
      fileToUserList(selectedFile);
    }
  }, [selectedFile]);

  useEffect(() => {
    if (refresh) {
      setTimeout(() => {
        setRefresh(false);
      }, 500);
    }
  }, [refresh]);

  return !refresh ? (
    <div className={style.popup}>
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
            onClick={handleFileUploadButtonClick}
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
            {selectedFile
              ? `${selectedFile.name} / ${
                  props.invalidUserCntRef.current === 0
                    ? i18n.t("admin:users.bulk.valid")
                    : i18n.t(props.invalidUserCntRef.current === 1 ? "admin:users.bulk.needFixDotOne" : "admin:users.bulk.needFixDotMany", { n: props.invalidUserCntRef.current })
                }`
              : i18n.t("admin:users.bulk.noFile")}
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
          type="object-array"
          data={props.userListRef.current}
          header={[
            {
              text: "No",
              type: "text",
              key: "tableRowIndex",
              width: "48px",
              textAlign: "center",
            },
            {
              text: "ID",
              key: "userId",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.name"),
              key: "userName",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.password"),
              key: "password",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.email"),
              key: "email",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.googleEmail"),
              key: "snsId.google",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.tel"),
              key: "tel",
              type: "text",
              textAlign: "center",
            },
            {
              text: i18n.t("admin:c.parent"),
              key: "isParentTxt",
              type: "text",
              textAlign: "center",
            },

            {
              text: i18n.t("admin:users.bulk.validity"),
              key: "isValid",
              width: "120px",
              textAlign: "center",
              type: "text",
            },
          ]}
        />
      </div>
    </div>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
}

export default Upload;
