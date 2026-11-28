import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Navigation } from '../src/components/navigation'

afterEach(cleanup)

it('shows platform admin operations and the simulator when enabled', () => {
  render(<Navigation role="PLATFORM_ADMIN" mode="SIMULATOR" active="dashboard" />)
  expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('link', { name: 'Reconciliation' })).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Simulator console' })).toBeTruthy()
})

it('limits platform operators to staff read views', () => {
  render(<Navigation role="PLATFORM_OPERATOR" mode="SIMULATOR" active="dashboard" />)
  expect(screen.getByRole('link', { name: 'Settlements' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Audit log' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Reconciliation' })).toBeNull()
})

it.each(['MERCHANT_ADMIN', 'MERCHANT_OPERATOR'] as const)('shows only scoped views for %s', role => {
  render(<Navigation role={role} mode="SIMULATOR" active="orders" />)
  const labels = screen.getAllByRole('link').map(link => link.textContent)
  expect(labels).toEqual(['Dashboard', 'Orders', 'Payments', 'Refunds', 'Ledger'])
})
