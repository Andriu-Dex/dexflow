const { z } = require('zod');

const positiveId = z.coerce.number().int().positive('El ID debe ser un número positivo');
const taskParams = {
  boardId: positiveId,
  taskId: positiveId
};

const taskParamsSchema = z.object({ params: z.object(taskParams) });
const attachmentParamsSchema = z.object({
  params: z.object({ ...taskParams, attachmentId: positiveId })
});

const attachmentAccessSchema = z.object({
  params: z.object({ ...taskParams, attachmentId: positiveId }),
  query: z.object({ preview: z.enum(['true', 'false']).default('false') })
});

const createUploadSchema = z.object({
  params: z.object(taskParams),
  body: z.object({
    original_name: z.string().trim().min(1, 'El archivo necesita un nombre').max(255),
    mime_type: z.string().trim().min(1, 'El tipo del archivo es obligatorio').max(255),
    size_bytes: z.number().int().positive('El archivo está vacío')
  })
});

const confirmUploadSchema = z.object({
  params: z.object({ ...taskParams, attachmentId: positiveId }),
  body: z.object({
    upload_token: z.string().regex(/^[a-f0-9]{64}$/i, 'El token de carga no es válido'),
    asset_id: z.string().min(1).max(255),
    public_id: z.string().min(1).max(500),
    resource_type: z.enum(['image', 'raw']),
    format: z.string().trim().min(1).max(20),
    bytes: z.number().int().positive(),
    version: z.number().int().positive(),
    signature: z.string().min(1).max(255)
  })
});

const renameAttachmentSchema = z.object({
  params: z.object({ ...taskParams, attachmentId: positiveId }),
  body: z.object({
    display_name: z.string().trim().min(1, 'El nombre no puede estar vacío').max(255)
  })
});

const coverAttachmentSchema = z.object({
  params: z.object(taskParams),
  body: z.object({ attachment_id: z.number().int().positive().nullable() })
});

const externalLinkSchema = z.object({
  params: z.object(taskParams),
  body: z.object({
    display_name: z.string().trim().min(1, 'El enlace necesita un nombre').max(255),
    url: z.string().url('Ingresa una URL válida').max(2048).refine((value) => {
      try {
        const parsedUrl = new URL(value);
        return ['http:', 'https:'].includes(parsedUrl.protocol)
          && !parsedUrl.username
          && !parsedUrl.password;
      } catch {
        return false;
      }
    }, 'El enlace debe usar HTTP o HTTPS')
  })
});

module.exports = {
  taskParamsSchema,
  attachmentParamsSchema,
  attachmentAccessSchema,
  createUploadSchema,
  confirmUploadSchema,
  renameAttachmentSchema,
  coverAttachmentSchema,
  externalLinkSchema
};
