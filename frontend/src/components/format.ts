const rupees = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' })
const counts = new Intl.NumberFormat('en-IN')
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
const clock = new Intl.DateTimeFormat('en-IN', {
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function money(paise: number): string {
  if (!Number.isSafeInteger(paise)) return '—'
  const integer = BigInt(paise)
  const whole = integer / 100n
  const remainder = integer % 100n
  const fraction = (remainder < 0n ? -remainder : remainder).toString().padStart(2, '0')
  return rupees.formatToParts(whole === 0n && integer < 0n ? -0 : whole)
    .map(part => part.type === 'fraction' ? fraction : part.value).join('')
}

export const formatCount = (value: number) => counts.format(value)
export const formatDate = (value?: string) => value ? dateTime.format(new Date(value)) : '—'
export const formatClock = (value: Date) => clock.format(value)
export const statusName = (value: string) => value.toLowerCase().replaceAll('_', ' ')
