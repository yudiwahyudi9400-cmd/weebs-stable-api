const router = require('express').Router();
const service = require('../services/komiku');

router.get('/', async (req, res, next) => {
  try { res.json(await service.latest(req)); } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try { res.json(await service.batchDetail(req)); } catch (err) { next(err); }
});

router.get('/chapter/:param', async (req, res, next) => {
  try { res.json(await service.chapter(req)); } catch (err) { next(err); }
});

router.get('/:param', async (req, res, next) => {
  try { res.json(await service.detail(req)); } catch (err) { next(err); }
});

module.exports = router;
