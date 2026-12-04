import { Router } from 'express';
import * as controller from '../controllers/noteController';
import auth from '../middleware/auth';
import validate from '../middleware/validate';
import { noteInputSchema, notesImportSchema } from '../validators/noteValidators';

const router = Router();

router.use(auth);
router.get('/', controller.list);
router.get('/export', controller.exportNotes);
router.post('/', validate(noteInputSchema), controller.create);
router.post('/import', validate(notesImportSchema), controller.importNotes);
router.get('/:id', controller.get);
router.put('/:id', validate(noteInputSchema), controller.update);
router.delete('/:id', controller.remove);

export default router;
