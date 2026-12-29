import i18n from "i18n";
import React, { useState } from "react";
import Button from "components/button/Button";
import style from "style/pages/settings/settings.module.scss";
import Svg from "assets/svg/Svg";

type Props = {};

const NavbarSettings = (props: Props) => {
  const [editNavbarSeason, setEditNavbarSeason] = useState<boolean>(false);
  return (
    <>
      <div className={style.settings_container}>
        <div className={style.container_title}>{i18n.t("settings:navbar.title")}</div>

        <div className={style.setting_item}>
          <div className={style.info}>
            <label className={style.label}>{i18n.t("settings:navbar.season")}</label>
            <span className={style.description}>
              {i18n.t("settings:navbar.seasonHelp")}
            </span>
          </div>
          <div className={style.controls} style={{ alignItems: "center" }}>
            <div
              style={{
                cursor: "pointer",
                fill: "var(--accent-3)",
                padding: "4px",
              }}
              onClick={() => {}}
            >
              <Svg type="chevronRight" />
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default NavbarSettings;
