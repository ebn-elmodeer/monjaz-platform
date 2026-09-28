const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chat.controller');
const { createConversationValidation, getConversationValidation, getMessagesValidation, sendMessageValidation } = require('../validators/chat.validator');
const authMiddleware = require('../middleware/auth.middleware');
const { uploadChatImage, handleMulterError } = require('../middleware/upload.middleware');
const { validationResult } = require('express-validator');

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(422).json({
      success: false,
      message: 'بيانات غير صحيحة',
      errors: errors.array().map(err => ({
        field: err.path,
        message: err.msg
      }))
    });
  }
  next();
};

// All routes require authentication
router.use(authMiddleware);

// Get user's conversations
router.get('/', chatController.getMyConversations);

// Create or get conversation for a request
router.post(
  '/',
  createConversationValidation,
  handleValidationErrors,
  chatController.getOrCreateConversation
);

// Get conversation by ID
router.get('/:id', getConversationValidation, handleValidationErrors, chatController.getConversationById);

// Get messages for a conversation
router.get('/:id/messages', getMessagesValidation, handleValidationErrors, chatController.getMessages);

// Send message in a conversation (with optional image)
router.post(
  '/:id/messages',
  uploadChatImage.single('image'),
  handleMulterError,
  sendMessageValidation,
  handleValidationErrors,
  chatController.sendMessage
);

module.exports = router;