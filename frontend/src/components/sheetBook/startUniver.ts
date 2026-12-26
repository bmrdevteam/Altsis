/** 시트 라이브러리(Univer)를 켜는 한 곳. 활동 기록 시트와 시트 문서가 함께 쓴다. 크기가 커서 시트를 열 때만 받는다. */
import { LocaleType, LogLevel, mergeLocales, Univer } from "@univerjs/core";
import { FUniver } from "@univerjs/core/lib/facade";
import type { UniverSheetsCorePreset } from "@univerjs/preset-sheets-core";
import { defaultTheme } from "@univerjs/themes";
import { primaryScale } from "./sheetTheme";

/** 엔진 생애 단계: 0 시작, 1 준비, 2 첫 그림, 3 안정 */
export const RENDERED = 2;
export const STEADY = 3;

type TLocale = Parameters<typeof mergeLocales>[0];

export type TUniverStart = {
  language: "ko" | "en";
  primary: string;
  dark?: boolean;
  presets: ReturnType<typeof UniverSheetsCorePreset>[];
  locales: { ko: TLocale[]; en: TLocale[] };
};

export const startUniver = ({ language, primary, dark = false, presets, locales }: TUniverStart) => {
  const locale = language === "ko" ? LocaleType.KO_KR : LocaleType.EN_US;
  const univer = new Univer({
    logLevel: LogLevel.WARN,
    locale,
    locales: { [locale]: mergeLocales(...locales[language]) },
    theme: { ...defaultTheme, primary: primaryScale(primary) },
    darkMode: dark,
  });
  for (const { plugins } of presets) {
    for (const entry of plugins) {
      if (Array.isArray(entry)) univer.registerPlugin(entry[0], entry[1]);
      else univer.registerPlugin(entry);
    }
  }
  return { univer, api: FUniver.newAPI(univer) };
};
