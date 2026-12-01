const router = require('express').Router();
const { body } = require('express-validator');
const authenticate = require('../../middleware/authenticate');
const adminOnly = require('../../middleware/adminOnly');
const validate = require('../../middleware/validate');
const holidayController = require('../../controller/admin/holidayController');

router.use(authenticate, adminOnly);

router.get('/holidays', holidayController.getHolidays);

router.post('/holidays', [
  body('tanggal').isDate().withMessage('Tanggal harus format YYYY-MM-DD'),
  body('nama').notEmpty().withMessage('Nama hari libur wajib diisi'),
], validate, holidayController.createHoliday);

router.put('/holidays/:id', [
  body('tanggal').isDate().withMessage('Tanggal harus format YYYY-MM-DD'),
  body('nama').notEmpty().withMessage('Nama hari libur wajib diisi'),
], validate, holidayController.updateHoliday);

router.delete('/holidays/:id', holidayController.deleteHoliday);

module.exports = router;
