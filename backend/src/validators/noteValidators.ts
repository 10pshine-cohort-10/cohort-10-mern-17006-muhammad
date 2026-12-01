import Joi from 'joi';

export const noteSchema = Joi.object({
  title: Joi.string().trim().min(1).max(200).required(),
  content: Joi.string().allow('').default(''),
});

export const importSchema = Joi.object({
  notes: Joi.array().items(noteSchema).min(1).max(500).required(),
});
