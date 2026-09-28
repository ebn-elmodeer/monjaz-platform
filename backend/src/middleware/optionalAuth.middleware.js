const { verifyToken } = require('../utils/jwt');
const User = require('../models/User');

const optionalAuthMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return next();
    }

    const token = authHeader.split(' ')[1];
    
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