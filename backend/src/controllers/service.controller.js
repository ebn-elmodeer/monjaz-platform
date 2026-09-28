const serviceService = require('../services/service.service');

const getAllServices = async (req, res) => {
  try {
    // Check if user is admin (from auth middleware)
    const includeInactive = req.user && req.user.role === 'admin';
    const services = includeInactive 
      ? await serviceService.getAllServicesAdmin(req.query)
      : await serviceService.getAllServices(req.query);
    
    res.json({
      success: true,
      data: services
    });
  } catch (error) {
    console.error('Get all services error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getServiceById = async (req, res) => {
  try {
    const service = await serviceService.getServiceById(req.params.id);
    
    if (!service) {
      return res.status(404).json({
        success: false,
        message: 'الخدمة غير موجودة'
      });
    }
    
    res.json({
      success: true,
      data: service
    });
  } catch (error) {
    console.error('Get service by id error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const createService = async (req, res) => {
  try {
    const service = await serviceService.createService(req.body);
    
    res.status(201).json({
      success: true,
      message: 'تم إنشاء الخدمة بنجاح',
      data: service
    });
  } catch (error) {
    if (error.message.includes('مستخدم بالفعل')) {
      return res.status(409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Create service error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const updateService = async (req, res) => {
  try {
    const service = await serviceService.updateService(req.params.id, req.body);
    
    res.json({
      success: true,
      message: 'تم تحديث الخدمة بنجاح',
      data: service
    });
  } catch (error) {
    if (error.message.includes('غير موجودة')) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    if (error.message.includes('مستخدم بالفعل')) {
      return res.status(409).json({
        success: false,
        message: error.message
      });
    }
    console.error('Update service error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const deleteService = async (req, res) => {
  try {
    await serviceService.deleteService(req.params.id);
    
    res.json({
      success: true,
      message: 'تم إلغاء تفعيل الخدمة بنجاح'
    });
  } catch (error) {
    if (error.message.includes('غير موجودة')) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    console.error('Delete service error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const permanentDeleteService = async (req, res) => {
  try {
    await serviceService.permanentDelete(req.params.id);

    res.json({
      success: true,
      message: 'تم مسح الخدمة نهائيًا'
    });
  } catch (error) {
    if (error.code === 'REFERENCED') {
      return res.status(409).json({
        success: false,
        message: error.message
      });
    }
    if (error.message.includes('غير موجودة')) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    console.error('Permanent delete service error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

module.exports = {
  getAllServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
  permanentDeleteService
};