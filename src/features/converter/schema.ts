import { z } from 'zod'

const CODE = /^[A-Z]{3}$/
const MAX_AMOUNT = 1_000_000_000

const amount = z
  .string()
  .trim()
  .min(1, 'Enter an amount')
  .refine((value) => !Number.isNaN(Number(value.replace(',', '.'))), 'Amount must be a number')
  .refine((value) => Number(value.replace(',', '.')) > 0, 'Amount must be greater than zero')
  .refine(
    (value) => Number(value.replace(',', '.')) <= MAX_AMOUNT,
    'Amount is larger than this converter supports',
  )

export const converterSchema = z
  .object({
    amount,
    from: z.string().regex(CODE, 'Pick a currency'),
    to: z.string().regex(CODE, 'Pick a currency'),
  })
  .refine((values) => values.from !== values.to, {
    message: 'Pick two different currencies',
    path: ['to'],
  })

export type ConverterValues = z.infer<typeof converterSchema>

export function parseAmount(value: string): number {
  return Number(value.replace(',', '.'))
}
