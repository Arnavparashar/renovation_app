import crypto from 'crypto'
import { afterEach, describe, expect, it } from 'vitest'
import { safeEqual } from './safe-compare'
import { verifyRazorpaySignature, verifyWebhookSignature } from './razorpay'

describe('safeEqual', () => {
  it('matches equal strings only', () => {
    expect(safeEqual('abc', 'abc')).toBe(true)
    expect(safeEqual('abc', 'abd')).toBe(false)
    expect(safeEqual('abc', 'abcd')).toBe(false) // different length: no throw
  })

  it('never matches missing or empty values', () => {
    expect(safeEqual(null, null)).toBe(false)
    expect(safeEqual(undefined, 'x')).toBe(false)
    expect(safeEqual('', '')).toBe(false)
  })
})

describe('Razorpay signature checks', () => {
  const env = { ...process.env }
  afterEach(() => {
    process.env = { ...env }
  })
  const hmac = (secret: string, data: string) => crypto.createHmac('sha256', secret).update(data).digest('hex')

  it('accepts a correct checkout signature and rejects a wrong one', () => {
    process.env.RAZORPAY_KEY_SECRET = 'key-secret'
    const sig = hmac('key-secret', 'order_1|pay_1')
    const ok = { razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: sig }
    expect(verifyRazorpaySignature(ok)).toBe(true)
    expect(verifyRazorpaySignature({ ...ok, razorpay_payment_id: 'pay_2' })).toBe(false)
    expect(verifyRazorpaySignature({ ...ok, razorpay_signature: sig.slice(0, -1) })).toBe(false)
  })

  it('accepts a correct webhook signature over the raw body and rejects tampering', () => {
    process.env.RAZORPAY_WEBHOOK_SECRET = 'hook-secret'
    const body = '{"event":"payment.captured"}'
    expect(verifyWebhookSignature(body, hmac('hook-secret', body))).toBe(true)
    expect(verifyWebhookSignature(body + ' ', hmac('hook-secret', body))).toBe(false)
    expect(verifyWebhookSignature(body, '')).toBe(false)
  })
})
