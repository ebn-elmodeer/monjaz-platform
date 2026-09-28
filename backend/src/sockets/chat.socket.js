const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const ServiceRequest = require('../models/ServiceRequest');

const joinConversation = async (socket, conversationId) => {
  try {
    const conversation = await Conversation.findById(conversationId);
    
    if (!conversation) {
      return { success: false, error: 'المحادثة غير موجودة' };
    }
    
    const isCustomer = conversation.customerId.toString() === socket.user.userId;
    const isProvider = conversation.providerId.toString() === socket.user.userId;
    
    if (!isCustomer && !isProvider) {
      return { success: false, error: 'ليس لديك صلاحية للوصول لهذه المحادثة' };
    }
    
    const roomName = `conversation:${conversationId}`;
    socket.join(roomName);
    
    return { success: true, roomName };
  } catch (error) {
    console.error('Join conversation error:', error);
    return { success: false, error: 'حدث خطأ في الانضمام للمحادثة' };
  }
};

const leaveConversation = async (socket, conversationId) => {
  const roomName = `conversation:${conversationId}`;
  socket.leave(roomName);
};

const sendMessage = async (socket, conversationId, text) => {
  try {
    if (!text || !text.trim()) {
      return { success: false, error: 'نص الرسالة مطلوب' };
    }
    
    if (text.length > 2000) {
      return { success: false, error: 'نص الرسالة لا يمكن أن يتجاوز 2000 حرف' };
    }
    
    const conversation = await Conversation.findById(conversationId);
    
    if (!conversation) {
      return { success: false, error: 'المحادثة غير موجودة' };
    }
    
    const isCustomer = conversation.customerId.toString() === socket.user.userId;
    const isProvider = conversation.providerId.toString() === socket.user.userId;
    
    if (!isCustomer && !isProvider) {
      return { success: false, error: 'ليس لديك صلاحية للإرسال في هذه المحادثة' };
    }
    
    // Create message
    const message = await Message.create({
      conversationId,
      senderId: socket.user.userId,
      text: text.trim()
    });
    
    // Update conversation updatedAt
    conversation.updatedAt = new Date();
    await conversation.save();
    
    // Populate sender info
    const populatedMessage = await Message.findById(message._id)
      .populate('senderId', 'name role');
    
    // Emit to conversation room
    const roomName = `conversation:${conversationId}`;
    socket.to(roomName).emit('message:new', populatedMessage);
    
    return { success: true, message: populatedMessage };
  } catch (error) {
    console.error('Send message error:', error);
    return { success: false, error: 'حدث خطأ في إرسال الرسالة' };
  }
};

module.exports = {
  joinConversation,
  leaveConversation,
  sendMessage
};