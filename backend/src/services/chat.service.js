const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const ServiceRequest = require('../models/ServiceRequest');
const { getFileUrl } = require('../middleware/upload.middleware');

const getOrCreateConversation = async (requestId, userId, userRole) => {
  const request = await ServiceRequest.findById(requestId);
  
  if (!request) {
    throw new Error('الطلب غير موجود');
  }
  
  // Verify user is participant in this request
  const isCustomer = request.customerId.toString() === userId;
  const isProvider = request.providerId.toString() === userId;
  
  if (!isCustomer && !isProvider) {
    throw new Error('ليس لديك صلاحية للوصول لهذه المحادثة');
  }
  
  // Try to find existing conversation
  let conversation = await Conversation.findOne({ requestId });
  
  if (!conversation) {
    // Create new conversation
    conversation = await Conversation.create({
      requestId,
      customerId: request.customerId,
      providerId: request.providerId
    });
  }
  
  return conversation;
};

const getConversationById = async (conversationId, userId) => {
  const conversation = await Conversation.findById(conversationId)
    .populate('customerId', 'name profileImage')
    .populate('providerId', 'name profileImage')
    .populate('requestId', 'status serviceId');
  
  if (!conversation) {
    throw new Error('المحادثة غير موجودة');
  }
  
  // Verify user is participant
  const isCustomer = conversation.customerId._id.toString() === userId;
  const isProvider = conversation.providerId._id.toString() === userId;
  
  if (!isCustomer && !isProvider) {
    throw new Error('ليس لديك صلاحية للوصول لهذه المحادثة');
  }
  
  return conversation;
};

const getUserConversations = async (userId, query = {}) => {
  const { page = 1, limit = 20 } = query;
  const { clampLimit, clampPage } = require('../utils/security');
  const safeLimit = clampLimit(limit, 20);
  const safePage = clampPage(page);
  const filter = {
    $or: [
      { customerId: userId },
      { providerId: userId }
    ]
  };
  
  const skip = (safePage - 1) * safeLimit;
  
  const [conversations, total] = await Promise.all([
    Conversation.find(filter)
      .populate('customerId', 'name profileImage')
      .populate('providerId', 'name profileImage')
      .populate({
        path: 'requestId',
        select: 'status serviceId',
        populate: {
          path: 'serviceId',
          select: 'name icon'
        }
      })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(safeLimit),
    Conversation.countDocuments(filter)
  ]);
  
  return {
    conversations,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const getMessages = async (conversationId, userId, query = {}) => {
  const { page = 1, limit = 50 } = query;
  const { clampLimit, clampPage } = require('../utils/security');
  const safeLimit = clampLimit(limit, 50);
  const safePage = clampPage(page);
  
  // Verify conversation exists and user is participant
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw new Error('المحادثة غير موجودة');
  }
  
  const isCustomer = conversation.customerId.toString() === userId;
  const isProvider = conversation.providerId.toString() === userId;
  
  if (!isCustomer && !isProvider) {
    throw new Error('ليس لديك صلاحية للوصول لهذه المحادثة');
  }
  
  const skip = (safePage - 1) * safeLimit;
  
  const [messages, total] = await Promise.all([
    Message.find({ conversationId })
      .populate('senderId', 'name role')
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(safeLimit),
    Message.countDocuments({ conversationId })
  ]);
  
  return {
    messages,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      pages: Math.ceil(total / safeLimit)
    }
  };
};

const sendMessage = async (conversationId, senderId, text, imageFilename) => {
  // Verify conversation exists and user is participant
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw new Error('المحادثة غير موجودة');
  }
  
  const isCustomer = conversation.customerId.toString() === senderId;
  const isProvider = conversation.providerId.toString() === senderId;
  
  if (!isCustomer && !isProvider) {
    throw new Error('ليس لديك صلاحية للإرسال في هذه المحادثة');
  }
  
  // Validate that either text or image is provided
  if (!text && !imageFilename) {
    throw new Error('يجب أن تحتوي الرسالة على نص أو صورة');
  }
  
  // Prepare message data
  const messageData = {
    conversationId,
    senderId
  };
  
  if (text) {
    messageData.text = text;
  }
  
  if (imageFilename) {
    messageData.image = getFileUrl(imageFilename);
  }
  
  // Create message
  const message = await Message.create(messageData);
  
  // Update conversation updatedAt
  conversation.updatedAt = new Date();
  await conversation.save();
  
  return message.populate('senderId', 'name role');
};

module.exports = {
  getOrCreateConversation,
  getConversationById,
  getUserConversations,
  getMessages,
  sendMessage
};