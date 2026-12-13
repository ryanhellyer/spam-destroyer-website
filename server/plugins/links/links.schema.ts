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

export const updateSchema = Joi.object({
    from: Joi.string().trim().pattern(/^[a-zA-Z0-9_-]+$/).max(255).required()
        .messages({
            'string.empty': 'Please enter a link name.',
            'any.required': 'Please enter a link name.',
            'string.pattern.base': 'Use only letters, numbers, hyphens and underscores.',
            'string.max': 'Link name must be 255 characters or fewer.'
        }),
    to: Joi.string().trim().uri({ scheme: ['http', 'https'] }).max(2048).required()
        .messages({
            'string.uri': 'Please enter a valid link.',
            'string.uriCustomScheme': 'Please enter a valid link.',
            'string.empty': 'Please enter a link.',
            'any.required': 'Please enter a link.',
            'string.max': 'Link is too long.'
        }),
    email: Joi.string().trim().email().max(255).allow('', null).optional()
        .messages({
            'string.email': 'Please enter a valid email address.',
            'string.max': 'Email must be 255 characters or fewer.'
        })
}).options({ abortEarly: false });
