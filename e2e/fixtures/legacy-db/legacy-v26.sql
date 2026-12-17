-- GrowBuddy 历史数据库 fixture：schemaVersion 26
-- 结构特征：已含游戏奖励（v21）、养成物（v22）、作业学习（v23）、生日年级（v24）、
--           硬件事件与教程草稿（v25）、打卡补签标记（v26）；
--           还缺 v27 建议↔任务挂接、v28 孩子分端开关、v29 打卡分钟、v30 零花钱记满次数。
--           习惯提醒与主题碎片表尚未建立，由升级时的建表语句补出。
PRAGMA foreign_keys = OFF;

CREATE TABLE "meta" ("key" TEXT PRIMARY KEY, "value" TEXT);
CREATE TABLE "settings" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "data" TEXT);

CREATE TABLE "children" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "avatar" TEXT, "photo" TEXT, "color" TEXT,
  "createdAt" TEXT, "stage" TEXT, "birthday" TEXT, "grade" INTEGER
);

CREATE TABLE "activities" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "category" TEXT, "type" TEXT,
  "group" TEXT, "weeklyGoal" INTEGER, "ledgerTrigger" TEXT, "required" INTEGER,
  "requiredDays" TEXT, "penalty" INTEGER, "requiredSince" TEXT, "archived" INTEGER
);

CREATE TABLE "goals" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "name" TEXT, "description" TEXT,
  "category" TEXT, "startDate" TEXT, "endDate" TEXT, "target" INTEGER, "unit" TEXT,
  "progress" INTEGER, "status" TEXT, "milestones" TEXT, "boundActivityId" TEXT,
  "stepPerCheckin" INTEGER, "badgeRuleId" TEXT, "createdAt" TEXT, "updatedAt" TEXT,
  "completedAt" TEXT, "abandonedAt" TEXT, "history" TEXT
);

CREATE TABLE "checkins" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "activityId" TEXT, "date" TEXT, "at" TEXT,
  "by" TEXT, "note" TEXT, "images" TEXT, "shared" INTEGER, "sharedAt" TEXT, "repair" INTEGER
);

CREATE TABLE "recordings" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "activityId" TEXT, "epicId" TEXT,
  "stageId" TEXT, "title" TEXT, "path" TEXT, "thumb" TEXT, "durationSec" INTEGER,
  "size" INTEGER, "mime" TEXT, "date" TEXT, "at" TEXT, "by" TEXT, "shared" INTEGER,
  "sharedAt" TEXT
);

CREATE TABLE "ledger" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "direction" TEXT, "amount" INTEGER, "note" TEXT,
  "date" TEXT, "at" TEXT, "by" TEXT, "activityId" TEXT, "checkinId" TEXT, "allowanceId" TEXT
);

CREATE TABLE "ledger_allowances" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "enabled" INTEGER, "period" TEXT, "amount" INTEGER,
  "requireStreak" INTEGER, "startDate" TEXT, "lastSettledPeriod" TEXT, "lastEntryId" TEXT,
  "updatedAt" TEXT
);

CREATE TABLE "rules" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "description" TEXT, "type" TEXT,
  "threshold" INTEGER, "activityId" TEXT, "group" TEXT, "goalId" TEXT, "repeat" TEXT,
  "levels" TEXT, "tier" TEXT, "enabled" INTEGER
);

CREATE TABLE "awards" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "ruleId" TEXT, "date" TEXT, "at" TEXT,
  "period" TEXT, "level" INTEGER, "medals" INTEGER
);

CREATE TABLE "badge_rounds" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "ruleId" TEXT, "round" INTEGER,
  "baseline" INTEGER, "at" TEXT
);

CREATE TABLE "rewards" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "type" TEXT, "cost" INTEGER,
  "device" TEXT, "minutes" INTEGER, "gameId" TEXT, "playMode" TEXT, "plays" INTEGER,
  "category" TEXT, "stock" INTEGER, "stockLimit" INTEGER, "stockReset" TEXT,
  "stockPeriod" TEXT, "allowedMonths" TEXT, "allowedDays" TEXT, "archived" INTEGER
);

CREATE TABLE "redemptions" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "reward" TEXT, "cost" INTEGER, "note" TEXT,
  "date" TEXT, "at" TEXT, "rewardId" TEXT, "type" TEXT, "device" TEXT, "minutes" INTEGER,
  "gameId" TEXT, "playMode" TEXT, "plays" INTEGER, "playsUsed" INTEGER,
  "used" INTEGER, "usedAt" TEXT, "speciesId" TEXT
);

CREATE TABLE "pets" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "speciesId" TEXT, "name" TEXT,
  "stageIndex" INTEGER, "exp" INTEGER, "mood" INTEGER, "lastCareDate" TEXT,
  "careToday" INTEGER, "createdAt" TEXT, "redemptionId" TEXT
);

CREATE TABLE "timers" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "title" TEXT, "emoji" TEXT, "minutes" INTEGER,
  "startedAt" TEXT, "endsAt" TEXT, "status" TEXT, "source" TEXT, "createdBy" TEXT,
  "action" TEXT, "device" TEXT, "redemptionId" TEXT, "warnedAt" TEXT, "endedAt" TEXT,
  "actionResult" TEXT, "actionError" TEXT
);

CREATE TABLE "timer_presets" (
  "id" TEXT PRIMARY KEY, "title" TEXT, "emoji" TEXT, "minutes" INTEGER, "action" TEXT
);

CREATE TABLE "medal_adjustments" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "amount" INTEGER, "reason" TEXT, "at" TEXT,
  "by" TEXT, "activityId" TEXT, "date" TEXT, "kind" TEXT, "refundOf" TEXT
);

CREATE TABLE "epic_enrollments" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageBand" TEXT,
  "startedAt" TEXT, "completedAt" TEXT, "titles" TEXT, "collectibles" TEXT
);

CREATE TABLE "epic_stage_records" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageId" TEXT,
  "stageTitle" TEXT, "stageEmoji" TEXT, "date" TEXT, "at" TEXT, "by" TEXT,
  "play" TEXT, "work" TEXT, "tell" TEXT, "recite" TEXT
);

CREATE TABLE "hw_events" (
  "id" TEXT PRIMARY KEY, "deviceId" TEXT, "type" TEXT, "at" TEXT, "payload" TEXT
);

CREATE TABLE "hw_drafts" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageId" TEXT,
  "assist" TEXT, "mode" TEXT, "completedSteps" TEXT, "hintsUsed" INTEGER,
  "attempts" INTEGER, "safetyConfirmed" INTEGER, "parentConfirmed" INTEGER,
  "note" TEXT, "metrics" TEXT, "updatedAt" TEXT
);

CREATE TABLE "memories" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "content" TEXT, "tags" TEXT,
  "confidence" REAL, "source" TEXT, "evidence" TEXT, "pinned" INTEGER, "status" TEXT,
  "createdAt" TEXT, "updatedAt" TEXT, "lastSeenAt" TEXT
);

CREATE TABLE "assistant_tasks" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "title" TEXT, "description" TEXT, "kind" TEXT,
  "status" TEXT, "schedule" TEXT, "steps" TEXT, "source" TEXT, "tags" TEXT,
  "createdAt" TEXT, "updatedAt" TEXT, "lastRunAt" TEXT, "doneAt" TEXT
);

CREATE TABLE "task_runs" (
  "id" TEXT PRIMARY KEY, "taskId" TEXT, "childId" TEXT, "date" TEXT, "at" TEXT,
  "status" TEXT, "note" TEXT
);

CREATE TABLE "insights" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "audience" TEXT, "title" TEXT,
  "content" TEXT, "data" TEXT, "refId" TEXT, "date" TEXT, "at" TEXT,
  "read" INTEGER, "dismissed" INTEGER, "model" TEXT
);

CREATE TABLE "growth_metrics" (
  "id" TEXT PRIMARY KEY, "label" TEXT, "unit" TEXT, "emoji" TEXT,
  "lowerIsBetter" INTEGER, "sort" INTEGER
);

CREATE TABLE "growth_measurements" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "metricId" TEXT, "value" REAL, "date" TEXT,
  "at" TEXT, "by" TEXT, "note" TEXT, "images" TEXT
);

CREATE TABLE "growth_moments" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "kind" TEXT, "title" TEXT, "note" TEXT,
  "content" TEXT, "date" TEXT, "at" TEXT, "by" TEXT, "emoji" TEXT, "tags" TEXT,
  "images" TEXT
);

CREATE TABLE "study_homework" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "stage" TEXT, "subject" TEXT, "title" TEXT,
  "content" TEXT, "assignedImages" TEXT, "date" TEXT, "dueDate" TEXT, "status" TEXT,
  "completedAt" TEXT, "completedNote" TEXT, "completedImages" TEXT, "teacherImages" TEXT,
  "teacherNote" TEXT, "teacherGrade" TEXT, "knowledgePoints" TEXT, "at" TEXT, "by" TEXT,
  "createdAt" TEXT, "updatedAt" TEXT
);

CREATE TABLE "study_scores" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "stage" TEXT, "subject" TEXT, "examName" TEXT,
  "date" TEXT, "score" REAL, "fullScore" REAL, "rank" INTEGER, "classSize" INTEGER,
  "images" TEXT, "knowledgePoints" TEXT, "note" TEXT, "at" TEXT, "by" TEXT,
  "createdAt" TEXT, "updatedAt" TEXT
);

CREATE TABLE "study_knowledge" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "subject" TEXT, "name" TEXT, "due" TEXT,
  "stability" REAL, "difficulty" REAL, "elapsedDays" INTEGER, "scheduledDays" INTEGER,
  "reps" INTEGER, "lapses" INTEGER, "state" INTEGER, "lastReview" TEXT,
  "createdAt" TEXT, "updatedAt" TEXT
);

CREATE TABLE "token_usage" (
  "id" TEXT PRIMARY KEY, "at" TEXT, "providerId" TEXT, "model" TEXT,
  "inputTokens" INTEGER, "outputTokens" INTEGER, "totalTokens" INTEGER
);

INSERT INTO "meta" ("key", "value") VALUES
  ('schemaVersion', '26'),
  ('activeChildId', 'c1'),
  ('initialized', '1'),
  ('hardwareAiUsage', '{"date":"2026-03-01","count":2}'),
  ('hardwareAiAudit', '[{"at":"2026-03-01T08:00:00.000Z","mode":"intent","durationMs":20,"valid":true,"offline":true,"result":"fallback"}]');

INSERT INTO "settings" ("id", "data") VALUES (1, '{"parentPin":"1234","autoLaunch":true,"display":{"enabled":true,"carouselSeconds":20,"holidays":[]},"timer":{"warnMinutes":5,"announce":true,"autoOffTv":false,"tvDeviceId":"","tvDeviceName":""},"redeem":{"needParentConfirm":true},"hardware":{"enabled":false}}');

INSERT INTO "children" ("id", "name", "avatar", "photo", "color", "createdAt", "stage", "birthday", "grade") VALUES
  ('c1', '小满', '🐣', 'child-photos/c1.jpg', 'mint', '2026-01-01T00:00:00.000Z', 'lower', '2019-05-20', 1),
  ('c2', '小禾', '🐥', NULL, 'sky', '2026-01-02T00:00:00.000Z', 'middle', '2017-09-01', 4);

INSERT INTO "activities" ("id", "name", "emoji", "category", "type", "group", "weeklyGoal", "ledgerTrigger", "required", "requiredDays", "penalty", "requiredSince", "archived") VALUES
  ('act_read', '亲子阅读', '📚', 'reading', 'behavior', NULL, 5, NULL, 1, 'everyday', 1, '2026-01-01', 0),
  ('act_draw', '画画', '🎨', 'create', 'work', 'art', 3, NULL, 0, NULL, NULL, NULL, 0),
  ('act_homework', '写作业', '✍️', 'habit', 'behavior', NULL, 5, NULL, 1, 'school', 1, '2026-02-20', 0);

INSERT INTO "goals" ("id", "childId", "name", "description", "category", "startDate", "endDate", "target", "unit", "progress", "status", "milestones", "boundActivityId", "stepPerCheckin", "badgeRuleId", "createdAt", "updatedAt", "completedAt", "abandonedAt", "history") VALUES
  ('g1', 'c1', '读完 10 本书', '每天亲子阅读', 'reading', '2026-01-01', '2026-12-31', 10, '本', 4, 'active', '[{"id":"m1","title":"过半","at":5}]', 'act_read', 1, NULL, '2026-01-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', NULL, NULL, '[]');

INSERT INTO "checkins" ("id", "childId", "activityId", "date", "at", "by", "note", "images", "shared", "sharedAt", "repair") VALUES
  ('k1', 'c1', 'act_draw', '2026-03-01', '2026-03-01T12:00:00.000Z', 'child', '画了一只小猫', '[{"path":"works/k1.jpg","width":800,"height":600,"size":12000,"mime":"image/jpeg"}]', 0, NULL, 0),
  ('k2', 'c1', 'act_read', '2026-03-01', '2026-03-01T20:00:00.000Z', 'child', '读了《田鼠阿佛》', '[]', 1, '2026-03-01T21:00:00.000Z', 0),
  ('k3', 'c1', 'act_read', '2026-03-02', '2026-03-02T20:00:00.000Z', 'parent', '补签昨天漏读', '[]', 0, NULL, 1);

INSERT INTO "recordings" ("id", "childId", "kind", "activityId", "epicId", "stageId", "title", "path", "thumb", "durationSec", "size", "mime", "date", "at", "by", "shared", "sharedAt") VALUES
  ('rec1', 'c1', 'work', 'act_draw', NULL, NULL, '画画过程', 'rec1.mp4', 'rec1.jpg', 45, 2048000, 'video/mp4', '2026-03-01', '2026-03-01T12:10:00.000Z', 'child', 0, NULL);

INSERT INTO "ledger" ("id", "childId", "direction", "amount", "note", "date", "at", "by", "activityId", "checkinId", "allowanceId") VALUES
  ('l1', 'c1', 'expense', 1250, '买铅笔', '2026-03-01', '2026-03-01T12:00:00.000Z', 'child', NULL, 'k1', NULL),
  ('l2', 'c1', 'income', 500, '本周零花钱', '2026-03-02', '2026-03-02T08:00:00.000Z', 'parent', NULL, NULL, 'la1');

INSERT INTO "ledger_allowances" ("id", "childId", "enabled", "period", "amount", "requireStreak", "startDate", "lastSettledPeriod", "lastEntryId", "updatedAt") VALUES
  ('la1', 'c1', 1, 'weekly', 500, 0, '2026-01-01', '2026-02-23', 'l2', '2026-03-02T08:00:00.000Z');

INSERT INTO "rules" ("id", "name", "emoji", "description", "type", "threshold", "activityId", "group", "goalId", "repeat", "levels", "tier", "enabled") VALUES
  ('rule_read', '阅读达人', '🏅', '累计阅读', 'activity', 1, 'act_read', NULL, NULL, 'weekly', '[1,3,7,15]', 'bronze', 1),
  ('rule_study', '作业小达人', '✍️', '按时完成作业', 'activity', 5, 'act_homework', NULL, NULL, 'weekly', '[5,10,20]', 'silver', 1);

INSERT INTO "awards" ("id", "childId", "ruleId", "date", "at", "period", "level", "medals") VALUES
  ('aw1', 'c1', 'rule_read', '2026-03-01', '2026-03-01T21:00:00.000Z', '2026-W09', 3, 15);

INSERT INTO "badge_rounds" ("id", "childId", "ruleId", "round", "baseline", "at") VALUES
  ('br1', 'c1', 'rule_read', 1, 3, '2026-03-01T21:00:00.000Z');

INSERT INTO "rewards" ("id", "name", "emoji", "type", "cost", "device", "minutes", "gameId", "playMode", "plays", "category", "stock", "stockLimit", "stockReset", "stockPeriod", "allowedMonths", "allowedDays", "archived") VALUES
  ('r1', '看动画片', '📺', 'time', 5, 'tv', 20, NULL, NULL, NULL, 'screen', NULL, 2, NULL, 'daily', '[1,2,3,4,5,6,7,8,9,10,11,12]', NULL, 0),
  ('r2', '玩一局星星消消乐', '🎮', 'game', 3, NULL, 10, 'star-pop', 'rounds', 2, 'game', NULL, NULL, NULL, NULL, NULL, NULL, 0);

INSERT INTO "redemptions" ("id", "childId", "reward", "cost", "note", "date", "at", "rewardId", "type", "device", "minutes", "gameId", "playMode", "plays", "playsUsed", "used", "usedAt", "speciesId") VALUES
  ('rd1', 'c1', '看动画片', 5, NULL, '2026-03-01', '2026-03-01T18:00:00.000Z', 'r1', 'time', 'tv', 20, NULL, NULL, NULL, NULL, 1, '2026-03-01T18:25:00.000Z', NULL),
  ('rd2', 'c1', '玩一局星星消消乐', 3, NULL, '2026-03-02', '2026-03-02T19:00:00.000Z', 'r2', 'game', NULL, NULL, 'star-pop', 'rounds', 2, 1, 0, NULL, NULL);

INSERT INTO "pets" ("id", "childId", "speciesId", "name", "stageIndex", "exp", "mood", "lastCareDate", "careToday", "createdAt", "redemptionId") VALUES
  ('pet1', 'c1', 'fox', '小狐狸', 2, 120, 80, '2026-03-02', 1, '2026-02-01T00:00:00.000Z', 'rd3');

INSERT INTO "timers" ("id", "childId", "title", "emoji", "minutes", "startedAt", "endsAt", "status", "source", "createdBy", "action", "device", "redemptionId", "warnedAt", "endedAt", "actionResult", "actionError") VALUES
  ('t1', 'c1', '看动画片', '📺', 20, '2026-03-01T18:05:00.000Z', '2026-03-01T18:25:00.000Z', 'done', 'reward', 'child', 'none', 'tv', 'rd1', '2026-03-01T18:20:00.000Z', '2026-03-01T18:25:00.000Z', NULL, NULL);

INSERT INTO "timer_presets" ("id", "title", "emoji", "minutes", "action") VALUES
  ('p1', '刷牙', '🪥', 3, 'none');

INSERT INTO "medal_adjustments" ("id", "childId", "amount", "reason", "at", "by", "activityId", "date", "kind", "refundOf") VALUES
  ('ma1', 'c1', -1, '漏打扣减', '2026-03-03T09:00:00.000Z', 'system', 'act_read', '2026-03-02', 'penalty', NULL);

INSERT INTO "epic_enrollments" ("id", "childId", "epicId", "stageBand", "startedAt", "completedAt", "titles", "collectibles") VALUES
  ('ee1', 'c1', 'poetry', 'lower', '2026-01-01T00:00:00.000Z', NULL, '["小诗人"]', '["🦢"]');

INSERT INTO "epic_stage_records" ("id", "childId", "epicId", "stageId", "stageTitle", "stageEmoji", "date", "at", "by", "play", "work", "tell", "recite") VALUES
  ('er1', 'c1', 'poetry', 'stage_1', '咏鹅', '🦢', '2026-03-01', '2026-03-01T12:30:00.000Z', 'child', '{"template":"story","attempts":1}', NULL, '{"mode":"family","ok":true}', '{"at":"2026-03-01T12:40:00.000Z","score":92,"accuracy":90,"fluency":94,"completion":95,"pass":true,"passScore":80,"provider":"local","attempts":2,"misses":[],"missDetails":[]}');

INSERT INTO "hw_events" ("id", "deviceId", "type", "at", "payload") VALUES
  ('he1', 'esp32-desk', 'climate', '2026-03-01T08:00:00.000Z', '{"temperature":22.5,"humidity":41}');

INSERT INTO "hw_drafts" ("id", "childId", "epicId", "stageId", "assist", "mode", "completedSteps", "hintsUsed", "attempts", "safetyConfirmed", "parentConfirmed", "note", "metrics", "updatedAt") VALUES
  ('hd1', 'c1', 'hardware', 'hw_light_1', 'hint', 'build', '[0,1]', 1, 2, 1, 0, '差最后一步接线', '{"bright":0.5}', '2026-03-01T09:00:00.000Z');

INSERT INTO "memories" ("id", "childId", "kind", "content", "tags", "confidence", "source", "evidence", "pinned", "status", "createdAt", "updatedAt", "lastSeenAt") VALUES
  ('m1', 'c1', 'preference', '喜欢恐龙和蓝色', '["兴趣"]', 0.8, 'chat', '["提到霸王龙"]', 1, 'active', '2026-02-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z');

INSERT INTO "assistant_tasks" ("id", "childId", "title", "description", "kind", "status", "schedule", "steps", "source", "tags", "createdAt", "updatedAt", "lastRunAt", "doneAt") VALUES
  ('at1', 'c1', '睡前阅读 15 分钟', '坚持一周', 'habit', 'active', '{"repeat":"daily"}', '["选书","阅读","记录"]', 'manual', '["阅读"]', '2026-02-01T00:00:00.000Z', '2026-03-01T00:00:00.000Z', NULL, NULL);

INSERT INTO "task_runs" ("id", "taskId", "childId", "date", "at", "status", "note") VALUES
  ('tr1', 'at1', 'c1', '2026-03-01', '2026-03-01T21:00:00.000Z', 'done', '读完一章');

INSERT INTO "insights" ("id", "childId", "kind", "audience", "title", "content", "data", "refId", "date", "at", "read", "dismissed", "model") VALUES
  ('in1', 'c1', 'suggestion', 'parent', '阅读节奏稳定', '最近一周每天都有阅读', '{"days":7}', NULL, '2026-03-01', '2026-03-01T22:00:00.000Z', 0, 0, 'local');

INSERT INTO "growth_metrics" ("id", "label", "unit", "emoji", "lowerIsBetter", "sort") VALUES
  ('gm_height', '身高', 'cm', '📏', 0, 1);

INSERT INTO "growth_measurements" ("id", "childId", "metricId", "value", "date", "at", "by", "note", "images") VALUES
  ('gme1', 'c1', 'gm_height', 112.5, '2026-03-01', '2026-03-01T08:00:00.000Z', 'parent', '月初测量', '[]');

INSERT INTO "growth_moments" ("id", "childId", "kind", "title", "note", "content", "date", "at", "by", "emoji", "tags", "images") VALUES
  ('gmo1', 'c1', 'milestone', '第一次自己系鞋带', '在幼儿园学会的', NULL, '2026-03-02', '2026-03-02T18:00:00.000Z', 'parent', '👟', '["自理"]', '[]');

INSERT INTO "study_homework" ("id", "childId", "stage", "subject", "title", "content", "assignedImages", "date", "dueDate", "status", "completedAt", "completedNote", "completedImages", "teacherImages", "teacherNote", "teacherGrade", "knowledgePoints", "at", "by", "createdAt", "updatedAt") VALUES
  ('sh1', 'c1', 'lower', 'math', '口算 20 题', '第 3 页', '[]', '2026-03-01', '2026-03-02', 'done', '2026-03-01T20:00:00.000Z', '全对', '[]', '[]', NULL, 'A', '["20以内加减法"]', '2026-03-01T17:00:00.000Z', 'child', '2026-03-01T17:00:00.000Z', '2026-03-01T20:00:00.000Z');

INSERT INTO "study_scores" ("id", "childId", "stage", "subject", "examName", "date", "score", "fullScore", "rank", "classSize", "images", "knowledgePoints", "note", "at", "by", "createdAt", "updatedAt") VALUES
  ('ss1', 'c1', 'lower', 'chinese', '第二单元测验', '2026-03-02', 96, 100, 3, 42, '[]', '["拼音"]', '粗心错一题', '2026-03-02T16:00:00.000Z', 'parent', '2026-03-02T16:00:00.000Z', '2026-03-02T16:00:00.000Z');

INSERT INTO "study_knowledge" ("id", "childId", "subject", "name", "due", "stability", "difficulty", "elapsedDays", "scheduledDays", "reps", "lapses", "state", "lastReview", "createdAt", "updatedAt") VALUES
  ('sk1', 'c1', 'chinese', 'b p m f', '2026-03-05', 2.5, 0.3, 1, 3, 2, 0, 2, '2026-03-02T16:00:00.000Z', '2026-03-01T16:00:00.000Z', '2026-03-02T16:00:00.000Z');

INSERT INTO "token_usage" ("id", "at", "providerId", "model", "inputTokens", "outputTokens", "totalTokens") VALUES
  ('tu1', '2026-03-01T22:00:00.000Z', 'local', 'qwen', 120, 80, 200);
