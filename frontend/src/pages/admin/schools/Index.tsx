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

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";

// components
import markStyle from "style/pages/owner/academy.module.scss";
import AcademyMark from "pages/owner/academies/AcademyMark";
import AcademyMenu from "pages/admin/AcademyMenu";
import StartMenu from "components/template/StartMenu";
import TemplatePage from "components/template/page/TemplatePage";
import { PageActions } from "components/sideMenu/PageHead";
import Button from "components/button/Button";
import Table from "components/tableV2/Table";
import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Loading from "components/loading/Loading";

import { useAuth } from "contexts/authContext";
import { validate } from "functions/functions";
import { TSchool } from "types/schools";
import { TStarterReport, TTemplate } from "types/template";
import useTemplateAPI from "hooks/useTemplateAPI";
import StarterPackPicker from "pages/owner/academies/starter/StarterPackPicker";
import StarterResult from "pages/owner/academies/starter/StarterResult";
import {
  TStarterDraft,
  newStarterDraft,
  starterAskOf,
  starterProblem,
} from "pages/owner/academies/starter/starter";
import starterStyle from "pages/owner/academies/starter/starter.module.scss";

/** 양식 세트로 시작하는 학교(#2808)는 첫 학기만 적는다 */
const STARTER_FIELDS = ["year", "term"] as const;
/** 새 학교를 바로 시작할 수 있는 템플릿의 종류 */
const STARTER_KINDS = ["pack"] as const;

const AddSchoolPopup = (props: {
  /** 이 양식 세트로 시작한다. 없으면 빈 학교 */
  template: TTemplate | null;
  setPopupActive: React.Dispatch<boolean>;
  setSchoolsList: React.Dispatch<any>;
}) => {
  const TemplateAPI = useTemplateAPI();
  const [isLoading, setIsLoading] = useState(false);
  /** 시작 양식. null이면 빈 학교 */
  const [starter, setStarter] = useState<TStarterDraft | null>(() =>
    props.template ? newStarterDraft(props.template._id) : null,
  );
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

        {props.template && (
          <StarterPackPicker
            fixed={props.template.title}
            value={starter}
            onChange={setStarter}
            fallback={inputRef.current}
            disabled={isLoading}
            fields={STARTER_FIELDS}
          />
        )}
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
  const [templatesOpen, setTemplatesOpen] = useState(false);
  /** 새 학교를 시작할 양식 세트 */
  const [starterPack, setStarterPack] = useState<TTemplate | null>(null);
  const openAdd = (template: TTemplate | null) => {
    setStarterPack(template);
    setAddPopupActive(true);
  };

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
      <AcademyMenu current="schools">
        <PageActions count={schoolsList.length}>
          <StartMenu label={i18n.t("admin:forms.addBtn")} onNew={() => openAdd(null)} onTemplate={() => setTemplatesOpen(true)} />
        </PageActions>
        <div>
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
                card: "title",
                lead: (row: any) => <AcademyMark academy={{ academyId: row.schoolId, academyName: row.schoolName }} />,
                render: (name: string, row: any) => (
                  <span className={markStyle.nameCell}>
                    <AcademyMark academy={{ academyId: row.schoolId, academyName: row.schoolName }} />
                    {name}
                  </span>
                ),
                type: "text",
              },
              {
                text: i18n.t("admin:c.schoolId"),
                key: "schoolId",
                card: "sub",
                type: "text",
                textAlign: "center",
              },

              {
                text: i18n.t("admin:c.detail"),
                key: "detail",
                card: "open",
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
      </AcademyMenu>
      {templatesOpen && (
        <TemplatePage
          tab="pack"
          here={{
            kinds: STARTER_KINDS,
            apply: async (template) => {
              setTemplatesOpen(false);
              openAdd(template);
            },
          }}
          onClose={() => setTemplatesOpen(false)}
        />
      )}
      {addPopupActive && (
        <AddSchoolPopup
          template={starterPack}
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
