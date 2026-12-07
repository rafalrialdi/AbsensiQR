const router = require('express').Router();
const { body } = require('express-validator');
const validate = require('../../middleware/validate');
const holidayController = require('../../controller/admin/holidayController');

router.get('/holidays', holidayController.getHolidays);

router.get('/holidays/impact', holidayController.getHolidayImpact);

router.post('/holidays', [
  body('tanggal').isDate().withMessage('Tanggal harus format YYYY-MM-DD'),
  body('nama')
    .trim()
    .notEmpty()
    .withMessage('Nama hari libur wajib diisi')
    .isLength({ max: 120 })
    .withMessage('Nama hari libur maksimal 120 karakter'),
  body('catatan')
    .optional({ values: 'falsy' })
    .isLength({ max: 255 })
    .withMessage('Catatan maksimal 255 karakter'),
], validate, holidayController.createHoliday);

router.put('/holidays/:id', [
  body('tanggal').isDate().withMessage('Tanggal harus format YYYY-MM-DD'),
  body('nama')
    .trim()
    .notEmpty()
    .withMessage('Nama hari libur wajib diisi')
    .isLength({ max: 120 })
    .withMessage('Nama hari libur maksimal 120 karakter'),
  body('catatan')
    .optional({ values: 'falsy' })
    .isLength({ max: 255 })
    .withMessage('Catatan maksimal 255 karakter'),
], validate, holidayController.updateHoliday);

router.delete('/holidays/:id', holidayController.deleteHoliday);

module.exports = router;
