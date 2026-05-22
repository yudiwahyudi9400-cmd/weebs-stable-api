const router = require('express').Router();
const service = require('../services/komikcast');

router.get('/', async (req, res, next) => {
  try { res.json(await service.latest(req)); } catch (err) { next(err); }
});

router.get('/chapter/:param/:chapter', async (req, res, next) => {
  try { res.json(await service.chapter(req)); } catch (err) { next(err); }
});

router.get('/:param', async (req, res, next) => {
  try { res.json(await service.detail(req)); } catch (err) { next(err); }
});

module.exports = router;
