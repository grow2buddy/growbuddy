-- GrowBuddy 历史数据库 fixture：schemaVersion 18
-- 结构特征：已有记账本（v10）、学段（v12）、周期库存（v14）、必打卡与勋章补签（v15）、
--           零花钱规则（v18）、史诗亲子任务 tell（v13）；
--           还没有游戏奖励（v21）、养成物（v22）、作业学习（v23）、生日年级（v24）、
--           硬件（v25）、打卡补签与分钟（v26/v29）、孩子分端开关（v28）。
PRAGMA foreign_keys = OFF;

CREATE TABLE "meta" ("key" TEXT PRIMARY KEY, "value" TEXT);
CREATE TABLE "settings" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "data" TEXT);

CREATE TABLE "children" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "avatar" TEXT, "color" TEXT, "createdAt" TEXT,
  "stage" TEXT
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
  "by" TEXT, "note" TEXT, "images" TEXT, "shared" INTEGER, "sharedAt" TEXT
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
  "device" TEXT, "minutes" INTEGER, "category" TEXT, "stock" INTEGER, "stockLimit" INTEGER,
  "stockReset" TEXT, "stockPeriod" TEXT, "allowedMonths" TEXT, "allowedDays" TEXT,
  "archived" INTEGER
);

CREATE TABLE "redemptions" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "reward" TEXT, "cost" INTEGER, "note" TEXT,
  "date" TEXT, "at" TEXT, "rewardId" TEXT, "type" TEXT, "device" TEXT, "minutes" INTEGER,
  "used" INTEGER, "usedAt" TEXT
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
  "play" TEXT, "work" TEXT, "tell" TEXT
);

INSERT INTO "meta" ("key", "value") VALUES
  ('schemaVersion', '18'),
  ('activeChildId', 'c1'),
  ('initialized', '1');

INSERT INTO "settings" ("id", "data") VALUES (1, '{"parentPin":"1234","autoLaunch":true,"display":{"enabled":true,"carouselSeconds":20,"holidays":[]},"timer":{"warnMinutes":5,"announce":true,"autoOffTv":false,"tvDeviceId":"","tvDeviceName":""},"redeem":{"needParentConfirm":true}}');

INSERT INTO "children" ("id", "name", "avatar", "color", "createdAt", "stage") VALUES
  ('c1', '小满', '🐣', 'mint', '2026-01-01T00:00:00.000Z', 'lower'),
  ('c2', '小禾', '🐥', 'sky', '2026-01-02T00:00:00.000Z', 'middle');

INSERT INTO "activities" ("id", "name", "emoji", "category", "type", "group", "weeklyGoal", "ledgerTrigger", "required", "requiredDays", "penalty", "requiredSince", "archived") VALUES
  ('act_read', '亲子阅读', '📚', 'reading', 'behavior', NULL, 5, NULL, 1, 'everyday', 1, '2026-01-01', 0),
  ('act_draw', '画画', '🎨', 'create', 'work', 'art', 3, NULL, 0, NULL, NULL, NULL, 0),
  ('act_ledger_income', '记一笔收入', '💰', 'habit', 'behavior', NULL, 2, 'income', 0, NULL, NULL, NULL, 0),
  ('act_ledger_expense', '记一笔支出', '🧾', 'habit', 'behavior', NULL, 2, 'expense', 0, NULL, NULL, NULL, 0);

INSERT INTO "goals" ("id", "childId", "name", "description", "category", "startDate", "endDate", "target", "unit", "progress", "status", "milestones", "boundActivityId", "stepPerCheckin", "badgeRuleId", "createdAt", "updatedAt", "completedAt", "abandonedAt", "history") VALUES
  ('g1', 'c1', '读完 10 本书', '每天亲子阅读', 'reading', '2026-01-01', '2026-12-31', 10, '本', 3, 'active', '[{"id":"m1","title":"过半","at":5}]', 'act_read', 1, NULL, '2026-01-01T00:00:00.000Z', '2026-02-01T00:00:00.000Z', NULL, NULL, '[]');

INSERT INTO "checkins" ("id", "childId", "activityId", "date", "at", "by", "note", "images", "shared", "sharedAt") VALUES
  ('k1', 'c1', 'act_draw', '2026-02-01', '2026-02-01T12:00:00.000Z', 'child', '画了一只小猫', '[{"path":"works/k1.jpg","width":800,"height":600,"size":12000,"mime":"image/jpeg"}]', 0, NULL),
  ('k2', 'c1', 'act_read', '2026-02-02', '2026-02-02T12:00:00.000Z', 'child', '读了《好饿的毛毛虫》', '[]', 1, '2026-02-02T13:00:00.000Z'),
  ('k3', 'c2', 'act_read', '2026-02-02', '2026-02-02T19:00:00.000Z', 'parent', '妹妹跟读', '[]', 0, NULL);

INSERT INTO "recordings" ("id", "childId", "kind", "activityId", "epicId", "stageId", "title", "path", "thumb", "durationSec", "size", "mime", "date", "at", "by", "shared", "sharedAt") VALUES
  ('rec1', 'c1', 'work', 'act_draw', NULL, NULL, '画画过程', 'rec1.mp4', 'rec1.jpg', 45, 2048000, 'video/mp4', '2026-02-01', '2026-02-01T12:10:00.000Z', 'child', 0, NULL);

INSERT INTO "ledger" ("id", "childId", "direction", "amount", "note", "date", "at", "by", "activityId", "checkinId", "allowanceId") VALUES
  ('l1', 'c1', 'expense', 1250, '买铅笔', '2026-02-01', '2026-02-01T12:00:00.000Z', 'child', 'act_ledger_expense', 'k1', NULL),
  ('l2', 'c1', 'income', 500, '本周零花钱', '2026-02-02', '2026-02-02T08:00:00.000Z', 'parent', NULL, NULL, 'la1');

INSERT INTO "ledger_allowances" ("id", "childId", "enabled", "period", "amount", "requireStreak", "startDate", "lastSettledPeriod", "lastEntryId", "updatedAt") VALUES
  ('la1', 'c1', 1, 'weekly', 500, 0, '2026-01-01', '2026-01-26', 'l2', '2026-02-02T08:00:00.000Z');

INSERT INTO "rules" ("id", "name", "emoji", "description", "type", "threshold", "activityId", "group", "goalId", "repeat", "levels", "tier", "enabled") VALUES
  ('rule_read', '阅读达人', '🏅', '累计阅读', 'activity', 1, 'act_read', NULL, NULL, 'weekly', '[1,3,7,15]', 'bronze', 1),
  ('rule_ledger', '小小理财家', '🪙', '坚持记账', 'activity', 2, 'act_ledger_expense', NULL, NULL, NULL, NULL, 'silver', 1);

INSERT INTO "awards" ("id", "childId", "ruleId", "date", "at", "period", "level", "medals") VALUES
  ('aw1', 'c1', 'rule_read', '2026-02-02', '2026-02-02T12:00:00.000Z', '2026-W05', 3, 15);

INSERT INTO "badge_rounds" ("id", "childId", "ruleId", "round", "baseline", "at") VALUES
  ('br1', 'c1', 'rule_read', 1, 3, '2026-02-02T12:00:00.000Z');

INSERT INTO "rewards" ("id", "name", "emoji", "type", "cost", "device", "minutes", "category", "stock", "stockLimit", "stockReset", "stockPeriod", "allowedMonths", "allowedDays", "archived") VALUES
  ('r1', '看动画片', '📺', 'time', 5, 'tv', 20, 'screen', NULL, 2, NULL, 'daily', '[1,2,3,4,5,6,7,8,9,10,11,12]', NULL, 0),
  ('r2', '一颗冰淇淋', '🍦', 'item', 2, NULL, NULL, 'food', NULL, NULL, NULL, NULL, NULL, 'rest', 0);

INSERT INTO "redemptions" ("id", "childId", "reward", "cost", "note", "date", "at", "rewardId", "type", "device", "minutes", "used", "usedAt") VALUES
  ('rd1', 'c1', '看动画片', 5, NULL, '2026-02-02', '2026-02-02T18:00:00.000Z', 'r1', 'time', 'tv', 20, 1, '2026-02-02T18:25:00.000Z');

INSERT INTO "timers" ("id", "childId", "title", "emoji", "minutes", "startedAt", "endsAt", "status", "source", "createdBy", "action", "device", "redemptionId", "warnedAt", "endedAt", "actionResult", "actionError") VALUES
  ('t1', 'c1', '看动画片', '📺', 20, '2026-02-02T18:05:00.000Z', '2026-02-02T18:25:00.000Z', 'done', 'reward', 'child', 'none', 'tv', 'rd1', '2026-02-02T18:20:00.000Z', '2026-02-02T18:25:00.000Z', NULL, NULL);

INSERT INTO "timer_presets" ("id", "title", "emoji", "minutes", "action") VALUES
  ('p1', '刷牙', '🪥', 3, 'none');

INSERT INTO "medal_adjustments" ("id", "childId", "amount", "reason", "at", "by", "activityId", "date", "kind", "refundOf") VALUES
  ('ma1', 'c1', -1, '漏打扣减', '2026-02-03T09:00:00.000Z', 'system', 'act_read', '2026-02-02', 'penalty', NULL),
  ('ma2', 'c1', 2, '家长补发', '2026-02-03T10:00:00.000Z', 'parent', NULL, '2026-02-03', 'manual', NULL);

INSERT INTO "epic_enrollments" ("id", "childId", "epicId", "stageBand", "startedAt", "completedAt", "titles", "collectibles") VALUES
  ('ee1', 'c1', 'poetry', 'lower', '2026-01-01T00:00:00.000Z', NULL, '["小诗人"]', '["🦢"]');

INSERT INTO "epic_stage_records" ("id", "childId", "epicId", "stageId", "stageTitle", "stageEmoji", "date", "at", "by", "play", "work", "tell") VALUES
  ('er1', 'c1', 'poetry', 'stage_1', '咏鹅', '🦢', '2026-02-02', '2026-02-02T12:30:00.000Z', 'child', '{"template":"story","attempts":1}', NULL, '{"mode":"family","ok":true}');
