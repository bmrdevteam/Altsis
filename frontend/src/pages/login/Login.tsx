/**
 * @file login Page
 *
 * @author seedlessapple <luminousseedlessapple@gmail.com>
 *
 * -------------------------------------------------------
 *
 * IN PRODUCTION
 * Login page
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
 *
 */

import i18n from "i18n";
import { getGuestAcademy, setGuestAcademy, useGuestAcademy } from "i18n/guestAcademy";
import { guestAcademyId } from "i18n/useGuestLocale";
import { useEffect, useRef, useState } from "react";
import style from "style/pages/login.module.scss";
import Button from "components/button/Button";
import { useNavigate, useParams } from "react-router-dom";
import { useCookies } from "react-cookie";
import Svg from "../../assets/svg/Svg";
import altsisLogo from "../../assets/img/altsis-logo.png";

import axios from "axios";

import Input from "components/input/Input";
import Loading from "components/loading/Loading";

import useAPIv2, { ALERT_ERROR } from "hooks/useAPIv2";
import { GoogleLoginBtn } from "hooks/useGoogleLogin";
import { pathAfterLogin } from "utils/loginReturn";

/**
 *
 * login page
 *
 * @returns login page
 *
 * @example <Login/>
 *
 *
 */

const Login = () => {
  /**
   * the page id - to check which academy the user wants to login
   */
  const { pid } = useParams<"pid">();
  const [formData, setFormData] = useState<{}>({
    username: "",
    password: "",
    usernameInputValid: true,
    passwordInputValid: true,
    errorMsg: "",
  });
  /**
   * userId and password input
   */
  const userIdRef = useRef<string>("");
  const passwordRef = useRef<string>("");

  /**
   * username and password input valid state
   */
  const [userIdInputValid, setUserIdInputValid] = useState<boolean>(true);
  const [passwordInputValid, setPasswordInputValid] = useState<boolean>(true);

  /**
   * to display error messages to the user
   */
  const [errorMessage, setErrorMessage] = useState<string>("");

  /**
   * cookies hook
   * {@link https://www.npmjs.com/package/react-cookie}
   */
  const [cookies, setCookie, removeCookie] = useCookies(["academyId"]);

  /**
   * 로그인할 학원. 읽을 때까지 입력 칸을 그리지 않는다: 학원을 모르면 로그인할 수 없고,
   * 학원을 읽으면 이름과 언어가 정해지며 화면이 새로 그려져 쓰던 글이 지워진다.
   */
  const wantedId = guestAcademyId(pid, cookies.academyId);
  const guest = useGuestAcademy();
  const academy = guest?.academyId === wantedId ? guest : null;

  /**
   * react-router navigation
   */
  const navigate = useNavigate();
  const { AcademyAPI, UserAPI } = useAPIv2();

  /** Date for setting the cookie expire date  */
  var date = new Date();
  /** */
  date.setFullYear(date.getFullYear() + 1);

  const loadAcademyData = async (academyId: string) => {
    AcademyAPI.RAcademy({ query: { academyId } })
      .then(({ academy }) => {
        setCookie("academyId", academy.academyId, {
          path: "/",
          expires: date,
        });
        setGuestAcademy(academy);
      })
      .catch((err) => {
        ALERT_ERROR(err);
        if (err?.response?.status === 404) removeCookie("academyId"); // 서버에 닿지 않은 때는 아카데미 ID를 지키고, 없는 아카데미일 때만 지운다(#2667)
        navigate(`/login`, { replace: true });
      });
  };

  // 로그인한 사람은 여기 오기 전에 라우터가 첫 화면으로 보낸다(AuthProvider가 이미 확인했다).
  useEffect(() => {
    if (!wantedId) navigate(`/login`, { replace: true });
    else if (getGuestAcademy()?.academyId !== wantedId) loadAcademyData(wantedId);
  }, [wantedId]);

  if (!academy) return <Loading height="100vh" />;
  const { academyId, academyName } = academy;

  const onLoginSubmit = async () => {
    try {
      if (userIdRef.current.trim() === "") {
        alert(i18n.t("common:login.idRequired"));
        return;
      }
      if (passwordRef.current.trim() === "") {
        alert(i18n.t("common:login.passwordRequired"));
        return;
      }
      await UserAPI.LoginLocal({
        data: {
          academyId,
          userId: userIdRef.current,
          password: passwordRef.current,
        },
      });
      window.location.replace(pathAfterLogin(academyId));
    } catch (err: any) {
      ALERT_ERROR(err);
      switch (err.response?.data?.message) {
        case "USER_NOT_FOUND":
          setUserIdInputValid(false);
          break;
        case "PASSWORD_INCORRECT":
          setUserIdInputValid(true);
          setPasswordInputValid(false);
          break;
      }
    }
  };

  return (
    <>
      <div className={style.section}>
        <div className={style.container}>
          <div className={style.eyebrow}>Altsis</div>
          <div className={style.title}>{academyName}</div>
          <div
            style={{ display: "flex", gap: "12px", flexDirection: "column" }}
          >
            <p className={style.error}>{errorMessage}</p>

            <Input
              invalid={!userIdInputValid}
              label={i18n.t("common:login.id")}
              autoComplete="username"
              placeholder={i18n.t("common:login.idPlaceholder")}
              onChange={(e: any) => {
                userIdRef.current = e.target.value;
              }}
              required
              style={{ borderRadius: "8px" }}
            />
            <Input
              invalid={!passwordInputValid}
              label={i18n.t("common:login.password")}
              autoComplete="current-password"
              placeholder={i18n.t("common:login.passwordPlaceholder")}
              onChange={(e: any) => {
                passwordRef.current = e.target.value;
              }}
              onKeyDown={(e: any) => {
                if (
                  userIdRef.current !== "" &&
                  passwordRef.current !== "" &&
                  e.key === "Enter"
                ) {
                  onLoginSubmit();
                }
              }}
              type="password"
              required
              style={{ borderRadius: "8px" }}
            />
            <button
              type="button"
              className={style.text_link}
              onClick={() => {
                navigate(`/${academyId}/reset-password`);
              }}
            >
              {i18n.t("common:login.findPassword")}
            </button>

            <Button onClick={onLoginSubmit} style={{ borderRadius: "8px" }}>
              {i18n.t("common:login.signIn")}
            </Button>
          </div>
          <div style={{ height: "8px" }}></div>

          <Button
            type="ghost"
            onClick={() => {
              navigate("/login", { replace: false });
            }}
            style={{ borderRadius: "8px", height: "42px" }}
          >
            {i18n.t("common:login.otherAcademy")}
          </Button>
          <div style={{ height: "8px" }}></div>
          <GoogleLoginBtn academyId={academyId} />
        </div>
      <div className={style.container_logo}>
        <div className={style.links}>
          <button
            type="button"
            className={style.guide_link}
            onClick={() => navigate("/guide")}
            title={i18n.t("common:login.guide")}
            aria-label={i18n.t("common:login.guide")}
          >
            <img src={altsisLogo} alt="" width={40} height={35} />
          </button>
          <div
            className={style.logo}
            onClick={() => {
              window.open("https://github.com/bmrdevteam/Altsis", "_blank");
            }}
          >
            <Svg
              type={"github"}
              width="40px"
              height="40px"
              style={{ textAlign: "center" }}
            />
          </div>
        </div>
      </div>
      </div>
    </>
  );
};

export default Login;
