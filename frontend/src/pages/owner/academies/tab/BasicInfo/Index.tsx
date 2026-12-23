/**
 * @file Academy Pid Page Tab Item - BasicInfo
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
import { useEffect, useRef, useState } from "react";
import Button from "components/button/Button";
import Input from "components/input/Input";

import useAPIv2 from "hooks/useAPIv2";
import { validate } from "functions/functions";
import { ALERT_ERROR } from "hooks/useAPIv2";
import LanguageSetting from "./LanguageSetting";

type Props = {
  academyData: any;
  setAcademyData: React.Dispatch<any>;
};

const Academy = (props: Props) => {
  const { AcademyAPI } = useAPIv2();

  const [refresh, setRefresh] = useState<boolean>(false);

  const academyRef = useRef<{ [key: string]: string }>({});

  const onClickUpdateEmailHandler = async () => {
    let email: string | undefined = academyRef.current.email.trim();
    if (email === "") email = undefined;

    /* validate */
    if (email && !validate("email", email)) {
      alert(i18n.t("owner:invalidFormat"));
      return;
    }

    try {
      const { academy } = await AcademyAPI.UAcademyEmail({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          email,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
      setRefresh(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickUpdateTelHandler = async () => {
    let tel: string | undefined = academyRef.current.tel.trim();
    if (tel === "") tel = undefined;

    /* validate */
    if (tel && !validate("tel", tel)) {
      alert(i18n.t("owner:invalidFormat"));
      return;
    }

    try {
      const { academy } = await AcademyAPI.UAcademyTel({
        params: {
          academyId: props.academyData.academyId,
        },
        data: {
          tel,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
      setRefresh(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickActivateHandler = async () => {
    if (!window.confirm(i18n.t("owner:basic.confirmActivate"))) return;
    try {
      const { academy } = await AcademyAPI.UActivateAcademy({
        params: {
          academyId: props.academyData.academyId,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
      setRefresh(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  const onClickInactivateHandler = async () => {
    if (
      !window.confirm(
        i18n.t("owner:basic.confirmDeactivate")
      )
    )
      return;
    try {
      const { academy } = await AcademyAPI.UInactivateAcademy({
        params: {
          academyId: props.academyData.academyId,
        },
      });
      alert(SUCCESS_MESSAGE);
      props.setAcademyData(academy);
      setRefresh(true);
    } catch (err) {
      ALERT_ERROR(err);
    }
  };

  useEffect(() => {
    if (refresh) {
      setRefresh(false);
    }

    return () => {};
  }, [refresh]);

  return !refresh ? (
    <div>
      <div
        style={{
          marginTop: "24px",
          display: "flex",
          gap: "24px",
          flexDirection: "column",
        }}
      >
        <Input
          appearence="flat"
          label={i18n.t("owner:col.adminId")}
          required
          defaultValue={props.academyData.adminId}
          disabled
        />
        <Input
          appearence="flat"
          label={i18n.t("owner:col.adminName")}
          required
          defaultValue={props.academyData.adminName}
          disabled
        />

        <div style={{ display: "flex", gap: "12px", alignItems: "end" }}>
          <Input
            appearence="flat"
            label={i18n.t("owner:col.email")}
            placeholder="ex) asdfasdf@asdf.com"
            defaultValue={props.academyData.email}
            onChange={(e: any) => (academyRef.current.email = e.target.value)}
          />
          <Button type="ghost" onClick={onClickUpdateEmailHandler}>
            {i18n.t("owner:action.edit")}
          </Button>
        </div>

        <div style={{ display: "flex", gap: "12px", alignItems: "end" }}>
          <Input
            appearence="flat"
            label={i18n.t("owner:col.tel")}
            placeholder="ex) 000-0000-0000"
            defaultValue={props.academyData.tel}
            onChange={(e: any) => (academyRef.current.tel = e.target.value)}
          />
          <Button type="ghost" onClick={onClickUpdateTelHandler}>
            {i18n.t("owner:action.edit")}
          </Button>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          gap: "24px",
          marginTop: "24px",
        }}
      >
        <Input
          appearence="flat"
          label={i18n.t("owner:col.createdUtc")}
          defaultValue={props.academyData.createdAt}
          disabled
        />
      </div>
      <div style={{ display: "flex", gap: "24px", marginTop: "24px" }}>
        <Input
          appearence="flat"
          label={i18n.t("owner:col.updatedUtc")}
          defaultValue={props.academyData.updatedAt}
          disabled
        />
      </div>
      <div style={{ marginTop: "24px" }}></div>
      {props.academyData.isActivated ? (
        <Button
          type={"ghost"}
          style={{
            borderRadius: "4px",
            height: "32px",
          }}
          onClick={onClickInactivateHandler}
        >
          {i18n.t("owner:action.deactivate")}
        </Button>
      ) : (
        <Button
          type={"ghost"}
          style={{
            borderRadius: "4px",
            height: "32px",
          }}
          onClick={onClickActivateHandler}
        >
          {i18n.t("owner:action.activate")}
        </Button>
      )}
      <LanguageSetting
        academyData={props.academyData}
        setAcademyData={props.setAcademyData}
      />
    </div>
  ) : (
    <></>
  );
};

export default Academy;
