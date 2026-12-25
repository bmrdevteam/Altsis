/**
 * @file Academy Add Popup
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
import { useRef, useState } from "react";
import { ALERT_ERROR } from "hooks/useAPIv2";
import useTemplateAPI from "hooks/useTemplateAPI";

// components
import Button from "components/button/Button";
import Popup from "components/popup/Popup";
import Input from "components/input/Input";
import Textarea from "components/textarea/Textarea";
import { validate } from "functions/functions";
import { TAcademy } from "types/academies";
import { TUser } from "types/users";
import Callout from "components/callout/Callout";
import PackResult from "components/template/PackResult";
import { TStarterReport } from "types/template";
import StarterPackPicker from "./starter/StarterPackPicker";
import { TStarterDraft, starterAskOf, starterProblem } from "./starter/starter";
import starterStyle from "./starter/starter.module.scss";

type Props = {
  setPopupActive: React.Dispatch<React.SetStateAction<boolean>>;
  setIsLoading: React.Dispatch<React.SetStateAction<boolean>>;
};

type TAdmin = TUser & { password: string };

const getInfoText = (academy: TAcademy, admin: TAdmin) => {
  const info = new Map<String, String>([
    [i18n.t("owner:col.academyId"), academy.academyId],
    [i18n.t("owner:col.academyName"), academy.academyName],
    [i18n.t("owner:col.adminId"), academy.adminId],
    [i18n.t("owner:col.adminName"), academy.adminName],
    [i18n.t("owner:col.adminPassword"), admin.password],
  ]);
  if (academy.email) {
    info.set(i18n.t("owner:col.email"), academy.email);
  }
  if (academy.tel) {
    info.set(i18n.t("owner:col.tel"), academy.tel);
  }

  return JSON.stringify(Object.fromEntries(info), null, 2);
};

/** 시작 양식을 적용한 결과(#2798): 들어간 것 · 건너뛴 것 · 실패한 것. 결과 없이 멈췄으면 어디서 멈췄는지 */
const StarterResult = ({ report }: { report?: TStarterReport }) =>
  report ? (
    <div className={starterStyle.result}>
      <div className={starterStyle.resultTitle}>
        {i18n.t("owner:starter.title")} · {report.template.title}
      </div>
      {report.stoppedAt && (
        <div className={starterStyle.stopped} role="alert">
          {i18n.t(`owner:starter.stopped.${report.stoppedAt}`)}
        </div>
      )}
      {report.result && <PackResult result={report.result} />}
    </div>
  ) : null;

const Academies = (props: Props) => {
  const TemplateAPI = useTemplateAPI();
  const academyRef = useRef<{ [key: string]: string }>({});
  const [isLoading, setIsLoading] = useState<boolean>(false);
  /** 시작 양식(#2798). null이면 빈 학원 */
  const [starter, setStarter] = useState<TStarterDraft | null>(null);
  /** 첫 학교의 ID·이름을 비웠을 때 쓰는 값: 학원의 ID·이름 */
  const [schoolFallback, setSchoolFallback] = useState({
    schoolId: "",
    schoolName: "",
  });
  const [resStarter, setResStarter] = useState<TStarterReport | undefined>();

  const [resPopupActive, setResPopupActive] = useState<boolean>(false);
  const [resAcademy, setResAcademy] = useState<TAcademy | undefined>();
  const [resAdmin, setResAdmin] = useState<TAdmin | undefined>();

  const handleCreateAcademy = async () => {
    /* validate */

    // validate required fields
    for (let val of [
      { field: "academyId", required: "owner:add.required.academyId", invalid: "owner:add.invalid.academyId" },
      { field: "academyName", required: "owner:add.required.academyName", invalid: "owner:add.invalid.academyName" },
      { field: "adminId", required: "owner:add.required.adminId", invalid: "owner:add.invalid.adminId" },
      { field: "adminName", required: "owner:add.required.adminName", invalid: "owner:add.invalid.adminName" },
    ] as const) {
      if (!academyRef.current[val.field]) {
        alert(i18n.t(val.required));
        return;
      }
      if (!validate(val.field, academyRef.current[val.field])) {
        alert(i18n.t(val.invalid));
        return;
      }
    }

    // validate optional fields
    for (let val of [
      { field: "email", invalid: "owner:add.invalid.email" },
      { field: "tel", invalid: "owner:add.invalid.tel" },
    ] as const) {
      if (
        academyRef.current[val.field] &&
        !validate(val.field, academyRef.current[val.field])
      ) {
        alert(i18n.t(val.invalid));
        return;
      }
    }

    const starterAsk = starter
      ? starterAskOf(starter, {
          schoolId: academyRef.current.academyId,
          schoolName: academyRef.current.academyName,
        })
      : undefined;
    const problem = starterAsk && starterProblem(starterAsk);
    if (problem) {
      alert(i18n.t(problem));
      return;
    }

    try {
      const {
        academy,
        admin,
        starter: started,
      } = await TemplateAPI.CAcademyWithStarter({
        data: {
          academyId: academyRef.current.academyId,
          academyName: academyRef.current.academyName,
          adminId: academyRef.current.adminId,
          adminName: academyRef.current.adminName,
          email:
            academyRef.current.email && academyRef.current.email !== ""
              ? academyRef.current.email
              : undefined,
          tel:
            academyRef.current.tel && academyRef.current.tel !== ""
              ? academyRef.current.tel
              : undefined,
          starter: starterAsk,
        },
      });

      alert(SUCCESS_MESSAGE);

      setResAcademy(academy);
      setResAdmin(admin);
      setResStarter(started);

      setResPopupActive(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  return (
    <>
      <Popup
        setState={props.setPopupActive}
        closeBtn
        title={i18n.t("owner:add.title")}
        contentScroll
        style={{ maxWidth: "820px", width: "100%" }}
      >
        <div className={starterStyle.bar}>
          <Button
            type={"ghost"}
            disabled={isLoading}
            onClick={() => {
              setIsLoading(true);
              handleCreateAcademy().finally(() => setIsLoading(false));
            }}
            style={{
              borderRadius: "4px",
              height: "32px",
              boxShadow: "rgba(0, 0, 0, 0.1) 0px 1px 2px 0px",
            }}
          >
            {i18n.t("owner:action.create")}
          </Button>
        </div>
        <div className={starterStyle.layout}>
          <div className={starterStyle.column}>
            <Input
              appearence="flat"
              label={i18n.t("owner:col.academyId")}
              required={true}
              onChange={(e: any) => {
                academyRef.current.academyId = e.target.value;
                setSchoolFallback((prev) => ({
                  ...prev,
                  schoolId: e.target.value,
                }));
              }}
              placeholder={i18n.t("owner:add.idHint")}
            />
            <Input
              appearence="flat"
              label={i18n.t("owner:col.academyName")}
              required={true}
              onChange={(e: any) => {
                academyRef.current.academyName = e.target.value;
                setSchoolFallback((prev) => ({
                  ...prev,
                  schoolName: e.target.value,
                }));
              }}
              placeholder={i18n.t("owner:add.nameHint")}
            />
            <Input
              appearence="flat"
              label={i18n.t("owner:col.adminId")}
              required={true}
              onChange={(e: any) => {
                academyRef.current.adminId = e.target.value;
              }}
              placeholder={i18n.t("owner:add.adminIdHint")}
            />
            <Input
              appearence="flat"
              label={i18n.t("owner:col.adminName")}
              required={true}
              onChange={(e: any) => {
                academyRef.current.adminName = e.target.value;
              }}
              placeholder={i18n.t("owner:add.nameHint")}
            />
            <Input
              appearence="flat"
              label="email"
              onChange={(e: any) => {
                academyRef.current.email = e.target.value;
              }}
              placeholder="ex) asdfasdf@asdf.com"
            />
            <Input
              appearence="flat"
              label="tel"
              onChange={(e: any) => {
                academyRef.current.tel = e.target.value;
              }}
              placeholder="ex) 000-0000-0000"
            />
          </div>
          <StarterPackPicker
            value={starter}
            onChange={setStarter}
            fallback={schoolFallback}
            disabled={isLoading}
          />
        </div>
      </Popup>
      {resPopupActive && resAcademy && resAdmin && (
        <Popup
          setState={() => {
            props.setPopupActive(false);
            props.setIsLoading(true);
          }}
          style={{ maxWidth: "1000px", width: "100%" }}
          closeBtn
          contentScroll
          title={i18n.t("owner:add.done")}
        >
          {/* 창의 본문은 세로로 늘어놓는 틀이라, 길어지면 줄어들지 않게 한 덩어리로 묶는다 */}
          <div style={{ paddingBottom: "24px" }}>
            <Callout
              type={"warning"}
              showIcon
              title={i18n.t("owner:add.passwordOnce")}
            />
            <div style={{ marginTop: "24px" }}>
              <div style={{ display: "flex", gap: "24px" }}>
                <Textarea
                  rows={10}
                  label={i18n.t("owner:add.result")}
                  placeholder={i18n.t("owner:add.result")}
                  defaultValue={getInfoText(resAcademy, resAdmin)}
                />
              </div>
            </div>
            <StarterResult report={resStarter} />
          </div>
        </Popup>
      )}
    </>
  );
};

export default Academies;
