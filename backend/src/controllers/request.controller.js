const requestService = require('../services/request.service');

const createRequest = async (req, res) => {
  try {
    const customerId = req.user.userId;
    
    // Handle uploaded images - req.files contains uploaded files from multer
    const images = req.files ? req.files.map(file => file.filename) : [];
    
    // Parse JSON fields from form data
    const requestData = {
      providerId: req.body.providerId,
      serviceId: req.body.serviceId,
      description: req.body.description,
      images: images,
      address: JSON.parse(req.body.address),
      preferredTime: JSON.parse(req.body.preferredTime)
    };
    
    const request = await requestService.createRequest(customerId, requestData);
    
    res.status(201).json({
      success: true,
      message: 'تم إرسال طلب الخدمة بنجاح',
      data: request
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || 
        error.message.includes('ليس مقدم خدمة') ||
        error.message.includes('لا يقدم هذه الخدمة') ||
        error.message.includes('غير معتمد') ||
        error.message.includes('غير مفعلة')) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }
    console.error('Create request error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getMyRequests = async (req, res) => {
  try {
    const userId = req.user.userId;
    const userRole = req.user.role;
    const result = await requestService.getUserRequests(userId, userRole, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get my requests error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getRequestById = async (req, res) => {
  try {
    const request = await requestService.getRequestById(req.params.id, req.user.userId, req.user.role);
    
    res.json({
      success: true,
      data: request
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || error.message.includes('صلاحية')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 403).json({
        success: false,
        message: error.message
      });
    }
    console.error('Get request by id error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const acceptRequest = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const request = await requestService.acceptRequest(req.params.id, providerId);
    
    res.json({
      success: true,
      message: 'تم قبول الطلب بنجاح',
      data: request
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || 
        error.message.includes('صلاحية') ||
        error.message.includes('ليس في حالة انتظار')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Accept request error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const rejectRequest = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const { rejectionReason } = req.body;
    const request = await requestService.rejectRequest(req.params.id, providerId, rejectionReason);
    
    res.json({
      success: true,
      message: 'تم رفض الطلب بنجاح',
      data: request
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || 
        error.message.includes('صلاحية') ||
        error.message.includes('ليس في حالة انتظار')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Reject request error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const updateRequestStatus = async (req, res) => {
  try {
    const providerId = req.user.userId;
    const { status } = req.body;
    const request = await requestService.updateRequestStatus(req.params.id, providerId, status);
    
    res.json({
      success: true,
      message: 'تم تحديث حالة الطلب بنجاح',
      data: request
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || 
        error.message.includes('صلاحية') ||
        error.message.includes('لا يمكن') ||
        error.message.includes('الانتقال')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Update request status error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const cancelRequest = async (req, res) => {
  try {
    const customerId = req.user.userId;
    const { reason } = req.body;
    const request = await requestService.cancelRequest(req.params.id, customerId, reason);
    
    res.json({
      success: true,
      message: 'تم إلغاء الطلب بنجاح',
      data: request
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || 
        error.message.includes('صلاحية') ||
        error.message.includes('لا يمكن إلغاء')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Cancel request error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const createRating = async (req, res) => {
  try {
    const customerId = req.user.userId;
    const { rating, comment } = req.body;
    const review = await requestService.createRating(req.params.id, customerId, rating, comment);
    
    res.status(201).json({
      success: true,
      message: 'تم إضافة التقييم بنجاح',
      data: review
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || 
        error.message.includes('صلاحية') ||
        error.message.includes('مسبقًا') ||
        error.message.includes('لم يكتمل')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({
        success: false,
        message: error.message
      });
    }
    if (error.message.includes('يجب أن يكون')) {
      return res.status(422).json({
        success: false,
        message: error.message
      });
    }
    console.error('Create rating error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

module.exports = {
  createRequest,
  getMyRequests,
  getRequestById,
  acceptRequest,
  rejectRequest,
  updateRequestStatus,
  cancelRequest,
  createRating
};