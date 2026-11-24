import { describe, expect, it } from 'vitest'
import {
  ADMIN_QUOTATION_TRANSITIONS,
  CONTRACTOR_BOOKING_TRANSITIONS,
  CUSTOMER_QUOTATION_TRANSITIONS,
  allowedFrom,
} from './status-transitions'

describe('status transitions', () => {
  it('nobody can set a quotation to accepted through these tables', () => {
    expect(allowedFrom(CUSTOMER_QUOTATION_TRANSITIONS, 'accepted')).toBeNull()
    expect(allowedFrom(ADMIN_QUOTATION_TRANSITIONS, 'accepted')).toBeNull()
  })

  it('customers can only respond to an open quotation', () => {
    expect(allowedFrom(CUSTOMER_QUOTATION_TRANSITIONS, 'rejected')).toEqual(['sent', 'viewed'])
    expect(allowedFrom(CUSTOMER_QUOTATION_TRANSITIONS, 'revision_requested')).toEqual(['sent', 'viewed'])
    expect(allowedFrom(CUSTOMER_QUOTATION_TRANSITIONS, 'sent')).toBeNull()
  })

  it('admins send drafts and revised quotations', () => {
    expect(allowedFrom(ADMIN_QUOTATION_TRANSITIONS, 'sent')).toEqual(['draft', 'revision_requested'])
  })

  it('contractors only move jobs forward', () => {
    expect(allowedFrom(CONTRACTOR_BOOKING_TRANSITIONS, 'in_progress')).toEqual(['assigned'])
    expect(allowedFrom(CONTRACTOR_BOOKING_TRANSITIONS, 'completed')).toEqual(['in_progress'])
    expect(allowedFrom(CONTRACTOR_BOOKING_TRANSITIONS, 'cancelled')).toBeNull()
  })
})
