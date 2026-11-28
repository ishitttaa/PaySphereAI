import { afterEach, describe, expect, it, vi } from 'vitest'
import { createStaffApi, publicApi } from '../src/api/client'

afterEach(() => vi.unstubAllGlobals())

describe('API errors', () => {
  it.each([
    [401, 'Authentication required', 'Authentication required'],
    [403, 'Access denied', 'Your role is not allowed to do this.'],
    [409, 'Refund exceeds the remaining balance', 'Refund exceeds the remaining balance'],
    [429, 'Request limit', 'Too many attempts, try again later.'],
  ])('handles HTTP %i and clears the session on an authenticated 401', async (status, detail, message) => {
    const fetchFixture = vi.fn(async (_url: string, _options?: RequestInit) =>
      new Response(JSON.stringify({ success: false, error: detail }),
        { status, headers: { 'X-Request-Id': 'example-request-id' } }))
    const expired = vi.fn()
    vi.stubGlobal('fetch', fetchFixture)

    await expect(createStaffApi('fixture-token', expired).dashboard())
      .rejects.toMatchObject({ status, message, requestId: 'example-request-id' })
    expect(new Headers(fetchFixture.mock.calls[0][1]?.headers).get('Authorization')).toBe('Bearer fixture-token')
    expect(expired).toHaveBeenCalledTimes(status === 401 ? 1 : 0)
  })

  it('reports an unreachable backend without returning fallback records', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('connection refused')))
    await expect(publicApi.products()).rejects.toMatchObject({ status: 0, message: 'Backend unreachable.' })
  })

  it.each(['[]', '{"success":true}'])('rejects an invalid success payload %s', async body => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body)))
    await expect(publicApi.products()).rejects.toMatchObject({ message: 'The backend returned an invalid response.' })
  })
})
