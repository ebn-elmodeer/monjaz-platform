const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sharp = require('sharp');

// Allowed MIME types and extensions
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

// Max file size: 5MB
const MAX_FILE_SIZE = 5 * 1024 * 1024;

// Max images per request
const MAX_IMAGES_PER_REQUEST = 3;
const MAX_IMAGES_PER_CHAT = 1;

// Ensure upload directory exists
const UPLOAD_DIR = path.join(__dirname, '..', '..', 'uploads', 'images');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// File filter to validate MIME type and extension
const fileFilter = (req, file, cb) => {
  // Check MIME type
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(new Error('نوع الملف غير مدعوم. الأنواع المسموحة: JPEG, PNG, WebP, GIF'), false);
  }

  // Check extension
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return cb(new Error('امتداد الملف غير مدعوم'), false);
  }

  cb(null, true);
};

// Generate unique filename
const generateFilename = (originalname) => {
  const ext = path.extname(originalname).toLowerCase();
  const uuid = crypto.randomBytes(16).toString('hex');
  return `${uuid}${ext}`;
};

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    cb(null, generateFilename(file.originalname));
  }
});

// Create multer instance for request images (max 3)
const uploadRequestImages = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_IMAGES_PER_REQUEST
  }
});

// Multer instance for avatar/profile photo (single image)
const uploadAvatar = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  }
});

// صور البروفايل تُحفظ داخل قاعدة البيانات كـ data URI — السيرفر السحابي (Render) يمسح القرص عند كل إعادة تشغيل
// فيُرفع الملف في الذاكرة، يُضغط، ويُخزّن كنص في Mongo فيبقى بعد أي ريستارت
const uploadAvatarMemory = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 1
  }
});

/// ضغط صورة البروفايل إلى مربع 400px JPEG وإرجاعها data URI جاهز للتخزين في Mongo
const avatarDataUri = async (buffer) => {
  const out = await sharp(buffer)
    .rotate() // احترام اتجاه EXIF في صور الموبايل
    .resize(400, 400, { fit: 'cover', position: 'attention' })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  return 'data:image/jpeg;base64,' + out.toString('base64');
};

/// حذف ملف قديم كان مخزّن على القرص (للحالات القديمة فقط) — الـ data URI ما لهش ملف
const deleteOldAvatarFile = (url) => {
  if (typeof url === 'string' && url.startsWith('/uploads/')) {
    deleteFile(url.split('/').pop());
  }
};

// Multer instance for chat images (max 1)
const uploadChatImage = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_IMAGES_PER_CHAT
  }
});

// Multer instance for provider verification docs:
// idFront(1) + idBack(1) + selfie(1) + portfolio(≤3)
const uploadVerificationDocs = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 6
  }
});

// Error handler for multer errors
const handleMulterError = (err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(422).json({
        success: false,
        message: 'حجم الملف يتجاوز الحد المسموح (5 ميجابايت)'
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT') {
      return res.status(422).json({
        success: false,
        message: `لا يمكن رفع أكثر من ${MAX_IMAGES_PER_REQUEST} صور للطلب`
      });
    }
    if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(422).json({
        success: false,
        message: 'حقل ملف غير متوقع'
      });
    }
  }

  if (err) {
    return res.status(422).json({
      success: false,
      message: err.message
    });
  }

  next();
};

// Helper to get public URL for uploaded file
const getFileUrl = (filename) => {
  return `/uploads/images/${filename}`;
};

// Helper to delete file
const deleteFile = (filename) => {
  const filePath = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
};

// Helper to delete multiple files
const deleteFiles = (filenames) => {
  filenames.forEach(deleteFile);
};

module.exports = {
  uploadRequestImages,
  uploadChatImage,
  uploadAvatar,
  uploadAvatarMemory,
  avatarDataUri,
  deleteOldAvatarFile,
  uploadVerificationDocs,
  handleMulterError,
  getFileUrl,
  deleteFile,
  deleteFiles,
  UPLOAD_DIR,
  MAX_FILE_SIZE,
  MAX_IMAGES_PER_REQUEST,
  MAX_IMAGES_PER_CHAT
};