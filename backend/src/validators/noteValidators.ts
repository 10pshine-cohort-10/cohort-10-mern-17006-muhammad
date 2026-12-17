import Joi from 'joi';
import { MAX_IMPORT_BATCH_SIZE } from '../config/noteLimits';

export const noteSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required(),
  content: Joi.string().allow('').default(''),
}).required();

export const updateNoteSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required(),
  content: Joi.string().allow('').default(''),
  version: Joi.number().integer().min(0).required(),
}).required();

export const importSchema = Joi.object({
  notes: Joi.array()
    .items(noteSchema)
    .min(1)
    .max(MAX_IMPORT_BATCH_SIZE)
    .required(),
  batchId: Joi.string().trim().min(1).max(128).optional(),
}).required();
