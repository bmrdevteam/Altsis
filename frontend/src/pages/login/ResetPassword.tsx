/**
 * 비밀번호 찾기(#2363). 주소에 token이 없으면 메일 요청, 있으면 새 비밀번호 입력.
 * 메일 요청은 아이디가 있든 없든 같은 안내를 보인다(서버도 같은 응답을 보낸다).
 */
import i18n from "i18n";
import { useGuestLocale } from "i18n/useGuestLocale";
import { useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Button from "components/button/Button";
import Input from "components/input/Input";
import Loading from "components/loading/Loading";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import style from "style/pages/login.module.scss";

const ResetPassword = () => {
  const { pid: academyId = "" } = useParams<"pid">();
  const ready = useGuestLocale(academyId);
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const navigate = useNavigate();
  const { UserAPI } = useAPIv2();

  const userIdRef = useRef<string>("");
  const passwordRef = useRef<string>("");
  const passwordAgainRef = useRef<string>("");
  const [notice, setNotice] = useState<string>("");
  const [busy, setBusy] = useState<boolean>(false);

  const toLogin = () => navigate(`/${academyId}/login`, { replace: true });

  const requestMail = async () => {
    if (userIdRef.current.trim() === "") {
      setNotice(i18n.t("common:login.idRequiredDot"));
      return;
    }
    setBusy(true);
    try {
      await UserAPI.CPasswordReset({
        data: { academyId, userId: userIdRef.current.trim() },
      });
      setNotice(i18n.t("common:login.mailSent"));
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (passwordRef.current !== passwordAgainRef.current) {
      setNotice(i18n.t("common:login.passwordMismatch"));
      return;
    }
    setBusy(true);
    try {
      await UserAPI.UPasswordReset({
        data: { academyId, token: token ?? "", password: passwordRef.current },
      });
      alert(i18n.t("common:login.saved"));
      toLogin();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return <Loading height="100vh" />;

  return (
    <div className={style.section}>
      <div className={style.container}>
        <div className={style.title}>
          {token ? i18n.t("common:login.newPassword") : i18n.t("common:login.findPassword")}
        </div>
        <div style={{ display: "flex", gap: "12px", flexDirection: "column" }}>
          <p className={style.error} role="status">
            {notice}
          </p>
          {token ? (
            <>
              <Input
                label={i18n.t("common:login.password")}
                autoComplete="new-password"
                type="password"
                required
                onChange={(e: any) => {
                  passwordRef.current = e.target.value;
                }}
                style={{ borderRadius: "8px" }}
              />
              <Input
                label={i18n.t("common:login.again")}
                autoComplete="new-password"
                type="password"
                required
                onChange={(e: any) => {
                  passwordAgainRef.current = e.target.value;
                }}
                style={{ borderRadius: "8px" }}
              />
              <Button
                onClick={savePassword}
                disabled={busy}
                style={{ borderRadius: "8px" }}
              >
                {i18n.t("common:login.save")}
              </Button>
            </>
          ) : (
            <>
              <Input
                label={i18n.t("common:login.id")}
                autoComplete="username"
                required
                onChange={(e: any) => {
                  userIdRef.current = e.target.value;
                }}
                style={{ borderRadius: "8px" }}
              />
              <Button
                onClick={requestMail}
                disabled={busy}
                style={{ borderRadius: "8px" }}
              >
                {i18n.t("common:login.getMail")}
              </Button>
            </>
          )}
        </div>
        <div style={{ height: "8px" }}></div>
        <Button
          type="ghost"
          onClick={toLogin}
          style={{ borderRadius: "8px", height: "42px" }}
        >
          {i18n.t("common:login.signIn")}
        </Button>
      </div>
    </div>
  );
};

export default ResetPassword;
