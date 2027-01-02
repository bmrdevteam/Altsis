/** 낸 응답을 「출력」에 채워 문서 한 장으로 보인다. 결재 창, 기록, 내 응답, 쓰는 화면, 인쇄가 함께 쓴다. */
import { useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuth } from "contexts/authContext";
import { MarkdownWysiwygView } from "components/markdown";
import { OutputApproval, OutputField } from "components/markdown/extensions/outputNodes";
import type { TActivityOutput } from "types/altForm";
import { PAGE_SETUP_ATTR } from "utils/pageSetup";
import { NO_PRINT_CLASS } from "utils/printArea";
import { fillOutput, TOutputField } from "utils/activityOutput/fill";
import { paperTone } from "utils/activityOutput/tone";
import { outputLocale, outputWord, TSubmitterClass } from "utils/activityOutput/locale";
import FormFileAnswerList from "../FormFileAnswerList";
import type { TFormFileRef } from "../formFilePreview";
import useAnswerImages from "./useAnswerImages";
import usePaperZoom from "./usePaperZoom";
import style from "./output.module.scss";

type Props = {
  output: TActivityOutput;
  fields: TOutputField[];
  data: Record<string, any>;
  submitter?: string;
  /** 낼 때의 학년과 반 */
  submitterClass?: TSubmitterClass | null;
  submittedAt?: string | null;
  /** 로그인하지 않은 화면(접수증)이 준다. 없으면 지금 학교 */
  school?: string;
  /** 있으면 낸 파일을 문서 아래에 늘어놓는다 */
  onPreview?: (file: TFormFileRef) => void;
};

const ActivityOutputView = ({ output, fields, data, submitter, submitterClass, submittedAt, school, onPreview }: Props) => {
  const { t } = useTranslation("forms");
  const auth = useAuth() as ReturnType<typeof useAuth> | null;
  const schoolName = school ?? auth?.currentSchool?.schoolName;
  const images = useAnswerImages(data);
  const frameRef = useRef<HTMLDivElement>(null);
  const zoom = usePaperZoom(frameRef);
  const extensions = useMemo(() => [OutputField, OutputApproval.configure({ approvalName: outputWord(outputLocale(output.content), "approval") })], [output.content]);
  const content = useMemo(
    () => fillOutput(output.content, { fields, data: data || {}, schoolName, submitter, submitterClass, submittedAt, images }),
    [output.content, fields, data, schoolName, submitter, submitterClass, submittedAt, images],
  );
  const tone = useMemo(() => paperTone(output.content), [output.content]);
  const files = fields.filter((field) => field.type === "file" && Array.isArray(data?.[field._id]) && data[field._id].length > 0);

  return (
    <div className={style.view} ref={frameRef}>
      <div className={style.paper} style={{ ...tone, ...(zoom < 1 && { zoom }) }} data-toned={tone ? "" : undefined} data-output-paper>
        <MarkdownWysiwygView content={content} runApps={false} extraExtensions={extensions} />
        {/* 용지를 정하지 않은 문서도 보통 여백으로 인쇄한다(utils/printArea) */}
        <div {...{ [PAGE_SETUP_ATTR]: "" }} hidden />
      </div>
      {onPreview && files.length > 0 && (
        <section className={`${style.files} ${NO_PRINT_CLASS}`} aria-label={t("output.attachments")}>
          {files.map((field) => (
            <div key={field._id}>
              <strong>{field.label}</strong>
              <FormFileAnswerList items={data[field._id]} onPreview={onPreview} />
            </div>
          ))}
        </section>
      )}
    </div>
  );
};

export default ActivityOutputView;
