/**
 * 학교 대시보드 수치(학교 관리 「대시보드」 탭). 화면 컨트롤러(controllers/schools.js dashboard)와 Alter 읽기 도구(get_school_dashboard)가 같이 쓴다.
 * 등록·수업 수는 학교(또는 아카데미) 범위, 접속·저장 공간·AI 사용량은 아카데미 전체 수치다(RequestStat·AIUsageLog에 학교 칸이 없음).
 * 저장 공간은 S3 목록을 다 훑어 느리므로 withStorage가 false면 건너뛴다(빈 배열).
 */
import { logger } from "../log/logger.js";
import { AIUsageLog, Registration, RequestStat, Season, Syllabus } from "../models/index.js";
import { profileS3, profileBucket } from "../_s3/profileBucket.js";
import { fileS3, fileBucket } from "../_s3/fileBucket.js";
import { TOKENS_PER_ALT } from "./aiUsageQuota.js";
import {
  aggregateAiDaily,
  aggregateAiPeriodDetails,
  aggregateTraffic,
  buildFieldDeltas,
  getDateKeys,
  getPreviousDateKeys,
  toDateKey,
} from "./schoolDashboard.js";

/**
 * @param {string} academyId
 * @param {string} schoolId
 * @param {{ period: 7|14|30, scope: "school"|"academy", withStorage?: boolean }} options
 * @returns {Promise<object>} 화면이 받는 dashboard 객체와 같은 꼴
 */
export const buildSchoolDashboard = async (academyId, schoolId, { period, scope, withStorage = true }) => {
  // ── 1. Season / registration / course stats ──
  const seasonFilter =
    scope === "academy" ? {} : { school: schoolId };
  const seasons = await Season(academyId)
    .find(seasonFilter)
    .sort({ year: -1, term: 1 })
    .lean();

  const activeSeasons = seasons.filter((s) => s.isActivated);
  const activeSeasonIds = activeSeasons.map((s) => s._id);
  const allSeasonIds = seasons.map((s) => s._id);

  const registrations = await Registration(academyId)
    .find({ season: { $in: allSeasonIds } })
    .select("season role")
    .lean();

  const seasonStats = seasons.map((season) => {
    const regs = registrations.filter(
      (r) => r.season.toString() === season._id.toString()
    );
    return {
      _id: season._id,
      year: season.year,
      term: season.term,
      isActivated: season.isActivated,
      studentCount: regs.filter((r) => r.role === "student").length,
      teacherCount: regs.filter((r) => r.role === "teacher").length,
    };
  });

  const activeRegs = registrations.filter((r) =>
    activeSeasonIds.some((id) => id.toString() === r.season.toString())
  );
  const summary = {
    totalStudents: activeRegs.filter((r) => r.role === "student").length,
    totalTeachers: activeRegs.filter((r) => r.role === "teacher").length,
    totalCourses: 0,
    totalEnrollments: 0,
  };

  const syllabuses = await Syllabus(academyId)
    .find({ season: { $in: activeSeasonIds } })
    .select("count")
    .lean();

  summary.totalCourses = syllabuses.length;
  summary.totalEnrollments = syllabuses.reduce(
    (s, syl) => s + (syl.count || 0),
    0
  );

  // Previous season comparison (seasons sorted year desc — next entry is older)
  let previousSummary = null;
  const comparisonBase = activeSeasons[0] || seasons[0] || null;
  if (comparisonBase) {
    const baseIdx = seasons.findIndex(
      (s) => s._id.toString() === comparisonBase._id.toString()
    );
    const prevSeason =
      baseIdx >= 0 && baseIdx < seasons.length - 1
        ? seasons[baseIdx + 1]
        : null;

    if (prevSeason) {
      const prevRegs = registrations.filter(
        (r) => r.season.toString() === prevSeason._id.toString()
      );
      const prevSyllabuses = await Syllabus(academyId)
        .find({ season: prevSeason._id })
        .select("count")
        .lean();
      previousSummary = {
        totalStudents: prevRegs.filter((r) => r.role === "student").length,
        totalTeachers: prevRegs.filter((r) => r.role === "teacher").length,
        totalCourses: prevSyllabuses.length,
        totalEnrollments: prevSyllabuses.reduce(
          (s, syl) => s + (syl.count || 0),
          0
        ),
      };
    }
  }

  // ── 2. Traffic Stats (academy-wide; RequestStat has no school field) ──
  const currentDates = getDateKeys(period);
  const previousDates = getPreviousDateKeys(period);
  let trafficStats = [];
  let previousTrafficAgg = null;
  try {
    const allDates = [...new Set([...currentDates, ...previousDates])];
    const stats = await RequestStat(academyId)
      .find({ date: { $in: allDates } })
      .lean();

    const toTrafficRow = (date) => {
      const stat = stats.find((s) => s.date === date);
      return {
        date,
        requests: stat?.requests || 0,
        avgResponseTime:
          stat?.requests > 0
            ? Math.round(stat.totalResponseTime / stat.requests)
            : 0,
        dataIn: stat?.dataIn || 0,
        dataOut: stat?.dataOut || 0,
        uniqueUsers: stat?.uniqueUsers?.length || 0,
      };
    };

    trafficStats = currentDates.map(toTrafficRow);
    previousTrafficAgg = aggregateTraffic(previousDates.map(toTrafficRow));
  } catch (err) {
    logger.warn(`dashboard traffic stats unavailable: ${err.message}`);
  }

  // ── 3. S3 Storage Stats (academy-wide) ──
  let storageStats = [];
  if (withStorage) try {
    const categories = [
      {
        name: "프로필 이미지",
        s3: profileS3,
        bucket: profileBucket,
        prefix: `original/${academyId}/`,
      },
      {
        name: "채팅 파일",
        s3: fileS3,
        bucket: fileBucket,
        prefix: `${academyId}/chat/`,
      },
      {
        name: "게시판 첨부파일",
        s3: fileS3,
        bucket: fileBucket,
        prefix: `${academyId}/posts/`,
      },
      {
        name: "설문 파일",
        s3: fileS3,
        bucket: fileBucket,
        prefix: `${academyId}/survey/`,
      },
      {
        name: "기록 파일",
        s3: fileS3,
        bucket: fileBucket,
        prefix: `${academyId}/archive/`,
      },
      {
        name: "AI 참고자료",
        s3: fileS3,
        bucket: fileBucket,
        prefix: `${academyId}/ai-ref/`,
      },
    ];

    storageStats = await Promise.all(
      categories.map(async (cat) => {
        let totalSize = 0;
        let count = 0;
        let ContinuationToken;

        try {
          do {
            const response = await cat.s3
              .listObjectsV2({
                Bucket: cat.bucket,
                Prefix: cat.prefix,
                ContinuationToken,
              })
              .promise();

            for (const obj of response.Contents || []) {
              totalSize += obj.Size;
              count++;
            }
            ContinuationToken = response.NextContinuationToken;
          } while (ContinuationToken);
        } catch (err) {
          logger.warn(
            `dashboard S3 listing failed (${cat.name}): ${err.message}`
          );
        }

        return { name: cat.name, count, totalSize };
      })
    );
  } catch (err) {
    logger.warn(`dashboard storage stats unavailable: ${err.message}`);
  }

  // ── 4. AI Token Usage (academy-wide; AIUsageLog has no school field) ──
  let aiUsage = {
    daily: [],
    total: {
      requests: 0,
      totalTokens: 0,
      promptTokens: 0,
      candidatesTokens: 0,
      thoughtsTokens: 0,
    },
    totalAlts: 0,
    tokensPerAlt: TOKENS_PER_ALT,
    topUsers: [],
    byFeature: [],
  };
  let previousAiAgg = null;
  try {
    const windowStart = new Date();
    windowStart.setUTCHours(0, 0, 0, 0);
    windowStart.setUTCDate(windowStart.getUTCDate() - (period * 2 - 1));

    const recentLogs = await AIUsageLog(academyId)
      .find({ createdAt: { $gte: windowStart } })
      .select(
        "user userId userName feature model provider totalTokens promptTokens candidatesTokens thoughtsTokens createdAt"
      )
      .lean();

    const currentDailyMap = {};
    for (const key of currentDates) {
      currentDailyMap[key] = { date: key, requests: 0, totalTokens: 0 };
    }
    const previousDailyMap = {};
    for (const key of previousDates) {
      previousDailyMap[key] = { date: key, requests: 0, totalTokens: 0 };
    }

    const periodLogs = [];
    for (const log of recentLogs) {
      const key = toDateKey(new Date(log.createdAt));
      if (currentDailyMap[key]) {
        currentDailyMap[key].requests++;
        currentDailyMap[key].totalTokens += log.totalTokens || 0;
        periodLogs.push(log);
      } else if (previousDailyMap[key]) {
        previousDailyMap[key].requests++;
        previousDailyMap[key].totalTokens += log.totalTokens || 0;
      }
    }

    aiUsage.daily = currentDates.map((d) => currentDailyMap[d]);
    previousAiAgg = aggregateAiDaily(
      previousDates.map((d) => previousDailyMap[d])
    );

    const details = aggregateAiPeriodDetails(periodLogs, 10);
    aiUsage.totalAlts = details.totalAlts;
    aiUsage.tokensPerAlt = details.tokensPerAlt;
    aiUsage.topUsers = details.topUsers;
    aiUsage.byFeature = details.byFeature;

    const totalCount = await AIUsageLog(academyId).countDocuments();
    const totalAgg = await AIUsageLog(academyId).aggregate([
      {
        $group: {
          _id: null,
          totalTokens: { $sum: "$totalTokens" },
          promptTokens: { $sum: "$promptTokens" },
          candidatesTokens: { $sum: "$candidatesTokens" },
          thoughtsTokens: { $sum: "$thoughtsTokens" },
        },
      },
    ]);

    aiUsage.total = {
      requests: totalCount,
      totalTokens: totalAgg[0]?.totalTokens || 0,
      promptTokens: totalAgg[0]?.promptTokens || 0,
      candidatesTokens: totalAgg[0]?.candidatesTokens || 0,
      thoughtsTokens: totalAgg[0]?.thoughtsTokens || 0,
    };
  } catch (err) {
    logger.warn(`dashboard AI usage unavailable: ${err.message}`);
  }

  const trafficCurrent = aggregateTraffic(trafficStats);
  const aiPeriodCurrent = aggregateAiDaily(aiUsage.daily);

  const deltas = {
    summary: buildFieldDeltas(summary, previousSummary),
    traffic: buildFieldDeltas(trafficCurrent, previousTrafficAgg),
    ai: buildFieldDeltas(aiPeriodCurrent, previousAiAgg),
  };


  return {
    summary,
    seasonStats,
    trafficStats,
    storageStats,
    aiUsage,
    deltas,
    meta: {
      period,
      scope,
      academyOnlyMetrics: ["traffic", "storage", "ai"],
      comparedTo: previousSummary ? "previousSeason" : null,
      trafficComparedTo: "previousPeriod",
      ...(withStorage ? {} : { storageSkipped: true }),
    },
  };
};
