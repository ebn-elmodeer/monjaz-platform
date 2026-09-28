const crypto = require('crypto');

// In-memory OTP store with TTL (in production, use Redis)
class OTPStore {
  constructor() {
    this.store = new Map();
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000); // Cleanup every minute
  }

  generateOTP() {
    return crypto.randomInt(100000, 999999).toString();
  }

  setOTP(phone, otp, ttlMinutes = 10) {
    const expiresAt = Date.now() + ttlMinutes * 60 * 1000;
    this.store.set(phone, { otp, expiresAt });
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
    return true;
  }

  cleanup() {
    const now = Date.now();
    for (const [phone, entry] of this.store.entries()) {
      if (now > entry.expiresAt) {
        this.store.delete(phone);
      }
    }
  }

  shutdown() {
    clearInterval(this.cleanupInterval);
    this.store.clear();
  }
}

const otpStore = new OTPStore();

module.exports = {
  generateOTP: () => otpStore.generateOTP(),
  setOTP: (phone, otp, ttlMinutes) => otpStore.setOTP(phone, otp, ttlMinutes),
  verifyOTP: (phone, otp) => otpStore.verifyOTP(phone, otp),
  shutdown: () => otpStore.shutdown()
};