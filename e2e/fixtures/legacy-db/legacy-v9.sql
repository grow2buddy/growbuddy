-- GrowBuddy 历史数据库 fixture：schemaVersion 9（约 2025 年末）
-- 结构特征：数据库刚落地，只有核心打卡 / 目标 / 勋章 / 奖励 / 计时 / 史诗表；
--           还没有记账本（v10）、学段列（v12）、库存与必打卡（v14/v15）等。
-- 刻意保留一处历史缺陷：checkins 没有主键（GB-001），升级时应重建并保留数据。
PRAGMA foreign_keys = OFF;

CREATE TABLE "meta" ("key" TEXT PRIMARY KEY, "value" TEXT);
CREATE TABLE "settings" ("id" INTEGER PRIMARY KEY CHECK ("id" = 1), "data" TEXT);

CREATE TABLE "children" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "avatar" TEXT, "color" TEXT, "createdAt" TEXT
);

CREATE TABLE "activities" (
  "id" TEXT PRIMARY KEY, "name" TEXT, "emoji" TEXT, "category" TEXT, "type" TEXT,
  "group" TEXT, "weeklyGoal" INTEGER, "ledgerTrigger" TEXT, "archived" INTEGER
);

CREATE TABLE "goals" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "name" TEXT, "description" TEXT,
  "category" TEXT, "startDate" TEXT, "endDate" TEXT, "target" INTEGER, "unit" TEXT,
  "progress" INTEGER, "status" TEXT, "milestones" TEXT, "boundActivityId" TEXT,
  "stepPerCheckin" INTEGER, "badgeRuleId" TEXT, "createdAt" TEXT, "updatedAt" TEXT,
  "completedAt" TEXT, "abandonedAt" TEXT, "history" TEXT
);

-- 老版本建表时漏掉主键，升级时由 ensurePrimaryKeys 重建
CREATE TABLE "checkins" (
  "id" TEXT, "childId" TEXT, "activityId" TEXT, "date" TEXT, "at" TEXT,
  "by" TEXT, "note" TEXT, "images" TEXT, "shared" INTEGER, "sharedAt" TEXT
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
  "device" TEXT, "minutes" INTEGER, "category" TEXT, "stock" INTEGER, "archived" INTEGER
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
  "by" TEXT
);

CREATE TABLE "epic_enrollments" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageBand" TEXT,
  "startedAt" TEXT, "completedAt" TEXT, "titles" TEXT, "collectibles" TEXT
);

CREATE TABLE "epic_stage_records" (
  "id" TEXT PRIMARY KEY, "childId" TEXT, "epicId" TEXT, "stageId" TEXT,
  "stageTitle" TEXT, "stageEmoji" TEXT, "date" TEXT, "at" TEXT, "by" TEXT,
  "play" TEXT, "work" TEXT
);

INSERT INTO "meta" ("key", "value") VALUES
  ('schemaVersion', '9'),
  ('activeChildId', 'c1'),
  ('initialized', '1');

INSERT INTO "settings" ("id", "data") VALUES (1, '{"parentPin":"1234","autoLaunch":false,"display":{"enabled":true,"carouselSeconds":20,"holidays":[]},"timer":{"warnMinutes":5,"announce":true,"autoOffTv":false,"tvDeviceId":"","tvDeviceName":""}}');

INSERT INTO "children" ("id", "name", "avatar", "color", "createdAt") VALUES
  ('c1', '小满', '🐣', 'mint', '2026-01-01T00:00:00.000Z'),
  ('c2', '小禾', '🐥', 'sky', '2026-01-02T00:00:00.000Z');

INSERT INTO "activities" ("id", "name", "emoji", "category", "type", "group", "weeklyGoal", "ledgerTrigger", "archived") VALUES
  ('act_read', '亲子阅读', '📚', 'reading', 'behavior', NULL, 5, NULL, 0),
  ('act_draw', '画画', '🎨', 'create', 'work', 'art', 3, NULL, 0),
  ('act_poem_old', '背古诗（已停用）', '📜', 'poetry', 'behavior', NULL, 1, NULL, 1);

INSERT INTO "goals" ("id", "childId", "name", "description", "category", "startDate", "endDate", "target", "unit", "progress", "status", "milestones", "boundActivityId", "stepPerCheckin", "badgeRuleId", "createdAt", "updatedAt", "completedAt", "abandonedAt", "history") VALUES
  ('g1', 'c1', '读完 10 本书', '每天亲子阅读', 'reading', '2026-01-01', '2026-12-31', 10, '本', 2, 'active', '[{"id":"m1","title":"过半","at":5}]', 'act_read', 1, NULL, '2026-01-01T00:00:00.000Z', '2026-01-06T00:00:00.000Z', NULL, NULL, '[]');

INSERT INTO "checkins" ("id", "childId", "activityId", "date", "at", "by", "note", "images") VALUES
  ('k1', 'c1', 'act_draw', '2026-01-05', '2026-01-05T12:00:00.000Z', 'child', '画了一只小猫', '[{"path":"works/k1.jpg","width":800,"height":600,"size":12000,"mime":"image/jpeg"}]'),
  ('k2', 'c1', 'act_read', '2026-01-06', '2026-01-06T12:00:00.000Z', 'child', '读了《好饿的毛毛虫》', '[]');

INSERT INTO "rules" ("id", "name", "emoji", "description", "type", "threshold", "activityId", "group", "goalId", "repeat", "levels", "tier", "enabled") VALUES
  ('rule_read', '阅读达人', '🏅', '累计阅读', 'activity', 1, 'act_read', NULL, NULL, NULL, '[1,3,7,15]', 'bronze', 1),
  ('rule_goal_read', '阅读目标', '🎯', '目标达成', 'goal', 10, NULL, NULL, 'g1', NULL, NULL, 'silver', 1);

INSERT INTO "awards" ("id", "childId", "ruleId", "date", "at", "period", "level", "medals") VALUES
  ('aw1', 'c1', 'rule_read', '2026-01-05', '2026-01-05T12:00:00.000Z', '2026-01-05', 2, 10);

INSERT INTO "badge_rounds" ("id", "childId", "ruleId", "round", "baseline", "at") VALUES
  ('br1', 'c1', 'rule_read', 1, 3, '2026-01-05T12:00:00.000Z');

INSERT INTO "rewards" ("id", "name", "emoji", "type", "cost", "device", "minutes", "category", "archived") VALUES
  ('r1', '看动画片', '📺', 'time', 5, 'tv', 20, 'screen', 0),
  ('r2', '一颗冰淇淋', '🍦', 'item', 1, NULL, NULL, 'food', 0);

INSERT INTO "redemptions" ("id", "childId", "reward", "cost", "note", "date", "at", "rewardId", "type", "device", "minutes", "used", "usedAt") VALUES
  ('rd1', 'c1', '看动画片', 5, NULL, '2026-01-05', '2026-01-05T18:00:00.000Z', 'r1', 'time', 'tv', 20, 1, '2026-01-05T18:05:00.000Z');

INSERT INTO "timers" ("id", "childId", "title", "emoji", "minutes", "startedAt", "endsAt", "status", "source", "createdBy", "action", "device", "redemptionId", "warnedAt", "endedAt", "actionResult", "actionError") VALUES
  ('t1', 'c1', '看动画片', '📺', 20, '2026-01-05T18:05:00.000Z', '2026-01-05T18:25:00.000Z', 'done', 'reward', 'child', 'none', 'tv', 'rd1', '2026-01-05T18:20:00.000Z', '2026-01-05T18:25:00.000Z', NULL, NULL);

INSERT INTO "timer_presets" ("id", "title", "emoji", "minutes", "action") VALUES
  ('p1', '刷牙', '🪥', 3, 'none');

INSERT INTO "medal_adjustments" ("id", "childId", "amount", "reason", "at") VALUES
  ('ma1', 'c1', -2, '漏打扣减', '2026-01-06T09:00:00.000Z');

INSERT INTO "epic_enrollments" ("id", "childId", "epicId", "stageBand", "startedAt", "completedAt", "titles", "collectibles") VALUES
  ('ee1', 'c1', 'poetry', 'lower', '2026-01-01T00:00:00.000Z', NULL, '["小诗人"]', '[]');

INSERT INTO "epic_stage_records" ("id", "childId", "epicId", "stageId", "stageTitle", "stageEmoji", "date", "at", "by", "play", "work") VALUES
  ('er1', 'c1', 'poetry', 'stage_1', '咏鹅', '🦢', '2026-01-06', '2026-01-06T12:30:00.000Z', 'child', '{"template":"story","attempts":1}', NULL);
