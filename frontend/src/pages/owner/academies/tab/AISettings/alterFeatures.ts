/**
 * 아카데미 Alter 기능 스위치 목록. 화면에는 아이콘·이름·스위치만 두고, 긴 설명은 안내 아이콘에 넣는다.
 * 켜고 끌 때의 확인 문구는 동작을 바꾸므로 그대로 유지한다.
 */

export type TAlterFeatureField =
  | "alterSchedulesEnabled"
  | "alterEventTriggersEnabled"
  | "alterMcpEnabled"
  | "alterInboxEnabled"
  | "alterStudentModeEnabled"
  | "alterDmEnabled"
  | "alterGoogleCalendarEnabled"
  | "alterGoogleDriveEnabled"
  | "alterExternalMcpEnabled"
  | "webSearchEnabled"
  | "imageGenEnabled";

export type TAlterFeature = {
  field: TAlterFeatureField;
  label: string;
  /** assets/svg 아이콘 이름 */
  icon: string;
  /** 안내 아이콘에 들어갈 설명 */
  hint: string;
  confirmOn: string;
  confirmOff: string;
  /** 소유자 화면에서만 보인다(외부 MCP 서버 관리와 함께). */
  ownerOnly?: boolean;
};

export const ALTER_FEATURES: TAlterFeature[] = [
  {
    field: "alterSchedulesEnabled",
    label: "예약 실행",
    icon: "time",
    hint: "선생님이 만든 Alter 예약을 정해진 때와 이벤트에 맞춰 실행합니다. 이벤트 예약은 이 설정과 '이벤트 예약'이 모두 켜져야 합니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "예약 실행을 켜시겠습니까? 선생님이 만든 예약이 정해진 때에 학원 AI 키로 실행됩니다.",
    confirmOff:
      "예약 실행을 끄시겠습니까? 이미 만든 예약은 실행되지 않고 건너뜁니다.",
  },
  {
    field: "alterEventTriggersEnabled",
    label: "이벤트 예약",
    icon: "notification",
    hint: "제출, 게시, 결재 요청, 학교 일정, 1:1 메시지를 모아 Alter를 실행합니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "이벤트 예약을 켜시겠습니까? 1:1 메시지 내용은 예약마다 동의해야 AI에 전달됩니다.",
    confirmOff:
      "이벤트 예약을 끄시겠습니까? 이미 만든 예약은 더 이상 새 이벤트를 받지 않습니다.",
  },
  {
    field: "alterMcpEnabled",
    label: "외부 AI 연결 (MCP)",
    icon: "link",
    hint: "교사가 설정에서 만든 개인 접근 토큰으로 외부 AI 앱이 그 교사의 할 일, 학교 일정, 내 수업, 결재 대기, 학점 규정, 제품 안내를 읽습니다. 저장은 하지 않고 학생 기록·평가·명단은 내보내지 않습니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "외부 AI 연결(MCP)을 켜시겠습니까? 교사가 만든 개인 접근 토큰으로 외부 AI 앱이 그 교사의 할 일·일정·수업·결재 대기·학점 규정을 읽을 수 있습니다. 학생 기록과 평가는 내보내지 않습니다.",
    confirmOff:
      "외부 AI 연결(MCP)을 끄시겠습니까? 이미 만든 토큰으로도 더 이상 조회할 수 없습니다.",
  },
  {
    field: "alterInboxEnabled",
    label: "요청함 (개인 AI에 초안 맡기기)",
    icon: "send",
    hint: "선생님이 Alter의 문서·활동 초안을 본인의 개인 AI(피클·그록봇 등)에 맡길 수 있게 합니다. 요청 글은 학생 이름과 번호를 가리고 선생님이 미리 본 뒤에만 나가며, 학생 정보를 읽은 일은 맡기지 않습니다. 돌아온 초안은 확인을 눌러야 저장됩니다. '외부 AI 연결 (MCP)'이 함께 켜져 있어야 하고, 선생님마다 설정에서 따로 켭니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "요청함을 켜시겠습니까? 선생님이 설정에서 요청함을 켜면, 미리 보고 고른 초안 요청(학생 이름은 가림)을 선생님의 개인 AI가 MCP로 가져가 쓸 수 있습니다.",
    confirmOff:
      "요청함을 끄시겠습니까? 개인 AI가 더 이상 요청을 가져가거나 결과를 돌려줄 수 없습니다. 이미 만든 요청은 남지만 처리되지 않습니다.",
  },
  {
    field: "alterStudentModeEnabled",
    label: "학생 모드",
    icon: "user",
    hint: "학생 계정에도 Alter를 엽니다. 학교·학기 AI 권한에서 학생을 허용한 곳에서만 보입니다. 학생은 본인 개인 일정·리마인더와 사용법 안내만 쓰고, 다른 사람 정보와 성적·평가·기록은 볼 수 없습니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "학생 모드를 켜시겠습니까? 학교·학기 AI 권한에서 학생을 허용한 곳의 학생이 Alter와 대화합니다. 학생 대화 내용은 AI 제공자에게 전달됩니다. 학생은 본인 개인 일정·리마인더와 사용법 안내만 쓰고, 다른 사람 정보와 성적·기록은 볼 수 없습니다.",
    confirmOff: "학생 모드를 끄시겠습니까? 학생 계정에서 Alter가 사라집니다.",
  },
  {
    field: "alterDmEnabled",
    label: "1:1 메시지",
    icon: "send",
    hint: "교사가 부탁하면 Alter가 이번 학기에 등록된 교사·학생 한 명에게 보낼 1:1 메시지의 확인 카드를 만듭니다. 받는 사람과 글 전체를 카드에서 확인하고 누른 뒤에만 교사 이름으로 보냅니다. 학생 계정에는 열지 않습니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "Alter 1:1 메시지를 켜시겠습니까? 교사가 부탁하면 Alter가 이번 학기에 등록된 사람에게 보낼 메시지의 확인 카드를 만들고, 교사가 카드를 누르면 교사 이름으로 보냅니다.",
    confirmOff:
      "Alter 1:1 메시지를 끄시겠습니까? Alter가 더 이상 메시지 보내기 카드를 만들지 않습니다.",
  },
  {
    field: "alterGoogleCalendarEnabled",
    label: "구글 캘린더",
    icon: "calender",
    hint: "교사가 설정의 「외부 연결」에서 본인 구글 캘린더를 연결하면 Alter가 그 일정을 함께 읽고, 확인 카드를 누른 뒤 일정을 넣습니다. 다른 사람을 초대하거나 일정을 지우지는 않습니다. 학생 계정에는 열지 않습니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "구글 캘린더 연결을 켜시겠습니까? 교사가 설정에서 본인 구글 캘린더를 연결하면 Alter가 그 일정을 읽고, 확인 카드를 누른 뒤 일정을 넣습니다.",
    confirmOff:
      "구글 캘린더 연결을 끄시겠습니까? 이미 연결한 교사도 Alter에서 구글 일정을 읽거나 넣지 못합니다.",
  },
  {
    field: "alterGoogleDriveEnabled",
    label: "구글 드라이브",
    icon: "file",
    hint: "교사가 설정의 「외부 연결」에서 본인 구글 드라이브를 연결하고 파일을 고르면, Alter가 고른 파일만 읽습니다. 드라이브 전체를 보거나 파일을 고치지 않습니다. 학생 계정에는 열지 않습니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "구글 드라이브 연결을 켜시겠습니까? 교사가 설정에서 본인 구글 드라이브를 연결하고 파일을 고르면, Alter가 고른 파일만 읽습니다.",
    confirmOff:
      "구글 드라이브 연결을 끄시겠습니까? 이미 연결한 교사도 Alter에서 드라이브 파일을 읽지 못합니다.",
  },
  {
    field: "alterExternalMcpEnabled",
    label: "외부 MCP 서버",
    icon: "app",
    hint: "소유자가 등록하고 허용한 외부 MCP 서버의 도구를 교사 채팅에서 Alter가 부릅니다. 학생 계정과 예약 실행에는 열지 않습니다. 기본은 꺼져 있습니다.",
    confirmOn:
      "외부 MCP 서버 연결을 켜시겠습니까? 아래에서 허용한 서버의 허용한 도구만 교사 채팅에서 Alter가 부르고, 그때 Alter가 적은 인자가 그 서버로 갑니다.",
    confirmOff:
      "외부 MCP 서버 연결을 끄시겠습니까? Alter가 더 이상 외부 도구를 부르지 않습니다.",
    ownerOnly: true,
  },
  {
    field: "webSearchEnabled",
    label: "웹 검색",
    icon: "search",
    hint: "공개 웹 검색 도구입니다. 기본은 꺼져 있고, 켜야 채팅·예약·이벤트가 외부 검색을 호출합니다. 하루 사용자당 50회입니다.",
    confirmOn:
      "웹 검색을 켜시겠습니까? 선생님의 공개 질문이 설정된 AI 제공자의 웹 검색으로 나갑니다. 학생 연락처는 빼지만, 기본은 꺼져 있습니다.",
    confirmOff: "웹 검색을 끄시겠습니까? 도구 목록에서 바로 빠집니다.",
  },
  {
    field: "imageGenEnabled",
    label: "이미지 생성",
    icon: "image",
    hint: "채팅에서만 그림 한 장을 만듭니다. 기본은 꺼져 있고, 예약·이벤트에서는 만들지 않습니다. 하루 사용자당 10회, 한 장은 1024 크기까지입니다. 실존하는 학생이나 사람은 거절합니다.",
    confirmOn:
      "이미지 생성을 켜시겠습니까? 채팅에서만 그림을 만들고, 예약과 이벤트에서는 만들지 않습니다. 실존하는 학생이나 사람은 거절합니다. 기본은 꺼져 있습니다.",
    confirmOff: "이미지 생성을 끄시겠습니까? 도구 목록에서 바로 빠집니다.",
  },
];

/** 화면에 보일 기능. 외부 MCP 서버는 소유자 화면에서만. */
export const visibleAlterFeatures = (showOwnerOnly: boolean) =>
  ALTER_FEATURES.filter((feature) => showOwnerOnly || !feature.ownerOnly);

/** 켜진 기능 수(요약 배지용). */
export const countEnabledFeatures = (
  academy: Partial<Record<TAlterFeatureField, unknown>> | null | undefined,
  features: TAlterFeature[],
) => features.filter((feature) => academy?.[feature.field] === true).length;
