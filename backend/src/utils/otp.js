const crypto = require('crypto');

// In-memory OTP store with TTL (in production, use Redis)
class OTPStore {
  constructor() {
    this.store = new Map();
    this.attempts = new Map(); // حدود محاولات التخمين لكل رقم
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000); // Cleanup every minute
  }

  generateOTP() {
    return crypto.randomInt(100000, 999999).toString();
  }

  // حد لمحاولات التخمين: 5 محاولات خاطئة في 10 دقائق لكل رقم هاتف
  hitAttempt(phone, max = 5, ttlMinutes = 10) {
    const now = Date.now();
    let e = this.attempts.get(phone);
    if (!e || now > e.resetAt) e = { count: 0, resetAt: now + ttlMinutes * 60 * 1000 };
    e.count += 1;
    this.attempts.set(phone, e);
    return e.count <= max;
  }

  resetAttempts(phone) {
    this.attempts.delete(phone);
  }

  setOTP(phone, otp, ttlMinutes = 10) {
    const expiresAt = Date.now() + ttlMinutes * 60 * 1000;
    this.store.set(phone, { otp, expiresAt });
    this.resetAttempts(phone); // رمز جديد = تنظيف عدّاد المحاولات
  }

  getOTP(phone) {
    const entry = this.store.get(phone);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(phone);
      return null;
    }
    return entry.otp;
  }

  verifyOTP(phone, otp) {
    const storedOTP = this.getOTP(phone);
    if (!storedOTP) return false;
    if (storedOTP !== otp) return false;
    this.store.delete(phone); // OTP can only be used once
    this.resetAttempts(phone);
    return true;
  }

  cleanup() {
    const now = Date.now();
    for (const [phone, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(phone);
      }
    }
    for (const [phone, entry] of this.attempts.entries()) {
      if (now > entry.resetAt) {
        this.attempts.delete(phone);
      }
    }
  }

  shutdown() {
    clearInterval(this.cleanupInterval);
    this.store.clear();
    this.attempts.clear();
  }
}

const otpStore = new OTPStore();

module.exports = {
  generateOTP: () => otpStore.generateOTP(),
  setOTP: (phone, otp, ttlMinutes) => otpStore.setOTP(phone, otp, ttlMinutes),
  verifyOTP: (phone, otp) => otpStore.verifyOTP(phone, otp),
  hitAttempt: (phone, max, ttlMinutes) => otpStore.hitAttempt(phone, max, ttlMinutes),
  resetAttempts: (phone) => otpStore.resetAttempts(phone),
  shutdown: () => otpStore.shutdown()
};
