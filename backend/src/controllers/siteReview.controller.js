const { validationResult } = require('express-validator');
const siteReviewService = require('../services/siteReview.service');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'بيانات غير صحيحة',
      errors: errors.array().map(err => ({ field: err.path, message: err.msg }))
    });
  }
  next();
};

const postReview = async (req, res) => {
  try {
    const review = await siteReviewService.upsertReview(req.user.userId, req.body.rating, req.body.comment);
    res.status(201).json({ success: true, message: 'شكرًا! تم نشر رأيك', data: review });
  } catch (error) {
    console.error('Post site review error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const listPublic = async (req, res) => {
  try {
    const result = await siteReviewService.listPublic(req.query.limit);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('List site reviews error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const adminList = async (req, res) => {
  try {
    const result = await siteReviewService.adminList(req.query);
    res.json({ success: true, data: result });
  } catch (error) {
    console.error('Admin list site reviews error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

const setVisibility = async (req, res) => {
  try {
    const review = await siteReviewService.setVisibility(req.params.id, req.body.isVisible);
    if (!review) {
      return res.status(404).json({ success: false, message: 'الرأي غير موجود' });
    }
    res.json({ success: true, message: 'تم التحديث', data: review });
  } catch (error) {
    console.error('Set site review visibility error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

module.exports = { postReview, listPublic, adminList, setVisibility, handleValidationErrors };
