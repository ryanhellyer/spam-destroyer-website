import Joi from 'joi';

export const linkSchema = Joi.object({
    to: Joi.string().trim().uri({ scheme: ['http', 'https'] }).max(2048).required()
        .messages({
            'string.uri': 'Please enter a valid link.',
            'string.uriCustomScheme': 'Please enter a valid link.',
            'string.empty': 'Please enter a link.',
            'any.required': 'Please enter a link.',
            'string.max': 'Link is too long.'
        })
}).options({ abortEarly: false });
