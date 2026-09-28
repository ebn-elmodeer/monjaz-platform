const chatService = require('../services/chat.service');

const getOrCreateConversation = async (req, res) => {
  try {
    const userId = req.user.userId;
    const userRole = req.user.role;
    const { requestId } = req.body;
    
    const conversation = await chatService.getOrCreateConversation(requestId, userId, userRole);
    
    res.status(201).json({
      success: true,
      message: 'تم إنشاء المحادثة بنجاح',
      data: conversation
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || error.message.includes('صلاحية')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 403).json({
        success: false,
        message: error.message
      });
    }
    console.error('Create conversation error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getConversationById = async (req, res) => {
  try {
    const userId = req.user.userId;
    const conversation = await chatService.getConversationById(req.params.id, userId);
    
    res.json({
      success: true,
      data: conversation
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || error.message.includes('صلاحية')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 403).json({
        success: false,
        message: error.message
      });
    }
    console.error('Get conversation error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getMyConversations = async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await chatService.getUserConversations(userId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Get my conversations error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const getMessages = async (req, res) => {
  try {
    const userId = req.user.userId;
    const result = await chatService.getMessages(req.params.id, userId, req.query);
    
    res.json({
      success: true,
      data: result
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || error.message.includes('صلاحية')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 403).json({
        success: false,
        message: error.message
      });
    }
    console.error('Get messages error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

const sendMessage = async (req, res) => {
  try {
    const senderId = req.user.userId;
    const { text } = req.body;
    const imageFilename = req.file ? req.file.filename : null;
    const message = await chatService.sendMessage(req.params.id, senderId, text, imageFilename);
    
    res.status(201).json({
      success: true,
      message: 'تم إرسال الرسالة بنجاح',
      data: message
    });
  } catch (error) {
    if (error.message.includes('غير موجود') || error.message.includes('صلاحية') || error.message.includes('نص أو صورة')) {
      return res.status(error.message.includes('غير موجود') ? 404 : 400).json({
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
    console.error('Send message error:', error);
    res.status(500).json({
      success: false,
      message: 'حدث خطأ في الخادم'
    });
  }
};

module.exports = {
  getOrCreateConversation,
  getConversationById,
  getMyConversations,
  getMessages,
  sendMessage
};