/** 보드 문서의 「샘플」 창. 견본을 그리는 코드가 커서 창을 열 때만 읽는다. */
import { lazy, Suspense } from "react";
import { useAuth } from "contexts/authContext";
import type { TDocStart } from "../postMode/docStart";

const SamplePicker = lazy(() => import("components/samples/SamplePicker"));

type Props = {
  open: boolean;
  onStart: (start: TDocStart) => void;
  onClose: () => void;
};

const DocSampleDialog = ({ open, onStart, onClose }: Props) => {
  const { currentSchool } = useAuth();
  if (!open) return null;
  return (
    <Suspense fallback={null}>
      <SamplePicker school={currentSchool?.schoolName} onStart={onStart} onClose={onClose} />
    </Suspense>
  );
};

export default DocSampleDialog;
