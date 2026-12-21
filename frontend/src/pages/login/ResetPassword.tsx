/**
 * 비밀번호 찾기(#2363). 주소에 token이 없으면 메일 요청, 있으면 새 비밀번호 입력.
 * 메일 요청은 아이디가 있든 없든 같은 안내를 보인다(서버도 같은 응답을 보낸다).
 */
import { useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import Button from "components/button/Button";
import Input from "components/input/Input";
import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import style from "style/pages/login.module.scss";

const ResetPassword = () => {
  const { pid: academyId = "" } = useParams<"pid">();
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
      setNotice("아이디를 입력해주세요.");
      return;
    }
    setBusy(true);
    try {
      await UserAPI.CPasswordReset({
        data: { academyId, userId: userIdRef.current.trim() },
      });
      setNotice("메일을 보냈습니다.");
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  const savePassword = async () => {
    if (passwordRef.current !== passwordAgainRef.current) {
      setNotice("비밀번호가 서로 다릅니다.");
      return;
    }
    setBusy(true);
    try {
      await UserAPI.UPasswordReset({
        data: { academyId, token: token ?? "", password: passwordRef.current },
      });
      alert("저장되었습니다.");
      toLogin();
    } catch (err) {
      ALERT_ERROR(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={style.section}>
      <div className={style.container}>
        <div className={style.title}>
          {token ? "새 비밀번호" : "비밀번호 찾기"}
        </div>
        <div style={{ display: "flex", gap: "12px", flexDirection: "column" }}>
          <p className={style.error} role="status">
            {notice}
          </p>
          {token ? (
            <>
              <Input
                label="비밀번호"
                type="password"
                required
                onChange={(e: any) => {
                  passwordRef.current = e.target.value;
                }}
                style={{ borderRadius: "8px" }}
              />
              <Input
                label="한 번 더"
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
                저장
              </Button>
            </>
          ) : (
            <>
              <Input
                label="아이디"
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
                메일 받기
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
          로그인
        </Button>
      </div>
    </div>
  );
};

export default ResetPassword;
