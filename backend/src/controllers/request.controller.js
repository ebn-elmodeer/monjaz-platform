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
      preferredTime: JSON.parse(req.body.preferredTime),
      paymentMethod: 'wallet',
      couponCode: req.body.couponCode || undefined,
      inspectionType: req.body.inspectionType || 'remote'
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

// رقم تواصل العميل — يُكشف لفني الطلب فقط
const getCustomerContact = async (req, res) => {
  try {
    const contact = await requestService.getCustomerContactForProvider(req.params.id, req.user.userId);
    res.json({ success: true, data: { phone: contact.phone, name: contact.name } });
  } catch (error) {
    if (error.message.includes('غير موجود')) {
      return res.status(404).json({ success: false, message: error.message });
    }
    if (error.message.includes('صلاحية')) {
      return res.status(403).json({ success: false, message: error.message });
    }
    console.error('Get customer contact error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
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
        error.message.includes('ليس في حالة انتظار') ||
        error.message.includes('رسوم الكشف') ||
        error.message.includes('حضورك')) {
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
        error.message.includes('الإثبات') ||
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
        error.message.includes('لم يكتمل') ||
        error.message.includes('أكد استلام')) {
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

const offerPrice = async (req, res) => {
  try {
    const request = await requestService.offerPrice(req.params.id, req.user.userId, req.body.agreedPrice, req.body.reason, req.body.materialsIncluded);
    res.json({ success: true, message: 'تم إرسال عرض السعر للعميل', data: request });
  } catch (error) {
    const code = error.status || (error.message.includes('غير موجود') ? 404
      : error.message.includes('صلاحية') ? 403 : 409);
    console.error('Offer price error:', error);
    res.status(code).json({ success: false, message: error.message });
  }
};

const respondPrice = async (req, res) => {
  try {
    const accept = req.body.accept === true || req.body.accept === 'true';
    const request = await requestService.respondPrice(req.params.id, req.user.userId, accept, req.body.reason);
    res.json({ success: true, message: accept ? 'تمت الموافقة على السعر' : 'تم رفض السعر', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    console.error('Respond price error:', error);
    res.status(code).json({ success: false, message: error.message });
  }
};

const uploadReceipt = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'أرفق صورة إيصال التحويل' });
    }
    const request = await requestService.uploadPaymentReceipt(req.params.id, req.user.userId, req.file.filename);
    res.json({ success: true, message: 'تم إرسال الإيصال بانتظار تأكيد المنصة', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    console.error('Upload receipt error:', error);
    res.status(code).json({ success: false, message: error.message });
  }
};

const counterPrice = async (req, res) => {
  try {
    const request = await requestService.counterPrice(req.params.id, req.user.userId, req.body.price, req.body.reason);
    res.json({ success: true, message: 'تم إرسال مساومتك للفني', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const providerRespondPrice = async (req, res) => {
  try {
    const accept = req.body.accept === true || req.body.accept === 'true';
    const request = await requestService.providerRespondPrice(req.params.id, req.user.userId, accept, req.body.reason);
    res.json({ success: true, message: accept ? 'وافقت على سعر العميل' : 'رفضت مساومة العميل', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const confirmPayment = async (req, res) => {
  try {
    const request = await requestService.confirmPayment(req.params.id);
    res.json({ success: true, message: 'تم حجز المبلغ عند المنصة', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const releasePayment = async (req, res) => {
  try {
    const request = await requestService.releasePayment(req.params.id);
    res.json({ success: true, message: 'تم تحويل مستحقات الفني', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const refundPayment = async (req, res) => {
  try {
    const request = await requestService.refundPayment(req.params.id);
    res.json({ success: true, message: 'تم استرداد المبلغ للعميل', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const uploadInspectionReceipt = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(422).json({ success: false, message: 'أرفق صورة إيصال تحويل الكشف' });
    }
    const request = await requestService.uploadInspectionReceipt(req.params.id, req.user.userId, req.file.filename);
    res.json({ success: true, message: 'تم إرسال إيصال الكشف بانتظار تأكيد المنصة', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const confirmInspectionPayment = async (req, res) => {
  try {
    const request = await requestService.confirmInspectionPayment(req.params.id);
    res.json({ success: true, message: 'تم حجز رسوم الكشف', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const releaseInspectionPayment = async (req, res) => {
  try {
    const request = await requestService.releaseInspectionPayment(req.params.id);
    res.json({ success: true, message: 'تم تحويل الكشف كاملًا للفني', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const refundInspectionPayment = async (req, res) => {
  try {
    const request = await requestService.refundInspectionPayment(req.params.id);
    res.json({ success: true, message: 'تم استرداد الكشف للعميل', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const completeWithProof = async (req, res) => {
  try {
    if (!req.files || !req.files.length) {
      return res.status(422).json({ success: false, message: 'أرفق صورة إثبات واحدة على الأقل' });
    }
    const request = await requestService.completeWithProof(req.params.id, req.user.userId, req.files.map(f => f.filename), req.body.note);
    res.json({ success: true, message: 'تم إنهاء الخدمة مع صور الإثبات', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const confirmReceipt = async (req, res) => {
  try {
    const request = await requestService.confirmReceipt(req.params.id, req.user.userId);
    res.json({ success: true, message: 'تم تأكيد الاستلام — يمكنك التقييم الآن', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const markArrived = async (req, res) => {
  try {
    const request = await requestService.markArrived(req.params.id, req.user.userId);
    res.json({ success: true, message: 'تم إعلان الوصول — بانتظار تأكيد العميل', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const confirmArrival = async (req, res) => {
  try {
    const request = await requestService.confirmArrival(req.params.id, req.user.userId);
    res.json({ success: true, message: 'تم تأكيد وصول الفني ✓', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

// العميل يحوّل الكشف عن بُعد إلى زيارة ميدانية (إجراء صريح منه فقط)
const escalateInspection = async (req, res) => {
  try {
    const request = await requestService.escalateToOnsite(req.params.id, req.user.userId, req.body.reason);
    res.json({ success: true, message: 'تم تحويل الكشف إلى زيارة ميدانية — الفني هيحضر للموقع', data: request });
  } catch (error) {
    const code = error.status && error.status >= 400 && error.status < 500 ? error.status : 409;
    console.error('Escalate inspection error:', error);
    res.status(code).json({ success: false, message: error.message });
  }
};

const requestStart = async (req, res) => {
  try {
    const request = await requestService.requestStart(req.params.id, req.user.userId);
    res.json({ success: true, message: 'تم طلب بدء الشغل — بانتظار تأكيد العميل', data: request });
  } catch (error) {
    const code = error.status || (error.message.includes('غير موجود') ? 404
      : error.message.includes('صلاحية') ? 403 : 409);
    res.status(code).json({ success: false, message: error.message });
  }
};

const confirmStart = async (req, res) => {
  try {
    const request = await requestService.confirmStart(req.params.id, req.user.userId);
    res.json({ success: true, message: 'تم تأكيد بدء الشغل — التنفيذ بدأ رسميًا ✓', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const providerCancel = async (req, res) => {
  try {
    const request = await requestService.providerCancel(req.params.id, req.user.userId, req.body.reason);
    res.json({ success: true, message: 'تم إلغاء الطلب', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

const updateLocation = async (req, res) => {
  try {
    const request = await requestService.updateLocation(req.params.id, req.user.userId, req.body.lat, req.body.lng);
    res.json({ success: true, message: 'تم تحديث موقعك — العميل يراك على الخريطة', data: request });
  } catch (error) {
    const code = error.message.includes('غير موجود') ? 404 : 409;
    res.status(code).json({ success: false, message: error.message });
  }
};

// التحقق من كوبون قبل إنشاء الطلب (لا يكشف المزيد من التفاصيل إلا الكوبون نفسه)
const checkCoupon = async (req, res) => {
  try {
    const { providerId, couponCode } = req.body;
    if (!providerId || !couponCode) {
      return res.status(422).json({ success: false, message: 'رقم مقدم الخدمة وكود الكوبون مطلوبان' });
    }
    const { validateCoupon, calcDiscount } = require('../services/coupon.service');
    const providerProfile = await require('../models/ProviderProfile').findOne({ userId: providerId }).lean();
    if (!providerProfile) {
      return res.status(404).json({ success: false, message: 'ملف مقدم الخدمة غير موجود' });
    }
    // حالة المشترك تُقرأ من السيرفر — مش من التطبيق/الويب (منع تزيين كوبون VIP10 لغير مشترك)
    const activeSubscriber = await require('../services/subscription.service').isActiveSubscriber(req.user.userId);
    const coupon = await validateCoupon(couponCode, activeSubscriber);
    const baseFee = providerProfile.inspectionFee;
    const discount = calcDiscount(coupon, baseFee);
    res.json({
      success: true,
      data: {
        baseFee,
        discount,
        finalFee: Math.max(0, baseFee - discount),
        type: coupon.type,
        appliesTo: coupon.appliesTo,
        subscriberOnly: !!coupon.subscriberOnly
      }
    });
  } catch (error) {
    const known = ['غير موجود', 'مفعل', 'صلاحية', 'استُنفدت', 'ينطبق', 'حصري'];
    if (known.some(k => error.message.includes(k))) {
      return res.status(422).json({ success: false, message: error.message });
    }
    console.error('Check coupon error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// الفني يسجّل نتيجة الكشف (المشكلة + المطلوب) — العميل بعدين يقرر يكمّل ولا لا
const submitInspection = async (req, res) => {
  try {
    const request = await requestService.submitInspection(req.params.id, req.user.userId, req.body.inspectionNote);
    res.json({ success: true, message: 'تم تسجيل نتيجة الكشف — بانتظار قرار العميل', data: request });
  } catch (error) {
    const code = error.status || (error.message.includes('غير موجود') ? 404
      : error.message.includes('صلاحية') ? 403 : 422);
    console.error('Submit inspection error:', error);
    res.status(code).json({ success: false, message: error.message });
  }
};

// العميل يقرر الاستمرار مع الفني بعد الكشف (yes/no)
const decideContinue = async (req, res) => {
  try {
    const request = await requestService.decideContinue(req.params.id, req.user.userId, req.body.decision, req.body.note);
    res.json({
      success: true,
      message: req.body.decision === 'yes' ? 'تم تسجيل موافقتك على الاستمرار' : 'تم تسجيل قرارك — أُلغي الطلب',
      data: request
    });
  } catch (error) {
    const code = error.status || (error.message.includes('غير موجود') ? 404
      : error.message.includes('صلاحية') ? 403
      : error.message.includes('تم اتخاذ القرار بالفعل') ? 409 : 422);
    console.error('Decide continue error:', error);
    res.status(code).json({ success: false, message: error.message });
  }
};

// الفني يقيّم العميل (بعد بدء الشغل)
const rateCustomer = async (req, res) => {
  try {
    const review = await requestService.rateCustomer(req.params.id, req.user.userId, req.body.rating, req.body.comment);
    res.status(201).json({ success: true, message: 'تم تسجيل تقييمك للعميل', data: review });
  } catch (error) {
    const known = ['غير موجود', 'صلاحية', 'مسبقًا', 'التقييم متاح'];
    if (known.some(k => error.message.includes(k))) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({ success: false, message: error.message });
    }
    if (error.message.includes('يجب أن يكون')) {
      return res.status(422).json({ success: false, message: error.message });
    }
    console.error('Rate customer error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// مراجعات الطلب في الاتجاهين
const getRequestReviews = async (req, res) => {
  try {
    const reviews = await requestService.getRequestReviews(req.params.id, req.user.userId, req.user.role);
    res.json({ success: true, data: { reviews } });
  } catch (error) {
    if (error.message.includes('غير موجود')) return res.status(404).json({ success: false, message: error.message });
    if (error.message.includes('صلاحية')) return res.status(403).json({ success: false, message: error.message });
    console.error('Get request reviews error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// فتح نزاع على طلب — متاح للعميل أو الفني المشارك في الطلب
const openDispute = async (req, res) => {
  try {
    const dispute = await require('../services/dispute.service').openDispute(req.params.id, req.user.userId, req.body.reason, req.body.details);
    res.status(201).json({ success: true, message: 'تم فتح النزاع — ستراجع الإدارة التفاصيل', data: dispute });
  } catch (error) {
    const known = ['غير موجود', 'صلاحية', 'بالفعل', 'غير صحيح', 'تفاصيل أكثر'];
    if (known.some(k => error.message.includes(k))) {
      return res.status(error.message.includes('غير موجود') ? 404 : 409).json({ success: false, message: error.message });
    }
    console.error('Open dispute error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

// عرض نزاع الطلب (الطرفان + الأدمن)
const getDispute = async (req, res) => {
  try {
    const dispute = await require('../services/dispute.service').getDispute(req.params.id, req.user.userId, req.user.role);
    res.json({ success: true, data: { dispute } });
  } catch (error) {
    if (error.message.includes('غير موجود')) return res.status(404).json({ success: false, message: error.message });
    if (error.message.includes('صلاحية')) return res.status(403).json({ success: false, message: error.message });
    console.error('Get dispute error:', error);
    res.status(500).json({ success: false, message: 'حدث خطأ في الخادم' });
  }
};

/* ---------- البنود/المواد الإضافية ---------- */
const addMaterial = async (req, res) => {
  try {
    const r = await require('../services/material.service').addMaterial(
      req.params.id, req.user.userId, req.body, req.file ? req.file.filename : null
    );
    res.status(201).json({ success: true, message: 'تمت إضافة البند — بانتظار موافقة العميل', data: r.extraItems });
  } catch (e) {
    res.status(e.message.includes('غير موجود') ? 404 : 409).json({ success: false, message: e.message });
  }
};
const respondMaterial = async (req, res) => {
  try {
    const r = await require('../services/material.service').respondMaterial(
      req.params.id, req.params.itemId, req.user.userId, req.body.accept === true || req.body.accept === 'true', req.body.note
    );
    res.json({ success: true, message: 'تم تسجيل ردك على البند', data: r.extraItems });
  } catch (e) {
    res.status(409).json({ success: false, message: e.message });
  }
};
const payMaterial = async (req, res) => {
  try {
    const r = await require('../services/material.service').payMaterial(
      req.params.id, req.params.itemId, req.user.userId, req.file ? req.file.filename : null
    );
    res.json({ success: true, message: 'تم رفع إيصال البند — بانتظار تأكيد الإدارة', data: r.extraItems });
  } catch (e) {
    res.status(400).json({ success: false, message: e.message });
  }
};
const confirmMaterial = async (req, res) => {
  try {
    const r = await require('../services/material.service').confirmMaterial(req.params.id, req.params.itemId, req.body.note);
    res.json({ success: true, message: 'تمت مراجعة البند ✓', data: r.extraItems });
  } catch (e) {
    res.status(409).json({ success: false, message: e.message });
  }
};

/* ---------- العميل يضيف زيادة اختيارية ---------- */
const addCustomerOptional = async (req, res) => {
  try {
    const r = await require('../services/material.service').addCustomerOptional(req.params.id, req.user.userId, req.body);
    res.status(201).json({ success: true, message: 'تم تسجيل الزيادة على حسابك ✓', data: r.extraItems });
  } catch (e) {
    res.status(e.message.includes('غير موجود') ? 404 : 409).json({ success: false, message: e.message });
  }
};

/* ---------- حذف بند (أدمن) ---------- */
const deleteMaterial = async (req, res) => {
  try {
    const r = await require('../services/material.service').deleteMaterial(req.params.id, req.params.itemId);
    res.json({ success: true, message: 'تم حذف البند', data: r.extraItems });
  } catch (e) {
    res.status(e.message.includes('غير موجود') ? 404 : 409).json({ success: false, message: e.message });
  }
};

module.exports = {
  createRequest,
  getMyRequests,
  getRequestById,
  getCustomerContact,
  acceptRequest,
  rejectRequest,
  updateRequestStatus,
  cancelRequest,
  createRating,
  rateCustomer,
  getRequestReviews,
  openDispute,
  getDispute,
  checkCoupon,
  addMaterial,
  addCustomerOptional,
  respondMaterial,
  payMaterial,
  confirmMaterial,
  deleteMaterial,
  offerPrice,
  respondPrice,
  counterPrice,
  providerRespondPrice,
  completeWithProof,
  confirmReceipt,
  updateLocation,
  markArrived,
  confirmArrival,
  escalateInspection,
  submitInspection,
  decideContinue,
  requestStart,
  confirmStart,
  providerCancel,
  uploadInspectionReceipt,
  confirmInspectionPayment,
  releaseInspectionPayment,
  refundInspectionPayment,
  uploadReceipt,
  confirmPayment,
  releasePayment,
  refundPayment
};