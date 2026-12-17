import { Router } from 'express';
import * as controller from '../controllers/noteController';
import auth from '../middleware/auth';
import validate from '../middleware/validate';
import { importSchema, noteSchema, updateNoteSchema } from '../validators/noteValidators';

const router = Router();

router.use(auth);

router.get('/', controller.list);
router.get('/export', controller.exportAll);
router.post('/import', validate(importSchema), controller.importMany);
router.post('/', validate(noteSchema), controller.create);
router.get('/:id', controller.get);
router.put('/:id', validate(updateNoteSchema), controller.update);
router.delete('/:id', controller.remove);

export default router;
