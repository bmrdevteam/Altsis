/**
 * @file Settings Page tab - ResetSettings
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
import React from "react";
import Button from "components/button/Button";
import style from "style/pages/settings/settings.module.scss";

type Props = {};

const ResetSettings = (props: Props) => {
  
  return (
    <div className={style.settings_container}>
      <div className={style.container_title}>{i18n.t("settings:title")}</div>

      <div className={style.setting_item}>
        <div className={style.info}>
          <label className={style.label}>{i18n.t("settings:reset.label")}</label>
          <span className={style.description}>
            {i18n.t("settings:reset.help")}
          </span>
        </div>
        <div className={style.controls} style={{ alignItems: "center" }}>
          <Button
            type={"ghost"}
            style={{
              borderRadius: "4px",
              height: "32px",
              background: "var(--color-r3)",
              color: "var(--accent-6)",
              fontWeight: 600,
            }}
          >
            {i18n.t("settings:reset.button")}
          </Button>
        </div>
      </div>
    </div>
  );
};

export default ResetSettings;
