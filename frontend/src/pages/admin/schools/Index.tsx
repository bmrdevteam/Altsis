/**
 * @file Schools Index Page
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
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
import { useEffect, useRef, useState } from "react";
import { useAppNavigate } from "hooks/useAppNavigate";
import style from "style/pages/admin/schools.module.scss";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

// components
import Button from "components/button/Button";
import Divider from "components/divider/Divider";
import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Loading from "components/loading/Loading";
import Skeleton from "components/skeleton/Skeleton";

import { useAuth } from "contexts/authContext";
import { validate } from "functions/functions";
import { TSchool } from "types/schools";
import { TStarterReport, TTemplateScope } from "types/template";
import useTemplateAPI from "hooks/useTemplateAPI";
import StarterPackPicker from "pages/owner/academies/starter/StarterPackPicker";
import StarterResult from "pages/owner/academies/starter/StarterResult";
import {
  TStarterDraft,
  starterAskOf,
  starterProblem,
} from "pages/owner/academies/starter/starter";
import starterStyle from "pages/owner/academies/starter/starter.module.scss";

/** 학교 추가 창의 시작 양식(#2808): 내 학원의 「우리 학교」 꾸러미와 「전체」 꾸러미. 첫 학기만 적는다 */
const STARTER_SCOPES: TTemplateScope[] = ["school", "global"];
const STARTER_FIELDS = ["year", "term"] as const;

const AddSchoolPopup = (props: {
  setPopupActive: React.Dispatch<boolean>;
  setSchoolsList: React.Dispatch<any>;
}) => {
  const TemplateAPI = useTemplateAPI();
  const [isLoading, setIsLoading] = useState(false);
  /** 시작 양식. null이면 빈 학교 */
  const [starter, setStarter] = useState<TStarterDraft | null>(null);
  /** 시작 양식을 적용한 결과. 있으면 창을 닫지 않고 보여 준다 */
  const [report, setReport] = useState<TStarterReport | undefined>();

  const inputRef = useRef<{ schoolId: string; schoolName: string }>({
    schoolId: "",
    schoolName: "",
  });

  const onClickHandler = async () => {
    if (inputRef.current.schoolId === "") {
      return alert(i18n.t("admin:schools.idRequired"));
    }
    if (!validate("schoolId", inputRef.current.schoolId)) {
      return alert(i18n.t("admin:schools.idInvalid"));
    }
    if (inputRef.current.schoolName === "") {
      return alert(i18n.t("admin:schools.nameRequired"));
    }
    if (!validate("schoolName", inputRef.current.schoolName)) {
      return alert(i18n.t("admin:schools.nameInvalid"));
    }
    const ask = starter ? starterAskOf(starter, inputRef.current) : undefined;
    const problem = ask && starterProblem(ask);
    if (problem) {
      return alert(i18n.t(problem));
    }

    try {
      const { school, starter: started } = await TemplateAPI.CSchoolWithStarter(
        {
          data: {
            schoolId: inputRef.current.schoolId,
            schoolName: inputRef.current.schoolName,
            starter: ask && {
              template: ask.template,
              parts: ask.parts,
              season: ask.season,
            },
          },
        },
      );
      alert(SUCCESS_MESSAGE);
      props.setSchoolsList((prev: any) => [...prev, school]);
      if (started) setReport(started);
      else props.setPopupActive(false);
    } catch (err: any) {
      ALERT_ERROR(err);
    }
  };

  if (report) {
    return (
      <Popup
        setState={props.setPopupActive}
        closeBtn
        contentScroll
        title={i18n.t("admin:schools.addTitle")}
        style={{ maxWidth: "560px", width: "100%" }}
      >
        <StarterResult report={report} />
      </Popup>
    );
  }

  return (
    <Popup
      setState={props.setPopupActive}
      closeBtn
      contentScroll
      title={i18n.t("admin:schools.addTitle")}
      style={{ maxWidth: "560px", width: "100%" }}
    >
      <div>
        <div className={starterStyle.bar}>
          <Button
            type={"ghost"}
            disabled={isLoading}
            onClick={() => {
              setIsLoading(true);
              onClickHandler().finally(() => setIsLoading(false));
            }}
            style={{
              borderRadius: "4px",
              height: "32px",
              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
            }}
          >
            {i18n.t("admin:forms.addBtn")}
          </Button>
        </div>
        <div style={{ display: "flex", gap: "24px" }}>
          <Input
            appearence="flat"
            label={i18n.t("admin:c.schoolId")}
            required={true}
            onChange={(e: any) => {
              inputRef.current.schoolId = e.target.value;
            }}
            placeholder={i18n.t("admin:schools.idHint")}
          />
        </div>

        <div
          style={{
            display: "flex",
            gap: "24px",
            marginTop: "24px",
            marginBottom: "24px",
          }}
        >
          <Input
            appearence="flat"
            label={i18n.t("admin:c.schoolName")}
            required={true}
            onChange={(e: any) => {
              inputRef.current.schoolName = e.target.value;
            }}
            placeholder={i18n.t("admin:schools.nameHint")}
          />
        </div>

        <StarterPackPicker
          value={starter}
          onChange={setStarter}
          fallback={inputRef.current}
          disabled={isLoading}
          scope={STARTER_SCOPES}
          emptyLabel={i18n.t("admin:schools.starterEmpty")}
          fields={STARTER_FIELDS}
        />
      </div>
    </Popup>
  );
};

const Schools = () => {
  const navigate = useAppNavigate();
  const { SchoolAPI } = useAPIv2();
  const { currentUser, currentSchool } = useAuth();
  const [isLoading, setIsLoading] = useState(true);

  /* document list */
  const [schoolsList, setSchoolsList] = useState<TSchool[]>([]);

  /* popup activation */
  const [addPopupActive, setAddPopupActive] = useState<boolean>(false);

  useEffect(() => {
    if (isLoading) {
      if (currentUser.auth === "admin") {
        SchoolAPI.RSchools().then(({ schools }) => {
          setSchoolsList(schools);
          setIsLoading(false);
        });
      } else if (currentSchool?._id) {
        navigate(`/admin/schools/${currentSchool._id}`);
      } else {
        alert(i18n.t("admin:schools.none"));
        navigate("/");
      }
    }
    return () => {};
  }, [isLoading, currentSchool]);

  return !isLoading ? (
    <>
      <div className={style.section}>
        <div style={{ display: "flex", gap: "24px" }}>
          <div style={{ flex: "1 1 0" }}>
            <div className={style.title}>{i18n.t("admin:schools.academy")}</div>
            <div className={style.description}>
              {currentUser !== undefined ? (
                `${currentUser.academyName} / ${currentUser.academyId}`
              ) : (
                <Skeleton height="22px" width="20%" />
              )}
            </div>
          </div>
        </div>
        <Divider />
        <Button
          type={"ghost"}
          style={{
            borderRadius: "4px",
            height: "32px",
            boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
          }}
          onClick={(e: any) => {
            setAddPopupActive(true);
          }}
        >
          {i18n.t("admin:schools.add")}
        </Button>
        <div style={{ marginTop: "24px" }}>
          <Table
            type="object-array"
            data={!isLoading ? schoolsList : []}
            header={[
              {
                text: "No",
                type: "text",
                key: "tableRowIndex",
                width: "48px",
                textAlign: "center",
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

              {
                text: i18n.t("admin:c.detail"),
                key: "detail",
                type: "button",
                onClick: (value: any) => {
                  navigate(`/admin/schools/${value._id}`);
                },
                width: "80px",
                textAlign: "center",
                btnStyle: {
                  border: true,
                  color: "black",
                  padding: "4px",
                  round: true,
                },
              },
            ]}
          />
        </div>
      </div>
      {addPopupActive && (
        <AddSchoolPopup
          setPopupActive={setAddPopupActive}
          setSchoolsList={setSchoolsList}
        />
      )}
    </>
  ) : (
    <Loading height={"calc(100vh - 55px)"} />
  );
};

export default Schools;
