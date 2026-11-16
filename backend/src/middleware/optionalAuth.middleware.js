const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');
const { parseCookies } = require('../utils/cookies');

const optionalAuthMiddleware = async (req, res, next) => {
  try {
    // التوكن من كوكيز httpOnly أولاً ثم من الهيدر
    const cookieToken = parseCookies(req).monjaz_token;
    const authHeader = req.headers.authorization || '';
    const headerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const token = cookieToken || headerToken;

    if (!token) {
      return next();
    }

    const decoded = verifyToken(token);
    
    const user = await User.findById(decoded.userId).select('-passwordHash');
    
    if (!user) {
      return next();
    }

    if (user.status === 'suspended') {
      return next();
    }

    req.user = {
      userId: user._id.toString(),
      role: user.role,
      name: user.name,
      phone: user.phone
    };

    next();
  } catch (error) {
    // Ignore auth errors for optional auth
    next();
  }
};

module.exports = optionalAuthMiddleware;