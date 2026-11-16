// جدولة الفنيين — حساب المواعيد المتاحة لليوم بناءً على الجدول الأسبوعي + الطلبات القائمة
const ServiceRequest = require('../models/ServiceRequest');
const ProviderProfile = require('../models/ProviderProfile');

const DEFAULT_SCHEDULE = [
  { day: 0, from: '09:00', to: '17:00', available: true },
  { day: 1, from: '09:00', to: '17:00', available: true },
  { day: 2, from: '09:00', to: '17:00', available: true },
  { day: 3, from: '09:00', to: '17:00', available: true },
  { day: 4, from: '09:00', to: '17:00', available: true },
  { day: 5, from: '09:00', to: '14:00', available: true },
  { day: 6, from: '09:00', to: '17:00', available: true }
];

// الجدول الأسبوعي للفني — لو فاضي، يُستخدم الجدول الافتراضي
const getMySchedule = async (providerId) => {
  const profile = await ProviderProfile.findOne({ userId: providerId }).select('weeklySchedule').lean();
  const stored = (profile && profile.weeklySchedule) || [];
  const map = new Map(stored.map(s => [s.day, s]));
  return DEFAULT_SCHEDULE.map(d => {
    const s = map.get(d.day);
    return s ? { day: d.day, from: s.from, to: s.to, available: s.available } : d;
  });
};

const setMySchedule = async (providerId, schedule) => {
  // schedule: array of { day, from, to, available }
  if (!Array.isArray(schedule)) throw new Error('الجدول يجب أن يكون مصفوفة');
  const clean = [];
  const seen = new Set();
  for (const s of schedule) {
    const day = Number(s.day);
    if (!Number.isInteger(day) || day < 0 || day > 6) throw new Error('رقم اليوم غير صحيح');
    if (seen.has(day)) throw new Error('يوم مكرر في الجدول');
    seen.add(day);
    const from = String(s.from || '09:00');
    const to = String(s.to || '17:00');
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(from) || !/^([01]\d|2[0-3]):([0-5]\d)$/.test(to)) {
      throw new Error('صيغة الوقت غير صحيحة (HH:MM)');
    }
    if (from >= to) throw new Error('وقت البداية يجب أن يكون قبل وقت النهاية');
    clean.push({ day, from, to, available: !!s.available });
  }
  const profile = await ProviderProfile.findOneAndUpdate(
    { userId: providerId },
    { $set: { weeklySchedule: clean } },
    { new: true, runValidators: true }
  );
  if (!profile) throw new Error('ملف مقدم الخدمة غير موجود');
  return getMySchedule(providerId);
};

const pad = (n) => String(n).padStart(2, '0');

// المواعيد المتاحة للفني في يوم محدد — تخرج كل slot متاح (1 ساعة)
const getAvailableSlots = async (providerId, date) => {
  const d = new Date(date);
  if (isNaN(d.getTime())) throw new Error('تاريخ غير صحيح');

  const schedule = await getMySchedule(providerId);
  const daySchedule = schedule.find(s => s.day === d.getDay());
  if (!daySchedule || !daySchedule.available) return { slots: [], reason: 'الفني غير متاح في هذا اليوم' };

  const [fromH, fromM] = daySchedule.from.split(':').map(Number);
  const [toH, toM] = daySchedule.to.split(':').map(Number);
  const startMinutes = fromH * 60 + fromM;
  const endMinutes = toH * 60 + toM;

  // الطلبات القائمة للفني في هذا اليوم (تحجز المواعيد)
  const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  const activeRequests = await ServiceRequest.find({
    providerId,
    'preferredTime.date': { $gte: dayStart, $lte: dayEnd },
    status: { $in: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'ARRIVED', 'STARTED', 'COMPLETED'] }
  }).select('preferredTime').lean();

  const parseHM = (s) => {
    if (!s || typeof s !== 'string') return null;
    const parts = s.split(':');
    if (parts.length !== 2) return null;
    const h = Number(parts[0]), m = Number(parts[1]);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  };

  const slots = [];
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  for (let m = startMinutes; m + 60 <= endMinutes; m += 60) {
    const slotFrom = `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
    const slotTo = `${pad(Math.floor((m + 60) / 60))}:${pad((m + 60) % 60)}`;

    // لو اليوم الحالي — إخفاء المواعيد اللي عدّت
    if (isToday) {
      const slotDate = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(m / 60), m % 60);
      if (slotDate.getTime() < now.getTime()) continue;
    }

    // تعارض مع طلب قائم في نفس اليوم؟
    const conflict = activeRequests.some(r => {
      const rf = parseHM(r.preferredTime.timeFrom);
      const rt = parseHM(r.preferredTime.timeTo);
      if (rf == null || rt == null) return false;
      const sm = m, se = m + 60;
      return sm < rt && se > rf;
    });

    if (!conflict) slots.push({ from: slotFrom, to: slotTo });
  }

  return { slots, dayAvailable: true };
};

module.exports = { getMySchedule, setMySchedule, getAvailableSlots, DEFAULT_SCHEDULE };
