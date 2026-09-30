const Service = require('../models/Service');

const getAllServices = async (query = {}, options = {}) => {
  const { isActive } = query;
  const filter = {};
  
  // Default to active services for public access unless explicitly overridden
  if (isActive !== undefined) {
    filter.isActive = isActive === 'true';
  } else if (!options.includeInactive) {
    filter.isActive = true;
  }
  
  return await Service.find(filter).sort({ name: 1 });
};

const getAllServicesAdmin = async (query = {}) => {
  return await getAllServices(query, { includeInactive: true });
};

const getServiceById = async (id) => {
  return await Service.findById(id);
};

const createService = async (data) => {
  const { name, description, icon, isActive, nameEn, descriptionEn } = data;
  
  const existingService = await Service.findOne({ name });
  if (existingService) {
    throw new Error('اسم الخدمة مستخدم بالفعل');
  }
  
  return await Service.create({
    name,
    description,
    icon,
    nameEn: nameEn || '',
    descriptionEn: descriptionEn || '',
    isActive: isActive !== undefined ? isActive : true
  });
};

const updateService = async (id, data) => {
  const { name, description, icon, isActive, nameEn, descriptionEn } = data;
  
  const service = await Service.findById(id);
  if (!service) {
    throw new Error('الخدمة غير موجودة');
  }
  
  if (name && name !== service.name) {
    const existingService = await Service.findOne({ name });
    if (existingService) {
      throw new Error('اسم الخدمة مستخدم بالفعل');
    }
    service.name = name;
  }
  
  if (description !== undefined) service.description = description;
  if (icon !== undefined) service.icon = icon;
  if (nameEn !== undefined) service.nameEn = nameEn;
  if (descriptionEn !== undefined) service.descriptionEn = descriptionEn;
  if (isActive !== undefined) service.isActive = isActive;
  
  return await service.save();
};

const deleteService = async (id) => {
  const service = await Service.findById(id);
  if (!service) {
    throw new Error('الخدمة غير موجودة');
  }

  // Soft delete - set isActive to false instead of deleting
  service.isActive = false;
  return await service.save();
};

// Hard delete - only when nothing references the service
const permanentDelete = async (id) => {
  const service = await Service.findById(id);
  if (!service) {
    throw new Error('الخدمة غير موجودة');
  }

  const ProviderProfile = require('../models/ProviderProfile');
  const ServiceRequest = require('../models/ServiceRequest');
  const [providersCount, requestsCount] = await Promise.all([
    ProviderProfile.countDocuments({ serviceIds: id }),
    ServiceRequest.countDocuments({ serviceId: id })
  ]);

  if (providersCount > 0 || requestsCount > 0) {
    const err = new Error(`لا يمكن المسح النهائي: الخدمة مرتبطة بـ ${providersCount} فني و ${requestsCount} طلب — عطّلها بدلًا من ذلك`);
    err.code = 'REFERENCED';
    throw err;
  }

  await Service.deleteOne({ _id: id });
  return true;
};

module.exports = {
  getAllServices,
  getAllServicesAdmin,
  getServiceById,
  createService,
  updateService,
  deleteService,
  permanentDelete
};