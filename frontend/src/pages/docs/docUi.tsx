import i18n from "i18n";
import { intlLocale } from "i18n/format";
import { schoolTimeZone } from "i18n/schoolTime";
/** 문서 화면의 작은 공용 조각: 나눔 단추, 결재 진행, 상태 표시. */
import { Fragment } from "react";
import { TDocIssue, TDocRequest } from "types/docIssues";
import { TApprovalApprover, TApprovalValueV2 } from "utils/approvalLine";
import { shownStepLabel } from "utils/approvalStepLabel";
import {
  ApprovalUserSearchInput,
  CirculationUserChips,
} from "pages/boards/altBoard/ApprovalCirculationPicker";
import style from "./docIssue.module.scss";

type SegProps<T extends string> = {
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
  label: string;
};

export function Seg<T extends string>({ value, options, onChange, label }: SegProps<T>) {
  return (
    <div className={style.seg} role="group" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** 결재 단계를 한 줄로: 끝난 단계·지금 단계·반려 */
export function ApprovalChain({ approval }: { approval?: TApprovalValueV2 }) {
  const steps = approval?.steps || [];
  if (!steps.length) return null;
  return (
    <span className={style.chain}>
      {steps.map((step, i) => {
        const cls =
          step.status === "approved"
            ? style.done
            : step.status === "rejected"
              ? style.stop
              : approval?.overallStatus === "pending" && i === approval.currentStep
                ? style.now
                : "";
        const who = step.approver?.userName ? ` ${step.approver.userName}` : "";
        return (
          <Fragment key={i}>
            {i > 0 && <em aria-hidden="true">›</em>}
            <span className={cls} title={`${shownStepLabel(step.label)}${who}`}>
              {shownStepLabel(step.label)}
            </span>
          </Fragment>
        );
      })}
    </span>
  );
}

const REQUEST_TAGS = {
  pending: ["pages:docs.tag.pending", style.warn],
  rejected: ["pages:docs.tag.rejected", style.bad],
  issued: ["pages:docs.tag.issued", style.ok],
  cancelled: ["pages:docs.tag.cancelled", ""],
  failed: ["pages:docs.tag.failed", style.bad],
} as const;

export const RequestTag = ({ status }: { status: TDocRequest["status"] }) => {
  const tag = REQUEST_TAGS[status];
  return <span className={`${style.tag} ${tag?.[1] ?? ""}`}>{tag ? i18n.t(tag[0]) : status}</span>;
};

export const IssueTag = ({ issue }: { issue: TDocIssue }) => {
  if (issue.status === "revoked") return <span className={`${style.tag} ${style.bad}`}>{i18n.t("pages:docs.tag.cancelled")}</span>;
  if (issue.status === "replaced") return <span className={style.tag}>{i18n.t("pages:docs.tag.prev")}</span>;
  if (issue.changed) return <span className={`${style.tag} ${style.warn}`}>{i18n.t("pages:docs.tag.changed")}</span>;
  return <span className={`${style.tag} ${style.ok}`}>{i18n.t("pages:docs.tag.latest")}</span>;
};

/** 요청·발급 날짜. 발급 문서는 학교의 기록이라 보는 사람의 브라우저가 아니라 학교 시각의 날짜다(시간대를 저장하지 않은 학원은 서울 — 전과 같다). */
export const shortDate = (value?: string) => {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString(intlLocale(), { timeZone: schoolTimeZone(), year: "numeric", month: "numeric", day: "numeric" });
};

type PersonPickProps = {
  value?: TApprovalApprover;
  candidates: TApprovalApprover[];
  label: string;
  onChange: (value?: TApprovalApprover) => void;
};

/** 한 사람 고르기: 고른 사람이 있으면 이름표, 없으면 검색 칸 */
export function PersonPick({ value, candidates, label, onChange }: PersonPickProps) {
  if (value?.userId) {
    return <CirculationUserChips users={[value]} onRemove={() => onChange(undefined)} />;
  }
  return <ApprovalUserSearchInput candidates={candidates} ariaLabel={label} placeholder={i18n.t("pages:docs.searchName")} onPick={onChange} />;
}

type PeoplePickProps = {
  value: TApprovalApprover[];
  candidates: TApprovalApprover[];
  label: string;
  onChange: (value: TApprovalApprover[]) => void;
};

/** 여러 사람 고르기(회람) */
export function PeoplePick({ value, candidates, label, onChange }: PeoplePickProps) {
  return (
    <div>
      <CirculationUserChips users={value} onRemove={(id) => onChange(value.filter((u) => u.userId !== id))} />
      <ApprovalUserSearchInput
        candidates={candidates}
        excludeIds={value.map((u) => u.userId)}
        ariaLabel={label}
        placeholder={i18n.t("pages:docs.searchName")}
        onPick={(u) => onChange([...value, u])}
      />
    </div>
  );
}

/** 목록의 문서번호. 숫자로만 된 번호는 「제 … 호」로, 학교가 글자를 넣은 번호는 그대로 보인다. */
export const issueNoText = (no: string) => (/^[\d\s./-]+$/.test(no) ? i18n.t("pages:docs.issueNo", { no }) : no);
