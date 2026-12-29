/**
 * @file Home Page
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
 * @version 2.0
 *
 */

import React from "react";
import style from "../../style/pages/home.module.scss";
import Calendar from "components/calendarV2/Calendar";
import { useTheme } from "contexts/themeContext";

const Home = () => {
  // 새 디자인은 달력을 카드로 띄우므로 페이지 바탕색을 그대로 둔다
  const isModernStyle = useTheme().designStyle === "modern";
  return (
    <>
      <div
        className={style.section}
        style={isModernStyle ? undefined : { backgroundColor: "white" }}
      >
        <Calendar />
      </div>
    </>
  );
};

export default Home;
