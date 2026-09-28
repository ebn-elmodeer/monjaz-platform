const { body, param } = require('express-validator');

const createConversationValidation = [
  body('requestId')
    .notEmpty()
    .withMessage('معرف الطلب مطلوب')
    .isMongoId()
    .withMessage('معرف الطلب غير صحيح'),
];

const getConversationValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف المحادثة غير صحيح'),
];

const getMessagesValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف المحادثة غير صحيح'),
];

const sendMessageValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف المحادثة غير صحيح'),
  
  body('text')
    .optional()
    .trim()
    .isLength({ max: 2000 })
    .withMessage('نص الرسالة لا يمكن أن يتجاوز 2000 حرف'),
  
  // These fields should NOT be sent by client - they will be ignored
  body('senderId')
    .optional(),
  
  body('conversationId')
    .optional()
];

module.exports = {
  createConversationValidation,
  getConversationValidation,
  getMessagesValidation,
  sendMessageValidation
};