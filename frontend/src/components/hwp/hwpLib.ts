import lib from "./version.json";

/** 한글 라이브러리를 푼 곳(scripts/syncHwpLib.js) */
export const HWP_LIB = `${process.env.PUBLIC_URL || ""}/hwp-lib/${lib.version}`;
