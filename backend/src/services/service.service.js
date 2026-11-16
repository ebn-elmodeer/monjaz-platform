const Service = require('../models/Service');
const cache = require('../utils/cache');

const SERVICES_KEY = 'services:active';

const getAllServices = async (query = {}, options = {}) => {
  const { isActive } = query;
  const filter = {};

  // الـ isActive من الـ query مسموح للأدمن فقط — العامة يرون النشطة دائمًا
  if (options.includeInactive && isActive !== undefined) {
    filter.isActive = isActive === 'true';
  } else if (!options.includeInactive) {
    filter.isActive = true;
  }

  // القائمة العامة النشطة تُطلب مع كل تحميل صفحة — كاش 60 ثانية يمتص التكرار
  const useCache = options.includeInactive !== true;
  if (useCache) {
    const hit = cache.get(SERVICES_KEY);
    if (hit) return hit;
  }
  const list = await Service.find(filter).sort({ name: 1 }).lean();
  if (useCache) cache.set(SERVICES_KEY, list, 60 * 1000);
  return list;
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
  
  const created = await Service.create({
    name,
    description,
    icon,
    nameEn: nameEn || '',
    descriptionEn: descriptionEn || '',
    isActive: isActive !== undefined ? isActive : true
  });
  require('../utils/cache').del('services:active'); // إبطال كاش القائمة العامة
  return created;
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
  const saved = await service.save();
  require('../utils/cache').del('services:active'); // إبطال كاش القائمة العامة
  return saved;
};

const deleteService = async (id) => {
  const service = await Service.findById(id);
  if (!service) {
    throw new Error('الخدمة غير موجودة');
  }

  // Soft delete - set isActive to false instead of deleting
  service.isActive = false;
  const saved = await service.save();
  require('../utils/cache').del('services:active');
  return saved;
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
  require('../utils/cache').del('services:active');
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