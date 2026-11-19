import Razorpay from 'razorpay'
import crypto from 'crypto'
import { safeEqual } from '@/lib/safe-compare'

// Lazy-initialized to avoid module-load crash when env vars are absent (e.g. build time)
function getRazorpayClient() {
  return new Razorpay({
    key_id: process.env.RAZORPAY_KEY_ID!,
    key_secret: process.env.RAZORPAY_KEY_SECRET!,
  })
}

export interface CreateOrderParams {
  amount: number // in INR (we convert to paise)
  currency?: string
  receipt: string // booking_id or "booking_id:milestone_number"
  notes?: Record<string, string>
}

export async function createRazorpayOrder(params: CreateOrderParams) {
  const order = await getRazorpayClient().orders.create({
    amount: Math.round(params.amount * 100), // convert to paise
    currency: params.currency ?? 'INR',
    receipt: params.receipt,
    notes: params.notes ?? {},
  })
  return order
}

/**
 * Verify Razorpay payment signature
 * Must be called on payment.success before marking payment as captured
 */
export function verifyRazorpaySignature(params: {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}): boolean {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = params

  const generatedSignature = crypto
    .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex')

  return safeEqual(generatedSignature, razorpay_signature)
}

/**
 * Verify Razorpay webhook signature
 */
export function verifyWebhookSignature(body: string, signature: string): boolean {
  const expectedSignature = crypto.createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET!).update(body).digest('hex')

  return safeEqual(expectedSignature, signature)
}

/**
 * Refund a captured payment (full by default). The refund.processed webhook and the
 * caller's own settlement RPC are both idempotent, so either may run first.
 */
export async function refundRazorpayPayment(paymentId: string, amountInr?: number) {
  const args: { amount?: number } = {}
  if (amountInr != null) args.amount = Math.round(amountInr * 100)
  return getRazorpayClient().payments.refund(paymentId, args)
}
