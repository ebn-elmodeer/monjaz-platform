const { param } = require('express-validator');

const markNotificationReadValidation = [
  param('id')
    .isMongoId()
    .withMessage('معرف الإشعار غير صحيح')
];

module.exports = {
  markNotificationReadValidation
};