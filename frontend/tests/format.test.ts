import { describe, expect, it } from 'vitest'
import { money } from '../src/components/format'

describe('money display', () => {
  it('formats grouped Indian rupees and exact paise', () => {
    expect(money(12_345_678)).toBe('₹1,23,456.78')
    expect(money(1)).toBe('₹0.01')
    expect(money(-1)).toBe('-₹0.01')
    expect(money(100)).toBe('₹1.00')
    expect(money(1.5)).toBe('—')
  })
})
