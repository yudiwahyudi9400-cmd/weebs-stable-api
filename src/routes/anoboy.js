const router = require('express').Router();
const service = require('../services/anoboy');

router.get('/', async (req, res, next) => {
  try { res.json(await service.latest(req)); } catch (err) { next(err); }
});

router.get('/:param', async (req, res, next) => {
  try { res.json(await service.detail(req)); } catch (err) { next(err); }
});

module.exports = router;
