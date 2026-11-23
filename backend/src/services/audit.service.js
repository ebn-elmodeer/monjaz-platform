const AuditLog = require('../models/AuditLog');
const { clampLimit, clampPage } = require('../utils/security');

// تسجيل حدث تدقيق — fire-and-forget: لا يرمي خطأ أبدًا حتى لا يكسر العملية الأصلية
const record = async ({ actorId, actorName, action, targetType, targetId, details } = {}) => {
  try {
    await AuditLog.create({
      actorId,
      actorName,
      action,
      targetType,
      targetId,
      details
    });
  } catch (error) {
    console.error('Audit log record error:', error.message);
  }
};

// قائمة سجل التدقيق — الأحدث أولًا مع فلترة اختيارية حسب الإجراء
const list = async ({ page, limit, action } = {}) => {
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);

  const filter = {};
  if (action) filter.action = String(action);

  const skip = (safePage - 1) * safeLimit;

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    AuditLog.countDocuments(filter)
  ]);

  return {
    logs,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

module.exports = { record, list };
