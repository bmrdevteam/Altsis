import i18n from "i18n";
import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import dialog from "components/editorRibbon/dialog.module.scss";
import { PAGE_MARGINS, PAGE_NUMBERS, TPageMargin, TPageNumber } from "utils/pageSetup";
import { documentPageSetup } from "./extensions/pageNodes";
import { useEditorChromeTick } from "./hooks/useEditorChromeTick";

const MARGINS = Object.keys(PAGE_MARGINS) as TPageMargin[];

/** 용지 모양. 고르는 대로 바뀌고, 머리글과 바닥글은 칸을 떠날 때 한 번에 넣는다 */
const PageSetupForm = ({ editor }: { editor: Editor }) => {
  useEditorChromeTick(editor);
  const setup = documentPageSetup(editor.state.doc);
  const [typing, setTyping] = useState<{ header?: string; footer?: string }>({});
  // 칸에 커서를 둔 채 판을 닫아도 적은 것이 남는다
  const left = useRef(typing);
  left.current = typing;
  useEffect(
    () => () => {
      const written = Object.fromEntries(Object.entries(left.current).filter(([, text]) => text !== undefined));
      if (Object.keys(written).length && !editor.isDestroyed) editor.commands.setPageSetup(written);
    },
    [editor],
  );
  const line = (name: "header" | "footer") => (
    <input
      aria-label={i18n.t(`editor:paper.${name}`)}
      placeholder={i18n.t(`editor:paper.${name}`)}
      value={typing[name] ?? setup[name]}
      onChange={(event) => setTyping({ ...typing, [name]: event.target.value })}
      onBlur={() => {
        if (typing[name] !== undefined && typing[name] !== setup[name]) editor.commands.setPageSetup({ [name]: typing[name] });
        setTyping({ ...typing, [name]: undefined });
      }}
      onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
    />
  );
  return (
    <div className={dialog.form}>
      <label className={dialog.row}>
        {i18n.t("editor:sheet.printPaper")}
        <select value={setup.landscape ? "landscape" : "portrait"} onChange={(event) => editor.commands.setPageSetup({ landscape: event.target.value === "landscape" })}>
          <option value="portrait">{i18n.t("editor:sheet.printPapers.portrait")}</option>
          <option value="landscape">{i18n.t("editor:sheet.printPapers.landscape")}</option>
        </select>
      </label>
      <label className={dialog.row}>
        {i18n.t("editor:paper.margin")}
        <select value={setup.margin} onChange={(event) => editor.commands.setPageSetup({ margin: event.target.value as TPageMargin })}>
          {MARGINS.map((one) => (
            <option key={one} value={one}>
              {i18n.t(`editor:paper.margins.${one}`)}
            </option>
          ))}
        </select>
      </label>
      <label className={dialog.row}>
        {i18n.t("editor:slides.pageNumbers")}
        <select value={setup.number} onChange={(event) => editor.commands.setPageSetup({ number: event.target.value as TPageNumber })}>
          {PAGE_NUMBERS.map((one) => (
            <option key={one} value={one}>
              {i18n.t(`editor:paper.numbers.${one}`)}
            </option>
          ))}
        </select>
      </label>
      {line("header")}
      {line("footer")}
    </div>
  );
};

export default PageSetupForm;
