/** 보드·AI·목표 화면의 맨 위 스위치. 꺼져 있으면 그 아래 설정을 감춘다 */
import { ReactNode } from "react";
import FeatureSwitches from "components/featureSwitches/FeatureSwitches";
import { TSchool } from "types/schools";
import useSchoolFeatures, { SchoolFeatureKey, SetSchool } from "../useSchoolFeatures";

type Props = {
  feature: SchoolFeatureKey;
  schoolData: TSchool;
  setSchoolData: SetSchool;
  children?: ReactNode;
};

const SchoolFeatureToggle = ({ feature, schoolData, setSchoolData, children }: Props) => {
  const features = useSchoolFeatures({ schoolData, setSchoolData });
  return (
    <>
      <FeatureSwitches features={[features[feature]]} />
      {features[feature].on && children}
    </>
  );
};

export default SchoolFeatureToggle;
