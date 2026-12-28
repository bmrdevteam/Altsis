/** 공유한 주소(/boards?template=…)로 온 사람에게 그 템플릿을 연다. 창을 닫으면 주소에서 지운다. */
import { lazy, Suspense } from "react";
import { useLocation } from "react-router-dom";
import { useAppNavigate } from "hooks/useAppNavigate";
import type { TTemplate } from "types/template";
import { linkedTemplate } from "./templateLink";

const TemplatePage = lazy(() => import("./TemplatePage"));

/** @param onApplied 적용했다. 뒤의 목록을 다시 읽는다 */
const TemplateLink = ({ onApplied }: { onApplied?: (template: TTemplate) => void }) => {
  const { pathname, search, hash } = useLocation();
  const navigate = useAppNavigate();
  const id = linkedTemplate(search);
  if (!id) return null;
  const rest = new URLSearchParams(search);
  rest.delete("template");
  const left = rest.toString();
  const close = () => navigate(`${pathname}${left && `?${left}`}${hash}`, { replace: true });
  return (
    <Suspense fallback={null}>
      <TemplatePage key={id} tab="activity" templateId={id} onApplied={onApplied} onClose={close} />
    </Suspense>
  );
};

export default TemplateLink;
