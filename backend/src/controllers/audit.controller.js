const auditService = require('../services/audit.service');

const list = async (req, res) => {
  try {
    const result = await auditService.list(req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('List audit logs error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

module.exports = { list };
