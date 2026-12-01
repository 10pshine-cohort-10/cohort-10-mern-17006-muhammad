import { Router } from 'express';
import * as controller from '../controllers/noteController';
import auth from '../middleware/auth';
import heavyOperationLimit from '../middleware/heavyOperationLimit';
import { heavyNotesRateLimit, notesRateLimit } from '../middleware/noteRateLimit';
import validate from '../middleware/validate';
import { importSchema, noteSchema } from '../validators/noteValidators';

const router = Router();

router.use(auth, notesRateLimit);

router.get('/', controller.list);
router.get(
  '/export',
  heavyNotesRateLimit,
  heavyOperationLimit,
  controller.exportAll,
);
router.post(
  '/import',
  heavyNotesRateLimit,
  validate(importSchema),
  heavyOperationLimit,
  controller.importMany,
);
router.post('/', validate(noteSchema), controller.create);
router.get('/:id', controller.get);
router.put('/:id', validate(noteSchema), controller.update);
router.delete('/:id', controller.remove);

export default router;
