import { ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import RibbonButton from "components/editorRibbon/RibbonButton";
import DocBarIcon from "components/markdown/docBarIcons";
import { ALERT_ERROR } from "hooks/useAPIv2";
import { saveBlob } from "utils/saveBlob";
import type { TSourceMode } from "./editorModes";
import SourcePrint from "./SourcePrint";
import { SOURCES, TSourceContent } from "./sources";

type Args = {
  mode: TSourceMode;
  title?: string;
  /** 지금 내용 */
  read: () => Promise<TSourceContent>;
};

/** 시트·발표·한글·홈페이지의 「파일」 탭 도구: 인쇄와 내려받기. layer는 탭이 바뀌어도 남아야 해서 따로 그린다. */
const useSourceFileTools = ({ mode, title = "", read }: Args): { tools: ReactNode; layer: ReactNode; print: () => void } => {
  const { t } = useTranslation("editor");
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState<TSourceContent | null>(null);

  const withContent = (work: (content: TSourceContent) => void | Promise<void>) => async () => {
    setBusy(true);
    try {
      await work(await read());
    } catch (error) {
      ALERT_ERROR(error);
    } finally {
      setBusy(false);
    }
  };
  const print = withContent(setPrinting);
  const download = withContent(async (content) => {
    const file = await SOURCES[mode].toFile(content, title.trim());
    saveBlob(file, file.name);
  });

  return {
    print,
    tools: (
      <>
        <RibbonButton icon={<DocBarIcon name="print" />} label={t("doc.print")} off={busy || printing !== null} onClick={print} />
        <RibbonButton icon={<DocBarIcon name="download" />} label={t(`mode.files.${mode}`)} title={t(`mode.download.${mode}`)} off={busy} onClick={download} />
      </>
    ),
    layer: printing !== null && <SourcePrint mode={mode} content={printing} title={title} onDone={() => setPrinting(null)} />,
  };
};

export default useSourceFileTools;
