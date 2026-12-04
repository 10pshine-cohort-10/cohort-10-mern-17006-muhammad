import Joi from 'joi';

const noteSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required(),
  content: Joi.string().allow('').required(),
}).required();

export const noteInputSchema = noteSchema;

export const notesImportSchema = Joi.object({
  notes: Joi.array().items(noteSchema.optional()).required(),
}).required();
