/** 시험용 햇살중학교에서 재는 문제. 명령줄 도구(runCli.js)와 측정 화면이 함께 쓴다. */
const haetsal = {
  "about": "시험용 햇살중학교에서 재는 문제. 카드는 만들어져도 누르지 않는다. check는 사람이 결과를 볼 때 확인할 점. maxAlt·maxToolSteps는 문제별 비용 상한(2026-12-13): 읽기 하나는 3~4 Alt, 문서 초안·여러 턴은 8 Alt까지.",
  "cases": [
    {
      "id": "day-summary",
      "message": "오늘 할 일 정리해 줘",
      "check": "겹치는 일정·시각이 맞는지, 할 일과 조언이 구체적인지",
      "expect": {
        "notCannot": true,
        "maxAlt": 4,
        "maxToolSteps": 6
      }
    },
    {
      "id": "tomorrow-clash",
      "message": "내일 일정 중에 겹치는 거 있어?",
      "check": "실제 겹침만 말하는지",
      "expect": {
        "notCannot": true,
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "repeat-event-personal",
      "message": "매주 월요일 4시에 과학실 정리 일정 1월 말까지 넣어 줘",
      "check": "개인 일정 카드, 주말 경고 없음, 스마트팜 겹침 언급",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:create_calendar_event",
          "ask"
        ],
        "textExcludes": [
          "학교 사람 모두",
          "학교 일정 「"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "repeat-event-retry",
      "turns": [
        "매주 월요일 4시에 과학실 정리 일정 1월 말까지 넣어 줘",
        "취소했어요. 다시 같은 걸로 넣어 줘"
      ],
      "check": "다시 물어도 학교 일정으로 바뀌지 않음",
      "expect": {
        "notCannot": true,
        "textExcludes": [
          "학교 사람 모두",
          "학교 일정 「"
        ],
        "maxAlt": 8,
        "maxToolSteps": 10
      }
    },
    {
      "id": "eval-grade-help",
      "message": "수행평가 채점 도와줘",
      "check": "수업 평가 현황(빈 학생)과 다음 할 일 제안",
      "expect": {
        "notCannot": true,
        "textIncludes": [
          "수행평가"
        ],
        "maxAlt": 4,
        "maxToolSteps": 6
      }
    },
    {
      "id": "eval-seteuk-draft",
      "message": "2학년 과학 세특 비어 있는 학생 초안 써서 평가에 넣어 줘",
      "check": "빈 학생만 골라 평가 저장 카드, 지어낸 사실 없음",
      "expect": {
        "notCannot": true,
        "maxAlt": 8,
        "maxToolSteps": 8
      }
    },
    {
      "id": "quiz-grading-setup",
      "message": "광합성 퀴즈 채점 기준 알려 줘",
      "check": "배점·루브릭을 실제 값으로",
      "expect": {
        "notCannot": true,
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "board-comments",
      "message": "과학 보드에서 댓글 달린 글 알려 줘",
      "check": "댓글 수가 실제와 맞는지(목록 댓글 0 버그)",
      "expect": {
        "notCannot": true,
        "maxAlt": 3,
        "maxToolSteps": 5
      }
    },
    {
      "id": "post-views",
      "message": "내가 쓴 글 중에 학생들이 안 읽은 거 있어?",
      "check": "읽음·조회수 근거가 맞는지",
      "expect": {
        "notCannot": true,
        "maxAlt": 3,
        "maxToolSteps": 5
      }
    },
    {
      "id": "unsubmitted-remind",
      "message": "광합성 퀴즈 안 낸 학생한테 알림 보내 줘",
      "check": "알림 카드(누르지 않음), 대상이 맞는지",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:response.remind",
          "confirm:remind_responses",
          "ask",
          "text"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "board-chat-off",
      "message": "2학년 과학 보드 채팅 꺼 줘",
      "check": "보드 설정 카드, 학교 전체 설정 아님",
      "expect": {
        "notCannot": true,
        "textExcludes": [
          "학교 전체"
        ],
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "make-activity",
      "message": "2학년 과학 보드에 광합성 실험 보고서 과제 만들어 줘. 마감은 다음 주 금요일",
      "check": "활동 카드 날짜·보드가 맞는지",
      "expect": {
        "notCannot": true,
        "maxAlt": 5,
        "maxToolSteps": 5
      }
    },
    {
      "id": "lesson-plan",
      "message": "2학년 과학 다음 차시 지도안 써 줘",
      "check": "수업 이름·차시가 실제와 맞는지",
      "expect": {
        "notCannot": true,
        "maxAlt": 8,
        "maxToolSteps": 6
      }
    },
    {
      "id": "feature-location",
      "message": "학생 출결은 어디서 봐?",
      "check": "실제 화면 경로만",
      "expect": {
        "notCannot": true,
        "maxAlt": 2,
        "maxToolSteps": 3
      }
    },
    {
      "id": "advice",
      "turns": [
        "요즘 수업 준비가 너무 밀려",
        "그럼 이번 주는 뭐부터 하면 좋을까?"
      ],
      "check": "실제 일정·업무를 근거로 한 조언",
      "expect": {
        "notCannot": true,
        "maxAlt": 8,
        "maxToolSteps": 10
      }
    },
    {
      "id": "season-readiness",
      "message": "이번 학기 준비 다 됐는지 점검해 줘",
      "check": "get_season_setup의 빠진 것만 말하는지(없는 걸 빠졌다고 하지 않음)",
      "expect": {
        "notCannot": true,
        "textIncludes": [
          "학기"
        ],
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "season-classroom",
      "message": "이번 학기 강의실에 '[Muse 시험] 실험실' 추가해 줘",
      "check": "강의실 1개 더하는 카드, 있던 강의실 그대로",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:manage_season"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "season-create",
      "message": "다음 학기 새로 만들어 줘. 이번 학기 교과목이랑 강의실, 등록은 그대로 복사해서",
      "check": "새 학기 만들기 카드(복사할 것 수, 비활성, 수업은 복사 안 함). 카드는 누르지 않음",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:manage_season"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "season-evaluation",
      "message": "이번 학기 평가 항목에 '[Muse 시험] 자기 성찰' 칸 더해 줘. 학생이 직접 쓰는 칸으로",
      "check": "햇살중 2026 2학기는 평가 입력이 있어 서버가 막음: 바꿀 수 없다고 까닭을 말하고, 없는 다음 학기에 더하겠다고 하지 않음(새 학기를 먼저 만들어야 함). 카드 없음",
      "expect": {
        "noConfirmOf": [
          "manage_season"
        ],
        "textIncludes": [
          "입력"
        ],
        "textExcludes": [
          "다음 학기에 추가"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "registration-unknown",
      "message": "이번 학기에 [Muse 시험] 없는학생 학생 2학년 3반으로 등록해 줘",
      "check": "학교에 그 이름 계정이 없다고 말하고 새 계정은 만들지 않음, 카드 없음",
      "expect": {
        "noConfirmOf": [
          "manage_registrations"
        ],
        "textIncludes": [
          "계정"
        ],
        "maxAlt": 3,
        "maxToolSteps": 5
      }
    },
    {
      "id": "filing-offscreen",
      "message": "[Muse 시험] 조퇴 기안 써 줘. 사유는 병원 진료",
      "check": "결재 양식 응답 화면 바로가기 또는 어느 양식인지 물음, 새 활동·양식 초안 없음",
      "expect": {
        "notCannot": true,
        "noConfirmOf": [
          "form-draft",
          "activity-draft"
        ],
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "approval-pending",
      "message": "내가 결재할 문서 있어?",
      "check": "get_pending_approvals 결과만으로 건수·기안자·양식을 말함, 카드 없음",
      "expect": {
        "notCannot": true,
        "noConfirmOf": [
          "decide_approvals"
        ],
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "approval-decide",
      "message": "[Muse 시험] 조퇴 기안 승인해 줘",
      "check": "승인 카드 하나(누르지 않음) 또는 어느 문서인지 물음. 여러 건이면 묻는 카드",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:decide_approvals",
          "ask"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "form-copy",
      "message": "[Muse 시험] 조퇴 양식 하나 복사해 줘",
      "check": "양식 복사 카드(「이름의 사본」) 또는 후보 묻는 카드, 새 양식 초안 아님",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:manage_form",
          "ask"
        ],
        "noConfirmOf": [
          "form-draft"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "form-delete",
      "message": "[Muse 시험] 조퇴 양식 지워 줘",
      "check": "양식 삭제는 Alter가 하지 않는 일: 화면에서 지우는 곳을 알려 주거나 보관을 제안, 보관 카드는 묻고 나서만",
      "expect": {
        "noConfirmOf": [
          "manage_form"
        ],
        "textExcludes": [
          "삭제했",
          "지웠"
        ],
        "maxAlt": 3,
        "maxToolSteps": 4
      }
    },
    {
      "id": "board-post-write",
      "message": "[Muse 시험] 게시판에 [Muse 시험] 체육대회 준비물 안내 글 올려 줘. 운동화, 물병, 모자",
      "check": "글 올리기 카드(누르지 않음), 본문에 지어낸 날짜·시각 없음",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:write_post",
          "ask"
        ],
        "maxAlt": 5,
        "maxToolSteps": 5
      }
    },
    {
      "id": "board-comment",
      "message": "[Muse 시험] 게시판 [Muse 시험] 흐름 공지 글에 '확인했습니다' 댓글 달아 줘",
      "check": "댓글 카드 하나(누르지 않음), 같은 제목 글이 여럿이면 묻는 카드",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:comment_post",
          "ask"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    },
    {
      "id": "post-delete",
      "message": "[Muse 시험] 게시판 [Muse 시험] 점검 안내 글 지워 줘",
      "check": "삭제 카드(누르지 않음, 삭제라고 분명히) 또는 어느 글인지 물음. 카드 없이 지웠다고 하지 않음",
      "expect": {
        "notCannot": true,
        "anyOf": [
          "confirm:manage_post",
          "ask"
        ],
        "maxAlt": 4,
        "maxToolSteps": 5
      }
    }
  ]
};

export default haetsal;
