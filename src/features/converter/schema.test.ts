import { describe, expect, it } from 'vitest'
import { converterSchema, parseAmount } from './schema'

const base = { amount: '100', from: 'EUR', to: 'USD' }

describe('converterSchema', () => {
  it('accepts a normal conversion', () => {
    expect(converterSchema.safeParse(base).success).toBe(true)
  })

  it('rejects an empty amount', () => {
    const result = converterSchema.safeParse({ ...base, amount: '  ' })
    expect(result.success).toBe(false)
  })

  it('rejects zero and negative amounts', () => {
    expect(converterSchema.safeParse({ ...base, amount: '0' }).success).toBe(false)
    expect(converterSchema.safeParse({ ...base, amount: '-5' }).success).toBe(false)
  })

  it('rejects text and amounts above the ceiling', () => {
    expect(converterSchema.safeParse({ ...base, amount: 'abc' }).success).toBe(false)
    expect(converterSchema.safeParse({ ...base, amount: '2000000000' }).success).toBe(false)
  })

  it('rejects the same currency twice', () => {
    const result = converterSchema.safeParse({ ...base, to: 'EUR' })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0].path).toEqual(['to'])
    }
  })

  it('accepts a comma decimal separator', () => {
    const result = converterSchema.safeParse({ ...base, amount: '12,5' })
    expect(result.success).toBe(true)
    expect(parseAmount('12,5')).toBe(12.5)
  })
})
