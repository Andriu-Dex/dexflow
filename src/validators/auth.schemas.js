const { z } = require('zod');

const registerSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'El nombre debe tener al menos 2 caracteres').max(100),
    email: z.string().trim().email('Correo electrónico inválido').toLowerCase(),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres').max(100)
  })
});

const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Correo electrónico inválido').toLowerCase(),
    password: z.string().min(1, 'La contraseña es obligatoria')
  })
});

const googleLoginSchema = z.object({
  body: z.object({
    idToken: z.string().min(1, 'El Token de Google es obligatorio')
  })
});

const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email('Correo electrónico inválido').toLowerCase()
  })
});

const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().regex(/^[a-f0-9]{64}$/i, 'El enlace de recuperación no es válido'),
    newPassword: z.string().min(8, 'La nueva contraseña debe tener al menos 8 caracteres').max(100)
  })
});

module.exports = {
  registerSchema,
  loginSchema,
  googleLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema
};
