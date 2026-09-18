const { z } = require('zod');
const taskParams = z.object({ boardId: z.coerce.number().int().positive(), id: z.coerce.number().int().positive() });
const sprintParams = z.object({ boardId: z.coerce.number().int().positive(), sprintId: z.coerce.number().int().positive() });
const money = z.number().finite().nonnegative().max(99999999999999.99);
const currency = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'La moneda debe usar tres letras');
const cardFinancial = z.object({
  currency,
  planned_cost: money.nullable(),
  actual_cost: money.nullable(),
  payment_status: z.enum(['not_applicable', 'not_recorded', 'pending', 'partial', 'paid'])
}).strict();
const sprintFinancial = z.object({
  currency,
  planned_cost: money,
  actual_cost: money,
  amount_paid: money,
  pending_payments: money,
  note: z.string().trim().max(5000).nullable()
}).strict();
module.exports = {
  getCardFinancialSchema: z.object({ params: taskParams }),
  updateCardFinancialSchema: z.object({ params: taskParams, body: cardFinancial }),
  getSprintFinancialSchema: z.object({ params: sprintParams }),
  updateSprintFinancialSchema: z.object({ params: sprintParams, body: sprintFinancial })
};
