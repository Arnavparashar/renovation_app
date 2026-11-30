import { describe, expect, it } from 'vitest'

import {
  agentApplicationDecisionSchema,
  canMoveCommission,
  commissionAmountWarning,
  createCommissionSchema,
  statusTimestamps,
  updateCommissionSchema,
} from './commission'

const LEAD = '10000000-0000-4000-8000-000000000011'

describe('commissionAmountWarning (guide ₹5,000–10,000, Q-M10)', () => {
  it.each([5000, 7500, 10000])('no warning for ₹%i', (a) => expect(commissionAmountWarning(a)).toBeNull())
  it.each([4999, 10001, 500, 50000])('warns for ₹%i', (a) => expect(commissionAmountWarning(a)).toMatch(/outside/))
})

describe('canMoveCommission', () => {
  it('allows the normal path and re-saving the same status', () => {
    expect(canMoveCommission('pending', 'approved')).toBe(true)
    expect(canMoveCommission('approved', 'paid')).toBe(true)
    expect(canMoveCommission('pending', 'pending')).toBe(true)
    expect(canMoveCommission('cancelled', 'pending')).toBe(true)
  })
  it('paid is final and pending cannot jump to paid', () => {
    expect(canMoveCommission('paid', 'pending')).toBe(false)
    expect(canMoveCommission('paid', 'cancelled')).toBe(false)
    expect(canMoveCommission('pending', 'paid')).toBe(false)
  })
})

describe('statusTimestamps', () => {
  const now = '2026-12-01T10:00:00.000Z'
  it('stamps the new state and clears stale ones', () => {
    expect(statusTimestamps('pending', 'approved', now)).toEqual({ approved_at: now, cancelled_at: null })
    expect(statusTimestamps('approved', 'paid', now)).toEqual({ paid_at: now })
    expect(statusTimestamps('approved', 'cancelled', now)).toEqual({ cancelled_at: now })
    expect(statusTimestamps('cancelled', 'pending', now)).toEqual({ approved_at: null, cancelled_at: null })
  })
  it('changes nothing when the status does not change', () => {
    expect(statusTimestamps('approved', 'approved', now)).toEqual({})
  })
})

describe('schemas', () => {
  it('create needs a lead and a whole positive amount; no agent id from the client', () => {
    expect(createCommissionSchema.safeParse({ renovation_request_id: LEAD, amount: 7500 }).success).toBe(true)
    expect(createCommissionSchema.safeParse({ renovation_request_id: LEAD, amount: 7500.5 }).success).toBe(false)
    expect(createCommissionSchema.safeParse({ renovation_request_id: LEAD, amount: 0 }).success).toBe(false)
    expect(
      createCommissionSchema.safeParse({ renovation_request_id: LEAD, amount: 7500, agent_id: LEAD }).success,
    ).toBe(false)
  })
  it('update needs at least one field and a known status', () => {
    expect(updateCommissionSchema.safeParse({}).success).toBe(false)
    expect(updateCommissionSchema.safeParse({ status: 'paid' }).success).toBe(true)
    expect(updateCommissionSchema.safeParse({ status: 'refunded' }).success).toBe(false)
  })
  it('an application decision is approve true/false with an optional reason', () => {
    expect(agentApplicationDecisionSchema.safeParse({ approve: false, reason: 'Incomplete' }).success).toBe(true)
    expect(agentApplicationDecisionSchema.safeParse({ approve: 'yes' }).success).toBe(false)
  })
})
