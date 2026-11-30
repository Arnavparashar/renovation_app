export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: { Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          entity_id: string | null
          entity_type: string
          id: string
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type: string
          id?: string
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          entity_id?: string | null
          entity_type?: string
          id?: string
          summary?: string
        }
        Relationships: []
      }
      agent_applications: {
        Row: {
          city: string | null
          created_at: string
          full_name: string
          id: string
          message: string | null
          occupation: string | null
          phone: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database['public']['Enums']['agent_application_status']
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          city?: string | null
          created_at?: string
          full_name: string
          id?: string
          message?: string | null
          occupation?: string | null
          phone: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database['public']['Enums']['agent_application_status']
          updated_at?: string
          user_id: string
        }
        Update: {
          city?: string | null
          created_at?: string
          full_name?: string
          id?: string
          message?: string | null
          occupation?: string | null
          phone?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database['public']['Enums']['agent_application_status']
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agent_commissions: {
        Row: {
          admin_notes: string | null
          agent_id: string | null
          amount: number
          approved_at: string | null
          cancelled_at: string | null
          commission_type: string
          created_at: string
          created_by: string | null
          id: string
          paid_at: string | null
          renovation_request_id: string
          status: Database['public']['Enums']['agent_commission_status']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          agent_id?: string | null
          amount: number
          approved_at?: string | null
          cancelled_at?: string | null
          commission_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          paid_at?: string | null
          renovation_request_id: string
          status?: Database['public']['Enums']['agent_commission_status']
          updated_at?: string
        }
        Update: {
          admin_notes?: string | null
          agent_id?: string | null
          amount?: number
          approved_at?: string | null
          cancelled_at?: string | null
          commission_type?: string
          created_at?: string
          created_by?: string | null
          id?: string
          paid_at?: string | null
          renovation_request_id?: string
          status?: Database['public']['Enums']['agent_commission_status']
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'agent_commissions_renovation_request_id_fkey'
            columns: ['renovation_request_id']
            isOneToOne: true
            referencedRelation: 'renovation_requests'
            referencedColumns: ['id']
          },
        ]
      }
      bookings: {
        Row: {
          address: string
          admin_notes: string | null
          area_sqft: number | null
          booking_number: string
          booking_type: Database['public']['Enums']['booking_type']
          cancellation_reason: string | null
          cancelled_at: string | null
          city: string
          completed_at: string | null
          contractor_id: string | null
          created_at: string
          description: string
          handover_date: string | null
          homeowner_id: string
          id: string
          paid_amount: number
          project_title: string | null
          quotation_id: string | null
          razorpay_order_id: string | null
          razorpay_payment_id: string | null
          request_id: string | null
          retain_until: string | null
          scheduled_date: string
          scheduled_time: string
          service_category: Database['public']['Enums']['service_category']
          service_id: string | null
          status: Database['public']['Enums']['booking_status']
          total_amount: number
          updated_at: string
          warranty_months: number | null
          warranty_terms: string | null
        }
        ComputedFields: never
        Insert: {
          address: string
          admin_notes?: string | null
          area_sqft?: number | null
          booking_number: string
          booking_type?: Database['public']['Enums']['booking_type']
          cancellation_reason?: string | null
          cancelled_at?: string | null
          city: string
          completed_at?: string | null
          contractor_id?: string | null
          created_at?: string
          description: string
          handover_date?: string | null
          homeowner_id: string
          id?: string
          paid_amount?: number
          project_title?: string | null
          quotation_id?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          request_id?: string | null
          retain_until?: string | null
          scheduled_date: string
          scheduled_time: string
          service_category: Database['public']['Enums']['service_category']
          service_id?: string | null
          status?: Database['public']['Enums']['booking_status']
          total_amount: number
          updated_at?: string
          warranty_months?: number | null
          warranty_terms?: string | null
        }
        Update: {
          address?: string
          admin_notes?: string | null
          area_sqft?: number | null
          booking_number?: string
          booking_type?: Database['public']['Enums']['booking_type']
          cancellation_reason?: string | null
          cancelled_at?: string | null
          city?: string
          completed_at?: string | null
          contractor_id?: string | null
          created_at?: string
          description?: string
          handover_date?: string | null
          homeowner_id?: string
          id?: string
          paid_amount?: number
          project_title?: string | null
          quotation_id?: string | null
          razorpay_order_id?: string | null
          razorpay_payment_id?: string | null
          request_id?: string | null
          retain_until?: string | null
          scheduled_date?: string
          scheduled_time?: string
          service_category?: Database['public']['Enums']['service_category']
          service_id?: string | null
          status?: Database['public']['Enums']['booking_status']
          total_amount?: number
          updated_at?: string
          warranty_months?: number | null
          warranty_terms?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'bookings_contractor_profile_fkey'
            columns: ['contractor_id']
            isOneToOne: false
            referencedRelation: 'user_profiles'
            referencedColumns: ['user_id']
          },
          {
            foreignKeyName: 'bookings_homeowner_profile_fkey'
            columns: ['homeowner_id']
            isOneToOne: false
            referencedRelation: 'user_profiles'
            referencedColumns: ['user_id']
          },
          {
            foreignKeyName: 'bookings_quotation_id_fkey'
            columns: ['quotation_id']
            isOneToOne: false
            referencedRelation: 'quotations'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'bookings_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'renovation_requests'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'bookings_service_id_fkey'
            columns: ['service_id']
            isOneToOne: false
            referencedRelation: 'services'
            referencedColumns: ['id']
          },
        ]
      }
      contractor_applications: {
        Row: {
          admin_notes: string | null
          approved_user_id: string | null
          city: string | null
          created_at: string
          email: string | null
          experience_years: number
          full_name: string
          id: string
          message: string | null
          phone: string
          rejection_reason: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          specializations: Database['public']['Enums']['service_category'][]
          status: Database['public']['Enums']['contractor_application_status']
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          approved_user_id?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          experience_years?: number
          full_name: string
          id?: string
          message?: string | null
          phone: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          specializations?: Database['public']['Enums']['service_category'][]
          status?: Database['public']['Enums']['contractor_application_status']
        }
        Update: {
          admin_notes?: string | null
          approved_user_id?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          experience_years?: number
          full_name?: string
          id?: string
          message?: string | null
          phone?: string
          rejection_reason?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          specializations?: Database['public']['Enums']['service_category'][]
          status?: Database['public']['Enums']['contractor_application_status']
        }
        Relationships: []
      }
      contractor_profiles: {
        Row: {
          bio: string | null
          city: string | null
          contractor_type: Database['public']['Enums']['contractor_type']
          created_at: string
          experience_years: number
          id: string
          is_available: boolean
          is_verified: boolean
          rating: number
          specializations: Database['public']['Enums']['service_category'][]
          total_jobs: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          city?: string | null
          contractor_type?: Database['public']['Enums']['contractor_type']
          created_at?: string
          experience_years?: number
          id?: string
          is_available?: boolean
          is_verified?: boolean
          rating?: number
          specializations?: Database['public']['Enums']['service_category'][]
          total_jobs?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          bio?: string | null
          city?: string | null
          contractor_type?: Database['public']['Enums']['contractor_type']
          created_at?: string
          experience_years?: number
          id?: string
          is_available?: boolean
          is_verified?: boolean
          rating?: number
          specializations?: Database['public']['Enums']['service_category'][]
          total_jobs?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'contractor_profiles_user_profile_fkey'
            columns: ['user_id']
            isOneToOne: true
            referencedRelation: 'user_profiles'
            referencedColumns: ['user_id']
          },
        ]
      }
      customer_properties: {
        Row: {
          address_line: string
          area_sqft: number | null
          booking_id: string | null
          city: string
          created_at: string
          id: string
          is_default: boolean
          label: string
          locality: string | null
          pincode: string | null
          property_type: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          address_line: string
          area_sqft?: number | null
          booking_id?: string | null
          city: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          locality?: string | null
          pincode?: string | null
          property_type?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          address_line?: string
          area_sqft?: number | null
          booking_id?: string | null
          city?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string
          locality?: string | null
          pincode?: string | null
          property_type?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'customer_properties_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
        ]
      }
      erasure_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
          request_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          request_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          request_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'erasure_audit_log_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'erasure_requests'
            referencedColumns: ['id']
          },
        ]
      }
      erasure_requests: {
        Row: {
          admin_notes: string | null
          approved_at: string | null
          approved_by: string | null
          completed_at: string | null
          created_at: string
          customer_notes: string | null
          deletion_summary: Json | null
          email_at_request: string
          executed_at: string | null
          executed_by: string | null
          id: string
          name_at_request: string
          rejection_reason: string | null
          request_number: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database['public']['Enums']['erasure_request_status']
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          approved_at?: string | null
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          customer_notes?: string | null
          deletion_summary?: Json | null
          email_at_request: string
          executed_at?: string | null
          executed_by?: string | null
          id?: string
          name_at_request: string
          rejection_reason?: string | null
          request_number: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database['public']['Enums']['erasure_request_status']
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          approved_at?: string | null
          approved_by?: string | null
          completed_at?: string | null
          created_at?: string
          customer_notes?: string | null
          deletion_summary?: Json | null
          email_at_request?: string
          executed_at?: string | null
          executed_by?: string | null
          id?: string
          name_at_request?: string
          rejection_reason?: string | null
          request_number?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database['public']['Enums']['erasure_request_status']
          user_id?: string
        }
        Relationships: []
      }
      maintenance_payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          description: string | null
          id: string
          kind: string
          method: string
          raw_webhook_payload: Json | null
          razorpay_order_id: string
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          recorded_by: string | null
          reference: string | null
          request_id: string | null
          status: Database['public']['Enums']['payment_status']
          subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          kind: string
          method?: string
          raw_webhook_payload?: Json | null
          razorpay_order_id: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          recorded_by?: string | null
          reference?: string | null
          request_id?: string | null
          status?: Database['public']['Enums']['payment_status']
          subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          description?: string | null
          id?: string
          kind?: string
          method?: string
          raw_webhook_payload?: Json | null
          razorpay_order_id?: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          recorded_by?: string | null
          reference?: string | null
          request_id?: string | null
          status?: Database['public']['Enums']['payment_status']
          subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_payments_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'maintenance_requests'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_payments_subscription_id_fkey'
            columns: ['subscription_id']
            isOneToOne: false
            referencedRelation: 'maintenance_subscriptions'
            referencedColumns: ['id']
          },
        ]
      }
      maintenance_plans: {
        Row: {
          annual_price: number | null
          benefits: string[]
          code: string
          created_at: string
          description: string
          discount_percent: number
          eligibility_notes: string | null
          eligible_categories: Database['public']['Enums']['maintenance_category'][]
          emergency_notes: string | null
          emergency_support: Database['public']['Enums']['maintenance_emergency_support']
          exclusions: string[]
          id: string
          included_visits: number
          inspection_frequency_per_year: number
          is_active: boolean
          labour_included: boolean
          max_annual_benefit: number | null
          max_benefit_per_service: number | null
          monthly_price: number | null
          name: string
          parts_included: boolean
          priority_booking: boolean
          priority_support: boolean
          requires_homeserve_project: boolean
          service_credit_amount: number
          sort_order: number
          tagline: string | null
          term_months: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          annual_price?: number | null
          benefits?: string[]
          code: string
          created_at?: string
          description?: string
          discount_percent?: number
          eligibility_notes?: string | null
          eligible_categories?: Database['public']['Enums']['maintenance_category'][]
          emergency_notes?: string | null
          emergency_support?: Database['public']['Enums']['maintenance_emergency_support']
          exclusions?: string[]
          id?: string
          included_visits?: number
          inspection_frequency_per_year?: number
          is_active?: boolean
          labour_included?: boolean
          max_annual_benefit?: number | null
          max_benefit_per_service?: number | null
          monthly_price?: number | null
          name: string
          parts_included?: boolean
          priority_booking?: boolean
          priority_support?: boolean
          requires_homeserve_project?: boolean
          service_credit_amount?: number
          sort_order?: number
          tagline?: string | null
          term_months?: number
          updated_at?: string
        }
        Update: {
          annual_price?: number | null
          benefits?: string[]
          code?: string
          created_at?: string
          description?: string
          discount_percent?: number
          eligibility_notes?: string | null
          eligible_categories?: Database['public']['Enums']['maintenance_category'][]
          emergency_notes?: string | null
          emergency_support?: Database['public']['Enums']['maintenance_emergency_support']
          exclusions?: string[]
          id?: string
          included_visits?: number
          inspection_frequency_per_year?: number
          is_active?: boolean
          labour_included?: boolean
          max_annual_benefit?: number | null
          max_benefit_per_service?: number | null
          monthly_price?: number | null
          name?: string
          parts_included?: boolean
          priority_booking?: boolean
          priority_support?: boolean
          requires_homeserve_project?: boolean
          service_credit_amount?: number
          sort_order?: number
          tagline?: string | null
          term_months?: number
          updated_at?: string
        }
        Relationships: []
      }
      maintenance_request_events: {
        Row: {
          actor_id: string | null
          actor_role: string
          body: string | null
          created_at: string
          event_type: string
          from_status: Database['public']['Enums']['maintenance_request_status'] | null
          id: string
          metadata: NonNullable<Json>
          request_id: string
          to_status: Database['public']['Enums']['maintenance_request_status'] | null
          visible_to_customer: boolean
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_role: string
          body?: string | null
          created_at?: string
          event_type: string
          from_status?: Database['public']['Enums']['maintenance_request_status'] | null
          id?: string
          metadata?: NonNullable<Json>
          request_id: string
          to_status?: Database['public']['Enums']['maintenance_request_status'] | null
          visible_to_customer?: boolean
        }
        Update: {
          actor_id?: string | null
          actor_role?: string
          body?: string | null
          created_at?: string
          event_type?: string
          from_status?: Database['public']['Enums']['maintenance_request_status'] | null
          id?: string
          metadata?: NonNullable<Json>
          request_id?: string
          to_status?: Database['public']['Enums']['maintenance_request_status'] | null
          visible_to_customer?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_request_events_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'maintenance_requests'
            referencedColumns: ['id']
          },
        ]
      }
      maintenance_request_media: {
        Row: {
          caption: string | null
          created_at: string
          id: string
          kind: string
          request_id: string
          storage_path: string
          uploaded_by: string | null
          visible_to_customer: boolean
        }
        ComputedFields: never
        Insert: {
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          request_id: string
          storage_path: string
          uploaded_by?: string | null
          visible_to_customer?: boolean
        }
        Update: {
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          request_id?: string
          storage_path?: string
          uploaded_by?: string | null
          visible_to_customer?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_request_media_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'maintenance_requests'
            referencedColumns: ['id']
          },
        ]
      }
      maintenance_requests: {
        Row: {
          address_snapshot: string
          amount_due: number
          assigned_to: string | null
          booking_id: string | null
          cancellation_reason: string | null
          cancelled_at: string | null
          category: Database['public']['Enums']['maintenance_category']
          city: string
          closed_at: string | null
          completed_at: string | null
          completion_summary: string | null
          confirmed_at: string | null
          created_at: string
          customer_confirmed_at: string | null
          description: string
          id: string
          labour_charge: number
          materials: NonNullable<Json>
          materials_cost: number
          membership_credit_used: number
          membership_discount: number
          paid_at: string | null
          payment_status: string
          preferred_date: string | null
          preferred_slot: string | null
          property_id: string
          request_number: string
          retain_until: string | null
          service_id: string
          status: Database['public']['Enums']['maintenance_request_status']
          subscription_id: string | null
          team_label: string | null
          updated_at: string
          urgency: string
          user_id: string
          visit_fee: number
        }
        ComputedFields: never
        Insert: {
          address_snapshot: string
          amount_due?: number
          assigned_to?: string | null
          booking_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          category: Database['public']['Enums']['maintenance_category']
          city: string
          closed_at?: string | null
          completed_at?: string | null
          completion_summary?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_confirmed_at?: string | null
          description: string
          id?: string
          labour_charge?: number
          materials?: NonNullable<Json>
          materials_cost?: number
          membership_credit_used?: number
          membership_discount?: number
          paid_at?: string | null
          payment_status?: string
          preferred_date?: string | null
          preferred_slot?: string | null
          property_id: string
          request_number: string
          retain_until?: string | null
          service_id: string
          status?: Database['public']['Enums']['maintenance_request_status']
          subscription_id?: string | null
          team_label?: string | null
          updated_at?: string
          urgency?: string
          user_id: string
          visit_fee?: number
        }
        Update: {
          address_snapshot?: string
          amount_due?: number
          assigned_to?: string | null
          booking_id?: string | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          category?: Database['public']['Enums']['maintenance_category']
          city?: string
          closed_at?: string | null
          completed_at?: string | null
          completion_summary?: string | null
          confirmed_at?: string | null
          created_at?: string
          customer_confirmed_at?: string | null
          description?: string
          id?: string
          labour_charge?: number
          materials?: NonNullable<Json>
          materials_cost?: number
          membership_credit_used?: number
          membership_discount?: number
          paid_at?: string | null
          payment_status?: string
          preferred_date?: string | null
          preferred_slot?: string | null
          property_id?: string
          request_number?: string
          retain_until?: string | null
          service_id?: string
          status?: Database['public']['Enums']['maintenance_request_status']
          subscription_id?: string | null
          team_label?: string | null
          updated_at?: string
          urgency?: string
          user_id?: string
          visit_fee?: number
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_requests_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_requests_property_id_fkey'
            columns: ['property_id']
            isOneToOne: false
            referencedRelation: 'customer_properties'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_requests_service_id_fkey'
            columns: ['service_id']
            isOneToOne: false
            referencedRelation: 'maintenance_services'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_requests_subscription_id_fkey'
            columns: ['subscription_id']
            isOneToOne: false
            referencedRelation: 'maintenance_subscriptions'
            referencedColumns: ['id']
          },
        ]
      }
      maintenance_services: {
        Row: {
          category: Database['public']['Enums']['maintenance_category']
          created_at: string
          description: string
          exclusions: string[]
          id: string
          inclusions: string[]
          indicative_price_from: number | null
          indicative_price_to: number | null
          is_active: boolean
          membership_eligible: boolean
          name: string
          photos_helpful: boolean
          price_note: string | null
          price_unit: string
          slug: string
          sort_order: number
          summary: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: Database['public']['Enums']['maintenance_category']
          created_at?: string
          description: string
          exclusions?: string[]
          id?: string
          inclusions?: string[]
          indicative_price_from?: number | null
          indicative_price_to?: number | null
          is_active?: boolean
          membership_eligible?: boolean
          name: string
          photos_helpful?: boolean
          price_note?: string | null
          price_unit?: string
          slug: string
          sort_order?: number
          summary: string
          updated_at?: string
        }
        Update: {
          category?: Database['public']['Enums']['maintenance_category']
          created_at?: string
          description?: string
          exclusions?: string[]
          id?: string
          inclusions?: string[]
          indicative_price_from?: number | null
          indicative_price_to?: number | null
          is_active?: boolean
          membership_eligible?: boolean
          name?: string
          photos_helpful?: boolean
          price_note?: string | null
          price_unit?: string
          slug?: string
          sort_order?: number
          summary?: string
          updated_at?: string
        }
        Relationships: []
      }
      maintenance_subscriptions: {
        Row: {
          cancel_at_period_end: boolean
          cancellation_reason: string | null
          cancelled_at: string | null
          created_at: string
          created_by: string | null
          end_date: string | null
          expiry_notice_sent_at: string | null
          id: string
          plan_id: string
          plan_snapshot: NonNullable<Json>
          price_paid: number
          property_id: string
          razorpay_subscription_id: string | null
          renewal_reminder_sent_at: string | null
          renewed_from_id: string | null
          start_date: string | null
          status: Database['public']['Enums']['membership_status']
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          expiry_notice_sent_at?: string | null
          id?: string
          plan_id: string
          plan_snapshot: NonNullable<Json>
          price_paid: number
          property_id: string
          razorpay_subscription_id?: string | null
          renewal_reminder_sent_at?: string | null
          renewed_from_id?: string | null
          start_date?: string | null
          status?: Database['public']['Enums']['membership_status']
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          cancellation_reason?: string | null
          cancelled_at?: string | null
          created_at?: string
          created_by?: string | null
          end_date?: string | null
          expiry_notice_sent_at?: string | null
          id?: string
          plan_id?: string
          plan_snapshot?: NonNullable<Json>
          price_paid?: number
          property_id?: string
          razorpay_subscription_id?: string | null
          renewal_reminder_sent_at?: string | null
          renewed_from_id?: string | null
          start_date?: string | null
          status?: Database['public']['Enums']['membership_status']
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_subscriptions_plan_id_fkey'
            columns: ['plan_id']
            isOneToOne: false
            referencedRelation: 'maintenance_plans'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_subscriptions_property_id_fkey'
            columns: ['property_id']
            isOneToOne: false
            referencedRelation: 'customer_properties'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'maintenance_subscriptions_renewed_from_id_fkey'
            columns: ['renewed_from_id']
            isOneToOne: false
            referencedRelation: 'maintenance_subscriptions'
            referencedColumns: ['id']
          },
        ]
      }
      maintenance_visits: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          request_id: string
          scheduled_date: string
          status: Database['public']['Enums']['maintenance_visit_status']
          technician_id: string | null
          time_window: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          request_id: string
          scheduled_date: string
          status?: Database['public']['Enums']['maintenance_visit_status']
          technician_id?: string | null
          time_window?: string
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          request_id?: string
          scheduled_date?: string
          status?: Database['public']['Enums']['maintenance_visit_status']
          technician_id?: string | null
          time_window?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'maintenance_visits_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'maintenance_requests'
            referencedColumns: ['id']
          },
        ]
      }
      milestones: {
        Row: {
          amount: number
          approved_at: string | null
          booking_id: string
          completed_at: string | null
          description: string | null
          id: string
          milestone_number: number
          notes: string | null
          percentage: number
          status: Database['public']['Enums']['milestone_status']
          title: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          approved_at?: string | null
          booking_id: string
          completed_at?: string | null
          description?: string | null
          id?: string
          milestone_number: number
          notes?: string | null
          percentage: number
          status?: Database['public']['Enums']['milestone_status']
          title: string
        }
        Update: {
          amount?: number
          approved_at?: string | null
          booking_id?: string
          completed_at?: string | null
          description?: string | null
          id?: string
          milestone_number?: number
          notes?: string | null
          percentage?: number
          status?: Database['public']['Enums']['milestone_status']
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: 'milestones_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
        ]
      }
      notification_logs: {
        Row: {
          booking_id: string | null
          channel: Database['public']['Enums']['notification_channel']
          created_at: string
          error: string | null
          event: Database['public']['Enums']['notification_event']
          id: string
          provider_id: string | null
          read_at: string | null
          recipient: string
          reference_id: string | null
          reference_type: string | null
          sent_at: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          channel: Database['public']['Enums']['notification_channel']
          created_at?: string
          error?: string | null
          event: Database['public']['Enums']['notification_event']
          id?: string
          provider_id?: string | null
          read_at?: string | null
          recipient: string
          reference_id?: string | null
          reference_type?: string | null
          sent_at?: string | null
          status?: string
          user_id: string
        }
        Update: {
          booking_id?: string | null
          channel?: Database['public']['Enums']['notification_channel']
          created_at?: string
          error?: string | null
          event?: Database['public']['Enums']['notification_event']
          id?: string
          provider_id?: string | null
          read_at?: string | null
          recipient?: string
          reference_id?: string | null
          reference_type?: string | null
          sent_at?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'notification_logs_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
        ]
      }
      payments: {
        Row: {
          amount: number
          booking_id: string
          created_at: string
          currency: string
          id: string
          milestone_id: string | null
          payment_type: Database['public']['Enums']['payment_type']
          raw_webhook_payload: Json | null
          razorpay_order_id: string
          razorpay_payment_id: string | null
          razorpay_signature: string | null
          status: Database['public']['Enums']['payment_status']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          booking_id: string
          created_at?: string
          currency?: string
          id?: string
          milestone_id?: string | null
          payment_type: Database['public']['Enums']['payment_type']
          raw_webhook_payload?: Json | null
          razorpay_order_id: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: Database['public']['Enums']['payment_status']
          updated_at?: string
        }
        Update: {
          amount?: number
          booking_id?: string
          created_at?: string
          currency?: string
          id?: string
          milestone_id?: string | null
          payment_type?: Database['public']['Enums']['payment_type']
          raw_webhook_payload?: Json | null
          razorpay_order_id?: string
          razorpay_payment_id?: string | null
          razorpay_signature?: string | null
          status?: Database['public']['Enums']['payment_status']
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'payments_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'payments_milestone_id_fkey'
            columns: ['milestone_id']
            isOneToOne: false
            referencedRelation: 'milestones'
            referencedColumns: ['id']
          },
        ]
      }
      project_messages: {
        Row: {
          attachment_urls: string[]
          body: string | null
          booking_id: string
          created_at: string
          id: string
          is_read: boolean
          sender: Database['public']['Enums']['message_sender']
          sender_id: string
        }
        ComputedFields: never
        Insert: {
          attachment_urls?: string[]
          body?: string | null
          booking_id: string
          created_at?: string
          id?: string
          is_read?: boolean
          sender: Database['public']['Enums']['message_sender']
          sender_id: string
        }
        Update: {
          attachment_urls?: string[]
          body?: string | null
          booking_id?: string
          created_at?: string
          id?: string
          is_read?: boolean
          sender?: Database['public']['Enums']['message_sender']
          sender_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'project_messages_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
        ]
      }
      project_photos: {
        Row: {
          booking_id: string
          caption: string | null
          created_at: string
          id: string
          kind: string
          storage_path: string
          update_id: string | null
          uploaded_by: string | null
          visible_to_customer: boolean
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          storage_path: string
          update_id?: string | null
          uploaded_by?: string | null
          visible_to_customer?: boolean
        }
        Update: {
          booking_id?: string
          caption?: string | null
          created_at?: string
          id?: string
          kind?: string
          storage_path?: string
          update_id?: string | null
          uploaded_by?: string | null
          visible_to_customer?: boolean
        }
        Relationships: [
          {
            foreignKeyName: 'project_photos_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'project_photos_update_id_fkey'
            columns: ['update_id']
            isOneToOne: false
            referencedRelation: 'project_updates'
            referencedColumns: ['id']
          },
        ]
      }
      project_updates: {
        Row: {
          booking_id: string
          category: Database['public']['Enums']['update_category']
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          is_public: boolean
          photo_urls: string[]
          title: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booking_id: string
          category?: Database['public']['Enums']['update_category']
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_public?: boolean
          photo_urls?: string[]
          title?: string | null
          updated_at?: string
        }
        Update: {
          booking_id?: string
          category?: Database['public']['Enums']['update_category']
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          is_public?: boolean
          photo_urls?: string[]
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'project_updates_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
        ]
      }
      quotations: {
        Row: {
          accepted_at: string | null
          created_at: string
          created_by: string | null
          customer_email: string | null
          customer_mobile: string
          customer_name: string
          discount_amount: number
          gst_amount: number
          gst_rate: number
          id: string
          line_items: NonNullable<Json>
          notes: string | null
          payment_schedule: NonNullable<Json>
          project_address: string
          project_area_sqft: number | null
          project_scope: string | null
          project_title: string
          quotation_number: string
          rejected_at: string | null
          rejection_reason: string | null
          request_id: string
          sent_at: string | null
          site_visit_id: string | null
          status: Database['public']['Enums']['quotation_status']
          subtotal: number
          terms_and_conditions: string | null
          total_amount: number
          updated_at: string
          validity_days: number
          viewed_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_email?: string | null
          customer_mobile: string
          customer_name: string
          discount_amount?: number
          gst_amount?: number
          gst_rate?: number
          id?: string
          line_items?: NonNullable<Json>
          notes?: string | null
          payment_schedule?: NonNullable<Json>
          project_address: string
          project_area_sqft?: number | null
          project_scope?: string | null
          project_title: string
          quotation_number: string
          rejected_at?: string | null
          rejection_reason?: string | null
          request_id: string
          sent_at?: string | null
          site_visit_id?: string | null
          status?: Database['public']['Enums']['quotation_status']
          subtotal?: number
          terms_and_conditions?: string | null
          total_amount?: number
          updated_at?: string
          validity_days?: number
          viewed_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_email?: string | null
          customer_mobile?: string
          customer_name?: string
          discount_amount?: number
          gst_amount?: number
          gst_rate?: number
          id?: string
          line_items?: NonNullable<Json>
          notes?: string | null
          payment_schedule?: NonNullable<Json>
          project_address?: string
          project_area_sqft?: number | null
          project_scope?: string | null
          project_title?: string
          quotation_number?: string
          rejected_at?: string | null
          rejection_reason?: string | null
          request_id?: string
          sent_at?: string | null
          site_visit_id?: string | null
          status?: Database['public']['Enums']['quotation_status']
          subtotal?: number
          terms_and_conditions?: string | null
          total_amount?: number
          updated_at?: string
          validity_days?: number
          viewed_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'quotations_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'renovation_requests'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'quotations_site_visit_id_fkey'
            columns: ['site_visit_id']
            isOneToOne: false
            referencedRelation: 'site_visits'
            referencedColumns: ['id']
          },
        ]
      }
      renovation_requests: {
        Row: {
          admin_notes: string | null
          approximate_area: string | null
          assigned_to: string | null
          attachment_urls: string[]
          bhk: string | null
          budget_range: Database['public']['Enums']['budget_range'] | null
          carpet_area_sqft: number | null
          city: Database['public']['Enums']['ncr_city']
          client_contact_consent: boolean
          client_contact_consent_at: string | null
          contacted_at: string | null
          created_at: string
          email: string | null
          estimate_high: number | null
          estimate_low: number | null
          estimate_quality: string | null
          full_name: string
          id: string
          inspiration_theme: string | null
          is_new_property: boolean
          locality: string
          lost_at: string | null
          lost_reason: string | null
          mobile: string
          notes: string | null
          preferred_contact_time: string | null
          property_type: Database['public']['Enums']['property_type']
          referred_by_agent_id: string | null
          request_number: string
          retain_until: string | null
          rooms_detail: NonNullable<Json>
          scope: Database['public']['Enums']['renovation_scope'][]
          scope_other: string | null
          size_input_mode: string | null
          status: Database['public']['Enums']['lead_status']
          timeline_preference: Database['public']['Enums']['timeline_preference'] | null
          updated_at: string
          user_id: string | null
          won_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          approximate_area?: string | null
          assigned_to?: string | null
          attachment_urls?: string[]
          bhk?: string | null
          budget_range?: Database['public']['Enums']['budget_range'] | null
          carpet_area_sqft?: number | null
          city: Database['public']['Enums']['ncr_city']
          client_contact_consent?: boolean
          client_contact_consent_at?: string | null
          contacted_at?: string | null
          created_at?: string
          email?: string | null
          estimate_high?: number | null
          estimate_low?: number | null
          estimate_quality?: string | null
          full_name: string
          id?: string
          inspiration_theme?: string | null
          is_new_property?: boolean
          locality: string
          lost_at?: string | null
          lost_reason?: string | null
          mobile: string
          notes?: string | null
          preferred_contact_time?: string | null
          property_type: Database['public']['Enums']['property_type']
          referred_by_agent_id?: string | null
          request_number: string
          retain_until?: string | null
          rooms_detail?: NonNullable<Json>
          scope?: Database['public']['Enums']['renovation_scope'][]
          scope_other?: string | null
          size_input_mode?: string | null
          status?: Database['public']['Enums']['lead_status']
          timeline_preference?: Database['public']['Enums']['timeline_preference'] | null
          updated_at?: string
          user_id?: string | null
          won_at?: string | null
        }
        Update: {
          admin_notes?: string | null
          approximate_area?: string | null
          assigned_to?: string | null
          attachment_urls?: string[]
          bhk?: string | null
          budget_range?: Database['public']['Enums']['budget_range'] | null
          carpet_area_sqft?: number | null
          city?: Database['public']['Enums']['ncr_city']
          client_contact_consent?: boolean
          client_contact_consent_at?: string | null
          contacted_at?: string | null
          created_at?: string
          email?: string | null
          estimate_high?: number | null
          estimate_low?: number | null
          estimate_quality?: string | null
          full_name?: string
          id?: string
          inspiration_theme?: string | null
          is_new_property?: boolean
          locality?: string
          lost_at?: string | null
          lost_reason?: string | null
          mobile?: string
          notes?: string | null
          preferred_contact_time?: string | null
          property_type?: Database['public']['Enums']['property_type']
          referred_by_agent_id?: string | null
          request_number?: string
          retain_until?: string | null
          rooms_detail?: NonNullable<Json>
          scope?: Database['public']['Enums']['renovation_scope'][]
          scope_other?: string | null
          size_input_mode?: string | null
          status?: Database['public']['Enums']['lead_status']
          timeline_preference?: Database['public']['Enums']['timeline_preference'] | null
          updated_at?: string
          user_id?: string | null
          won_at?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          booking_id: string | null
          comment: string | null
          contractor_id: string | null
          created_at: string
          homeowner_id: string
          id: string
          maintenance_request_id: string | null
          published: boolean
          rating: number
          subject_type: string
        }
        ComputedFields: never
        Insert: {
          booking_id?: string | null
          comment?: string | null
          contractor_id?: string | null
          created_at?: string
          homeowner_id: string
          id?: string
          maintenance_request_id?: string | null
          published?: boolean
          rating: number
          subject_type?: string
        }
        Update: {
          booking_id?: string | null
          comment?: string | null
          contractor_id?: string | null
          created_at?: string
          homeowner_id?: string
          id?: string
          maintenance_request_id?: string | null
          published?: boolean
          rating?: number
          subject_type?: string
        }
        Relationships: [
          {
            foreignKeyName: 'reviews_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'reviews_maintenance_request_id_fkey'
            columns: ['maintenance_request_id']
            isOneToOne: false
            referencedRelation: 'maintenance_requests'
            referencedColumns: ['id']
          },
        ]
      }
      services: {
        Row: {
          base_price: number
          category: Database['public']['Enums']['service_category']
          created_at: string
          description: string
          id: string
          image_url: string | null
          is_active: boolean
          max_duration_hours: number
          min_duration_hours: number
          name: string
          price_unit: Database['public']['Enums']['price_unit']
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          base_price?: number
          category: Database['public']['Enums']['service_category']
          created_at?: string
          description: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_duration_hours?: number
          min_duration_hours?: number
          name: string
          price_unit?: Database['public']['Enums']['price_unit']
          sort_order?: number
        }
        Update: {
          base_price?: number
          category?: Database['public']['Enums']['service_category']
          created_at?: string
          description?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_duration_hours?: number
          min_duration_hours?: number
          name?: string
          price_unit?: Database['public']['Enums']['price_unit']
          sort_order?: number
        }
        Relationships: []
      }
      site_visits: {
        Row: {
          address: string | null
          assigned_to: string | null
          cancellation_reason: string | null
          completed_at: string | null
          created_at: string
          estimated_duration: string | null
          id: string
          measured_area_sqft: number | null
          measured_rooms: NonNullable<Json>
          measurements: Json | null
          photo_urls: string[]
          request_id: string
          rescheduled_reason: string | null
          scheduled_date: string | null
          scheduled_time: string | null
          scope_confirmed: string | null
          site_notes: string | null
          status: Database['public']['Enums']['site_visit_status']
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          assigned_to?: string | null
          cancellation_reason?: string | null
          completed_at?: string | null
          created_at?: string
          estimated_duration?: string | null
          id?: string
          measured_area_sqft?: number | null
          measured_rooms?: NonNullable<Json>
          measurements?: Json | null
          photo_urls?: string[]
          request_id: string
          rescheduled_reason?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          scope_confirmed?: string | null
          site_notes?: string | null
          status?: Database['public']['Enums']['site_visit_status']
          updated_at?: string
        }
        Update: {
          address?: string | null
          assigned_to?: string | null
          cancellation_reason?: string | null
          completed_at?: string | null
          created_at?: string
          estimated_duration?: string | null
          id?: string
          measured_area_sqft?: number | null
          measured_rooms?: NonNullable<Json>
          measurements?: Json | null
          photo_urls?: string[]
          request_id?: string
          rescheduled_reason?: string | null
          scheduled_date?: string | null
          scheduled_time?: string | null
          scope_confirmed?: string | null
          site_notes?: string | null
          status?: Database['public']['Enums']['site_visit_status']
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: 'site_visits_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'renovation_requests'
            referencedColumns: ['id']
          },
        ]
      }
      subscription_usage: {
        Row: {
          amount: number
          category: Database['public']['Enums']['maintenance_category'] | null
          created_at: string
          created_by: string | null
          id: string
          note: string | null
          quantity: number
          request_id: string | null
          subscription_id: string
          usage_type: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          category?: Database['public']['Enums']['maintenance_category'] | null
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          quantity?: number
          request_id?: string | null
          subscription_id: string
          usage_type: string
        }
        Update: {
          amount?: number
          category?: Database['public']['Enums']['maintenance_category'] | null
          created_at?: string
          created_by?: string | null
          id?: string
          note?: string | null
          quantity?: number
          request_id?: string | null
          subscription_id?: string
          usage_type?: string
        }
        Relationships: [
          {
            foreignKeyName: 'subscription_usage_request_id_fkey'
            columns: ['request_id']
            isOneToOne: false
            referencedRelation: 'maintenance_requests'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'subscription_usage_subscription_id_fkey'
            columns: ['subscription_id']
            isOneToOne: false
            referencedRelation: 'maintenance_subscriptions'
            referencedColumns: ['id']
          },
        ]
      }
      support_ticket_messages: {
        Row: {
          body: string
          created_at: string
          id: string
          sender_role: string
          ticket_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          sender_role: string
          ticket_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          sender_role?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'support_ticket_messages_ticket_id_fkey'
            columns: ['ticket_id']
            isOneToOne: false
            referencedRelation: 'support_tickets'
            referencedColumns: ['id']
          },
        ]
      }
      support_tickets: {
        Row: {
          category: Database['public']['Enums']['support_ticket_category']
          created_at: string
          email: string
          id: string
          name: string
          phone: string | null
          resolved_at: string | null
          retain_until: string | null
          source: string
          status: Database['public']['Enums']['support_ticket_status']
          subject: string
          ticket_number: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: Database['public']['Enums']['support_ticket_category']
          created_at?: string
          email: string
          id?: string
          name: string
          phone?: string | null
          resolved_at?: string | null
          retain_until?: string | null
          source?: string
          status?: Database['public']['Enums']['support_ticket_status']
          subject: string
          ticket_number: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          category?: Database['public']['Enums']['support_ticket_category']
          created_at?: string
          email?: string
          id?: string
          name?: string
          phone?: string | null
          resolved_at?: string | null
          retain_until?: string | null
          source?: string
          status?: Database['public']['Enums']['support_ticket_status']
          subject?: string
          ticket_number?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      theme_saves: {
        Row: {
          created_at: string
          device_id: string
          id: string
          theme_slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          device_id: string
          id?: string
          theme_slug: string
        }
        Update: {
          created_at?: string
          device_id?: string
          id?: string
          theme_slug?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          avatar_url: string | null
          city: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          phone: string | null
          retain_until: string | null
          role: Database['public']['Enums']['user_role']
          state: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          phone?: string | null
          retain_until?: string | null
          role?: Database['public']['Enums']['user_role']
          state?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          city?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          phone?: string | null
          retain_until?: string | null
          role?: Database['public']['Enums']['user_role']
          state?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      warranty_requests: {
        Row: {
          admin_notes: string | null
          booking_id: string | null
          created_at: string
          description: string
          id: string
          issue_category: string
          photo_urls: string[]
          preferred_visit_time: string | null
          quotation_id: string | null
          resolution_notes: string | null
          resolved_at: string | null
          status: Database['public']['Enums']['warranty_request_status']
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          booking_id?: string | null
          created_at?: string
          description: string
          id?: string
          issue_category: string
          photo_urls?: string[]
          preferred_visit_time?: string | null
          quotation_id?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          status?: Database['public']['Enums']['warranty_request_status']
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          booking_id?: string | null
          created_at?: string
          description?: string
          id?: string
          issue_category?: string
          photo_urls?: string[]
          preferred_visit_time?: string | null
          quotation_id?: string | null
          resolution_notes?: string | null
          resolved_at?: string | null
          status?: Database['public']['Enums']['warranty_request_status']
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'warranty_requests_booking_id_fkey'
            columns: ['booking_id']
            isOneToOne: false
            referencedRelation: 'bookings'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'warranty_requests_quotation_id_fkey'
            columns: ['quotation_id']
            isOneToOne: false
            referencedRelation: 'quotations'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      accept_quotation: {
        Args: {
          p_booking_number: string
          p_city: string
          p_homeowner_id: string
          p_milestones: Json
          p_quotation_id: string
        }
        Returns: string
      }
      enforce_retention_schedule: {
        Args: Record<PropertyKey, never>
        Returns: {
          rows_processed: number
          table_name: string
        }[]
      }
      execute_erasure: { Args: { p_actor: string; p_request_id: string }; Returns: Json }
      fail_maintenance_payment: { Args: { p_order_id: string; p_payload?: Json }; Returns: Json }
      fail_payment: { Args: { p_order_id: string; p_payload?: Json }; Returns: Json }
      get_agent_referrals: {
        Args: Record<PropertyKey, never>
        Returns: {
          city: Database['public']['Enums']['ncr_city']
          client_name: string
          commission_amount: number
          commission_status: Database['public']['Enums']['agent_commission_status']
          id: string
          lead_status: Database['public']['Enums']['lead_status']
          locality: string
          property_type: Database['public']['Enums']['property_type']
          request_number: string
          submitted_at: string
        }[]
      }
      recalculate_request_charges: { Args: { p_actor?: string; p_request_id: string }; Returns: Json }
      refund_maintenance_payment: { Args: { p_payload?: Json; p_payment_id: string }; Returns: Json }
      refund_maintenance_payment_by_order: { Args: { p_order_id: string; p_payload?: Json }; Returns: Json }
      refund_payment: { Args: { p_payload?: Json; p_payment_id: string }; Returns: Json }
      review_agent_application: {
        Args: { p_application_id: string; p_approve: boolean; p_rejection_reason?: string }
        Returns: Database['public']['Enums']['agent_application_status']
      }
      roll_memberships: { Args: Record<PropertyKey, never>; Returns: Json }
      settle_maintenance_payment: {
        Args: { p_order_id: string; p_payload?: Json; p_payment_id: string; p_signature?: string }
        Returns: Json
      }
      settle_payment: {
        Args: { p_order_id: string; p_payload?: Json; p_payment_id: string; p_signature?: string }
        Returns: Json
      }
      submit_agent_referral: {
        Args: {
          p_city: Database['public']['Enums']['ncr_city']
          p_client_consent: boolean
          p_full_name: string
          p_locality: string
          p_mobile: string
          p_notes: string
          p_property_type: Database['public']['Enums']['property_type']
          p_scope: Database['public']['Enums']['renovation_scope'][]
        }
        Returns: {
          id: string
          request_number: string
        }[]
      }
      theme_save_count: { Args: { p_slug: string }; Returns: number }
      theme_save_counts: {
        Args: Record<PropertyKey, never>
        Returns: {
          saves: number
          theme_slug: string
        }[]
      }
    }
    Enums: {
      agent_application_status: 'pending' | 'approved' | 'rejected'
      agent_commission_status: 'pending' | 'approved' | 'paid' | 'cancelled'
      booking_status:
        | 'pending'
        | 'payment_pending'
        | 'confirmed'
        | 'assigned'
        | 'in_progress'
        | 'milestone_1_done'
        | 'milestone_2_done'
        | 'completed'
        | 'cancelled'
        | 'refunded'
      booking_type: 'instant' | 'project'
      budget_range: 'under_5L' | '5_10L' | '10_20L' | '20_30L' | '30L_plus' | 'not_sure'
      contractor_application_status: 'pending' | 'approved' | 'rejected'
      contractor_type: 'employed' | 'marketplace'
      erasure_request_status:
        'pending' | 'in_review' | 'approved' | 'executing' | 'completed' | 'rejected' | 'cancelled'
      lead_status:
        | 'new'
        | 'contacted'
        | 'qualified'
        | 'site_visit_scheduled'
        | 'site_visit_completed'
        | 'quote_preparation'
        | 'quote_sent'
        | 'negotiation'
        | 'won'
        | 'lost'
      maintenance_category:
        | 'plumbing'
        | 'electrical'
        | 'carpentry'
        | 'ac_servicing'
        | 'appliance_servicing'
        | 'pest_control'
        | 'deep_cleaning'
        | 'painting_touchups'
        | 'waterproofing_inspection'
        | 'bathroom_maintenance'
        | 'kitchen_maintenance'
        | 'home_inspection'
      maintenance_emergency_support: 'none' | 'guidance_only' | 'priority_response'
      maintenance_request_status:
        | 'requested'
        | 'confirmed'
        | 'scheduled'
        | 'visit_underway'
        | 'in_progress'
        | 'completed'
        | 'customer_confirmed'
        | 'closed'
        | 'cancelled'
      maintenance_visit_status: 'scheduled' | 'completed' | 'missed' | 'rescheduled' | 'cancelled'
      membership_status: 'pending_payment' | 'active' | 'upcoming' | 'expired' | 'cancelled'
      message_sender: 'homeowner' | 'homeserve'
      milestone_status: 'pending' | 'in_progress' | 'completed' | 'approved'
      ncr_city: 'Delhi' | 'Noida' | 'Greater Noida' | 'Ghaziabad' | 'Gurugram' | 'Faridabad' | 'Other'
      notification_channel: 'email' | 'sms' | 'whatsapp'
      notification_event:
        | 'booking_created'
        | 'booking_confirmed'
        | 'booking_assigned'
        | 'booking_started'
        | 'milestone_completed'
        | 'milestone_payment_due'
        | 'booking_completed'
        | 'booking_cancelled'
        | 'payment_received'
        | 'payment_failed'
        | 'maintenance_request_received'
        | 'maintenance_request_confirmed'
        | 'maintenance_visit_scheduled'
        | 'maintenance_completed'
        | 'maintenance_payment_received'
        | 'membership_purchased'
        | 'membership_renewal_reminder'
        | 'membership_expiry_notice'
        | 'warranty_update'
        | 'technician_visit_assigned'
      payment_status: 'created' | 'authorized' | 'captured' | 'failed' | 'refunded'
      payment_type: 'booking_full' | 'milestone_1' | 'milestone_2' | 'milestone_3'
      price_unit: 'fixed' | 'per_sqft' | 'per_hour' | 'per_unit'
      property_type: '1BHK' | '2BHK' | '3BHK' | '4BHK' | 'Villa' | 'Independent House' | 'Other'
      quotation_status: 'draft' | 'sent' | 'viewed' | 'accepted' | 'rejected' | 'revision_requested' | 'expired'
      renovation_scope:
        | 'full_home'
        | 'kitchen'
        | 'bathroom'
        | 'living_room'
        | 'bedroom'
        | 'painting'
        | 'flooring'
        | 'false_ceiling'
        | 'electrical'
        | 'plumbing'
        | 'carpentry'
        | 'civil_work'
        | 'other'
      service_category:
        | 'Plumbing'
        | 'Electrical'
        | 'Carpentry'
        | 'Painting'
        | 'Civil Work'
        | 'Interior Design'
        | 'Modular Kitchen'
        | 'Home Cleaning'
        | 'Pest Control'
        | 'False Ceiling'
        | 'Flooring'
        | 'Waterproofing'
        | 'AC Repair'
        | 'Appliance Repair'
        | 'Deep Cleaning'
        | 'Bathroom Remodeling'
        | 'Kitchen Remodeling'
        | 'CCTV Installation'
        | 'Solar Installation'
        | 'Smart Home'
        | 'Gardening & Landscaping'
        | 'Custom Furniture'
      site_visit_status: 'requested' | 'scheduled' | 'completed' | 'rescheduled' | 'cancelled'
      support_ticket_category: 'general' | 'renovation' | 'maintenance' | 'billing' | 'account' | 'other'
      support_ticket_status: 'open' | 'in_progress' | 'resolved' | 'closed'
      timeline_preference: 'immediately' | 'within_1_month' | '1_3_months' | '3_6_months' | 'just_exploring'
      update_category: 'before' | 'progress' | 'milestone' | 'completion' | 'general'
      user_role: 'homeowner' | 'contractor' | 'admin' | 'agent'
      warranty_request_status: 'new' | 'under_review' | 'site_visit_required' | 'in_progress' | 'resolved' | 'closed'
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      agent_application_status: ['pending', 'approved', 'rejected'],
      agent_commission_status: ['pending', 'approved', 'paid', 'cancelled'],
      booking_status: [
        'pending',
        'payment_pending',
        'confirmed',
        'assigned',
        'in_progress',
        'milestone_1_done',
        'milestone_2_done',
        'completed',
        'cancelled',
        'refunded',
      ],
      booking_type: ['instant', 'project'],
      budget_range: ['under_5L', '5_10L', '10_20L', '20_30L', '30L_plus', 'not_sure'],
      contractor_application_status: ['pending', 'approved', 'rejected'],
      contractor_type: ['employed', 'marketplace'],
      erasure_request_status: ['pending', 'in_review', 'approved', 'executing', 'completed', 'rejected', 'cancelled'],
      lead_status: [
        'new',
        'contacted',
        'qualified',
        'site_visit_scheduled',
        'site_visit_completed',
        'quote_preparation',
        'quote_sent',
        'negotiation',
        'won',
        'lost',
      ],
      maintenance_category: [
        'plumbing',
        'electrical',
        'carpentry',
        'ac_servicing',
        'appliance_servicing',
        'pest_control',
        'deep_cleaning',
        'painting_touchups',
        'waterproofing_inspection',
        'bathroom_maintenance',
        'kitchen_maintenance',
        'home_inspection',
      ],
      maintenance_emergency_support: ['none', 'guidance_only', 'priority_response'],
      maintenance_request_status: [
        'requested',
        'confirmed',
        'scheduled',
        'visit_underway',
        'in_progress',
        'completed',
        'customer_confirmed',
        'closed',
        'cancelled',
      ],
      maintenance_visit_status: ['scheduled', 'completed', 'missed', 'rescheduled', 'cancelled'],
      membership_status: ['pending_payment', 'active', 'upcoming', 'expired', 'cancelled'],
      message_sender: ['homeowner', 'homeserve'],
      milestone_status: ['pending', 'in_progress', 'completed', 'approved'],
      ncr_city: ['Delhi', 'Noida', 'Greater Noida', 'Ghaziabad', 'Gurugram', 'Faridabad', 'Other'],
      notification_channel: ['email', 'sms', 'whatsapp'],
      notification_event: [
        'booking_created',
        'booking_confirmed',
        'booking_assigned',
        'booking_started',
        'milestone_completed',
        'milestone_payment_due',
        'booking_completed',
        'booking_cancelled',
        'payment_received',
        'payment_failed',
        'maintenance_request_received',
        'maintenance_request_confirmed',
        'maintenance_visit_scheduled',
        'maintenance_completed',
        'maintenance_payment_received',
        'membership_purchased',
        'membership_renewal_reminder',
        'membership_expiry_notice',
        'warranty_update',
        'technician_visit_assigned',
      ],
      payment_status: ['created', 'authorized', 'captured', 'failed', 'refunded'],
      payment_type: ['booking_full', 'milestone_1', 'milestone_2', 'milestone_3'],
      price_unit: ['fixed', 'per_sqft', 'per_hour', 'per_unit'],
      property_type: ['1BHK', '2BHK', '3BHK', '4BHK', 'Villa', 'Independent House', 'Other'],
      quotation_status: ['draft', 'sent', 'viewed', 'accepted', 'rejected', 'revision_requested', 'expired'],
      renovation_scope: [
        'full_home',
        'kitchen',
        'bathroom',
        'living_room',
        'bedroom',
        'painting',
        'flooring',
        'false_ceiling',
        'electrical',
        'plumbing',
        'carpentry',
        'civil_work',
        'other',
      ],
      service_category: [
        'Plumbing',
        'Electrical',
        'Carpentry',
        'Painting',
        'Civil Work',
        'Interior Design',
        'Modular Kitchen',
        'Home Cleaning',
        'Pest Control',
        'False Ceiling',
        'Flooring',
        'Waterproofing',
        'AC Repair',
        'Appliance Repair',
        'Deep Cleaning',
        'Bathroom Remodeling',
        'Kitchen Remodeling',
        'CCTV Installation',
        'Solar Installation',
        'Smart Home',
        'Gardening & Landscaping',
        'Custom Furniture',
      ],
      site_visit_status: ['requested', 'scheduled', 'completed', 'rescheduled', 'cancelled'],
      support_ticket_category: ['general', 'renovation', 'maintenance', 'billing', 'account', 'other'],
      support_ticket_status: ['open', 'in_progress', 'resolved', 'closed'],
      timeline_preference: ['immediately', 'within_1_month', '1_3_months', '3_6_months', 'just_exploring'],
      update_category: ['before', 'progress', 'milestone', 'completion', 'general'],
      user_role: ['homeowner', 'contractor', 'admin', 'agent'],
      warranty_request_status: ['new', 'under_review', 'site_visit_required', 'in_progress', 'resolved', 'closed'],
    },
  },
} as const
