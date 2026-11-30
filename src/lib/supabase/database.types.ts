
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "ai_provider_configs": {
                  Row: {
                    "config": NonNullable<Json>,"display_name": string,"enabled": boolean,"id": string,"provider_key": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"display_name": string,"enabled"?: boolean,"id"?: string,"provider_key": string,"updated_at"?: string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"display_name"?: string,"enabled"?: boolean,"id"?: string,"provider_key"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage_logs": {
                  Row: {
                    "cost_usd": number,"created_at": string,"id": string,"model": string,"provider": string,"tokens_in": number,"tokens_out": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "cost_usd"?: number,"created_at"?: string,"id"?: string,"model"?: string,"provider"?: string,"tokens_in"?: number,"tokens_out"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "cost_usd"?: number,"created_at"?: string,"id"?: string,"model"?: string,"provider"?: string,"tokens_in"?: number,"tokens_out"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"alert_notifications": {
                  Row: {
                    "channel": string,"created_at": string,"error_message": string | null,"id": string,"metric_key": string,"recipient": string,"severity": string,"status": string,"threshold_id": string | null,"threshold_name": string,"triggered_value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "channel": string,"created_at"?: string,"error_message"?: string | null,"id"?: string,"metric_key": string,"recipient": string,"severity": string,"status"?: string,"threshold_id"?: string | null,"threshold_name": string,"triggered_value": number
                  }
                  Update: {
                    "channel"?: string,"created_at"?: string,"error_message"?: string | null,"id"?: string,"metric_key"?: string,"recipient"?: string,"severity"?: string,"status"?: string,"threshold_id"?: string | null,"threshold_name"?: string,"triggered_value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "alert_notifications_threshold_id_fkey"
      columns: ["threshold_id"]
isOneToOne: false
      referencedRelation: "alert_thresholds"
      referencedColumns: ["id"]
    }
                  ]
                },"alert_thresholds": {
                  Row: {
                    "category": string,"cooldown_minutes": number,"created_at": string,"created_by": string | null,"critical_value": number,"email_recipients": (string)[] | null,"enabled": boolean,"id": string,"last_triggered_at": string | null,"metric_key": string,"name": string,"notify_email": boolean,"notify_slack": boolean,"notify_sms": boolean,"slack_webhook_url": string | null,"sms_recipients": (string)[] | null,"unit": string,"updated_at": string,"warn_value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"cooldown_minutes"?: number,"created_at"?: string,"created_by"?: string | null,"critical_value": number,"email_recipients"?: (string)[] | null,"enabled"?: boolean,"id"?: string,"last_triggered_at"?: string | null,"metric_key": string,"name": string,"notify_email"?: boolean,"notify_slack"?: boolean,"notify_sms"?: boolean,"slack_webhook_url"?: string | null,"sms_recipients"?: (string)[] | null,"unit"?: string,"updated_at"?: string,"warn_value": number
                  }
                  Update: {
                    "category"?: string,"cooldown_minutes"?: number,"created_at"?: string,"created_by"?: string | null,"critical_value"?: number,"email_recipients"?: (string)[] | null,"enabled"?: boolean,"id"?: string,"last_triggered_at"?: string | null,"metric_key"?: string,"name"?: string,"notify_email"?: boolean,"notify_slack"?: boolean,"notify_sms"?: boolean,"slack_webhook_url"?: string | null,"sms_recipients"?: (string)[] | null,"unit"?: string,"updated_at"?: string,"warn_value"?: number
                  }
                  Relationships: [
                    
                  ]
                },"api_key_audit_trail": {
                  Row: {
                    "api_key_id": string | null,"created_at": string,"details": Json | null,"id": string,"ip_address": string | null,"operation": string,"outcome": string,"performed_by": string | null,"performed_by_email": string | null,"performed_by_role": string | null,"provider": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "api_key_id"?: string | null,"created_at"?: string,"details"?: Json | null,"id"?: string,"ip_address"?: string | null,"operation": string,"outcome"?: string,"performed_by"?: string | null,"performed_by_email"?: string | null,"performed_by_role"?: string | null,"provider": string,"user_agent"?: string | null
                  }
                  Update: {
                    "api_key_id"?: string | null,"created_at"?: string,"details"?: Json | null,"id"?: string,"ip_address"?: string | null,"operation"?: string,"outcome"?: string,"performed_by"?: string | null,"performed_by_email"?: string | null,"performed_by_role"?: string | null,"provider"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "api_key_audit_trail_api_key_id_fkey"
      columns: ["api_key_id"]
isOneToOne: false
      referencedRelation: "api_keys"
      referencedColumns: ["id"]
    }
                  ]
                },"api_keys": {
                  Row: {
                    "created_at": string,"created_by": string | null,"encrypted_key": string | null,"id": string,"label": string,"last_rotated_at": string | null,"masked_key": string,"notes": string | null,"provider": string,"revoked_at": string | null,"revoked_by": string | null,"rotated_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"encrypted_key"?: string | null,"id"?: string,"label"?: string,"last_rotated_at"?: string | null,"masked_key": string,"notes"?: string | null,"provider": string,"revoked_at"?: string | null,"revoked_by"?: string | null,"rotated_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"encrypted_key"?: string | null,"id"?: string,"label"?: string,"last_rotated_at"?: string | null,"masked_key"?: string,"notes"?: string | null,"provider"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"rotated_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"assessment_results": {
                  Row: {
                    "answers": NonNullable<Json>,"assessment_id": string,"candidate_email": string,"candidate_id": string | null,"candidate_name": string,"coding_score": number,"completed_at": string | null,"created_at": string,"id": string,"mcq_score": number,"recruiter_id": string | null,"score": number,"status": string,"subjective_score": number,"time_taken_minutes": number,"total_points": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"assessment_id": string,"candidate_email"?: string,"candidate_id"?: string | null,"candidate_name"?: string,"coding_score"?: number,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"mcq_score"?: number,"recruiter_id"?: string | null,"score"?: number,"status"?: string,"subjective_score"?: number,"time_taken_minutes"?: number,"total_points"?: number
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"assessment_id"?: string,"candidate_email"?: string,"candidate_id"?: string | null,"candidate_name"?: string,"coding_score"?: number,"completed_at"?: string | null,"created_at"?: string,"id"?: string,"mcq_score"?: number,"recruiter_id"?: string | null,"score"?: number,"status"?: string,"subjective_score"?: number,"time_taken_minutes"?: number,"total_points"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assessment_results_assessment_id_fkey"
      columns: ["assessment_id"]
isOneToOne: false
      referencedRelation: "assessments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assessment_results_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    }
                  ]
                },"assessments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"description": string | null,"duration": number,"id": string,"questions": NonNullable<Json>,"status": string,"tags": (string)[],"title": string,"total_points": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"duration"?: number,"id"?: string,"questions"?: NonNullable<Json>,"status"?: string,"tags"?: (string)[],"title": string,"total_points"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"description"?: string | null,"duration"?: number,"id"?: string,"questions"?: NonNullable<Json>,"status"?: string,"tags"?: (string)[],"title"?: string,"total_points"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ats_scans": {
                  Row: {
                    "created_at": string,"id": string,"job_title": string,"result": NonNullable<Json>,"score": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"job_title"?: string,"result"?: NonNullable<Json>,"score"?: number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"job_title"?: string,"result"?: NonNullable<Json>,"score"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"created_at": string | null,"details": Json | null,"id": string,"ip_address": string | null,"outcome": string,"resource": string | null,"resource_id": string | null,"user_agent": string | null,"user_email": string | null,"user_id": string | null,"user_role": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string | null,"details"?: Json | null,"id"?: string,"ip_address"?: string | null,"outcome"?: string,"resource"?: string | null,"resource_id"?: string | null,"user_agent"?: string | null,"user_email"?: string | null,"user_id"?: string | null,"user_role"?: string | null
                  }
                  Update: {
                    "action"?: string,"created_at"?: string | null,"details"?: Json | null,"id"?: string,"ip_address"?: string | null,"outcome"?: string,"resource"?: string | null,"resource_id"?: string | null,"user_agent"?: string | null,"user_email"?: string | null,"user_id"?: string | null,"user_role"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"background_jobs": {
                  Row: {
                    "completed_at": string | null,"created_at": string | null,"created_by": string | null,"error_message": string | null,"id": string,"max_retries": number | null,"next_retry_at": string | null,"payload": Json | null,"priority": number | null,"result": Json | null,"retry_count": number | null,"scheduled_at": string | null,"started_at": string | null,"status": Database["public"]['Enums']["bg_job_status"] | null,"tenant_id": string | null,"type": Database["public"]['Enums']["bg_job_type"],"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"error_message"?: string | null,"id"?: string,"max_retries"?: number | null,"next_retry_at"?: string | null,"payload"?: Json | null,"priority"?: number | null,"result"?: Json | null,"retry_count"?: number | null,"scheduled_at"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["bg_job_status"] | null,"tenant_id"?: string | null,"type": Database["public"]['Enums']["bg_job_type"],"updated_at"?: string | null
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string | null,"created_by"?: string | null,"error_message"?: string | null,"id"?: string,"max_retries"?: number | null,"next_retry_at"?: string | null,"payload"?: Json | null,"priority"?: number | null,"result"?: Json | null,"retry_count"?: number | null,"scheduled_at"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["bg_job_status"] | null,"tenant_id"?: string | null,"type"?: Database["public"]['Enums']["bg_job_type"],"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "background_jobs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"billing_invoices": {
                  Row: {
                    "amount_inr": number,"billing_period_end": string | null,"billing_period_start": string | null,"created_at": string,"credits_included": number,"download_url": string | null,"due_date": string | null,"id": string,"invoice_number": string,"invoice_type": Database["public"]['Enums']["invoice_type"],"line_items": Json | null,"notes": string | null,"overage_credits": number,"paid_at": string | null,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"status": Database["public"]['Enums']["invoice_status"],"subscription_id": string | null,"tax_amount_inr": number,"tenant_id": string | null,"total_amount_inr": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_inr"?: number,"billing_period_end"?: string | null,"billing_period_start"?: string | null,"created_at"?: string,"credits_included"?: number,"download_url"?: string | null,"due_date"?: string | null,"id"?: string,"invoice_number": string,"invoice_type"?: Database["public"]['Enums']["invoice_type"],"line_items"?: Json | null,"notes"?: string | null,"overage_credits"?: number,"paid_at"?: string | null,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"subscription_id"?: string | null,"tax_amount_inr"?: number,"tenant_id"?: string | null,"total_amount_inr"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount_inr"?: number,"billing_period_end"?: string | null,"billing_period_start"?: string | null,"created_at"?: string,"credits_included"?: number,"download_url"?: string | null,"due_date"?: string | null,"id"?: string,"invoice_number"?: string,"invoice_type"?: Database["public"]['Enums']["invoice_type"],"line_items"?: Json | null,"notes"?: string | null,"overage_credits"?: number,"paid_at"?: string | null,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"status"?: Database["public"]['Enums']["invoice_status"],"subscription_id"?: string | null,"tax_amount_inr"?: number,"tenant_id"?: string | null,"total_amount_inr"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "billing_invoices_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "billing_invoices_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"blocked_ips": {
                  Row: {
                    "attempts": number | null,"blocked_at": string | null,"blocked_by": string | null,"country_code": string | null,"created_at": string | null,"expires_at": string | null,"id": string,"ip_address": string,"is_permanent": boolean | null,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number | null,"blocked_at"?: string | null,"blocked_by"?: string | null,"country_code"?: string | null,"created_at"?: string | null,"expires_at"?: string | null,"id"?: string,"ip_address": string,"is_permanent"?: boolean | null,"reason": string
                  }
                  Update: {
                    "attempts"?: number | null,"blocked_at"?: string | null,"blocked_by"?: string | null,"country_code"?: string | null,"created_at"?: string | null,"expires_at"?: string | null,"id"?: string,"ip_address"?: string,"is_permanent"?: boolean | null,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "blocked_ips_blocked_by_fkey"
      columns: ["blocked_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"bulk_import_logs": {
                  Row: {
                    "conflict_count": number | null,"created_at": string | null,"emails_sent": number | null,"failed_count": number | null,"file_name": string | null,"id": string,"job_posting_id": string | null,"job_role": string | null,"recruiter_id": string | null,"success_count": number | null,"total_rows": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "conflict_count"?: number | null,"created_at"?: string | null,"emails_sent"?: number | null,"failed_count"?: number | null,"file_name"?: string | null,"id"?: string,"job_posting_id"?: string | null,"job_role"?: string | null,"recruiter_id"?: string | null,"success_count"?: number | null,"total_rows"?: number | null
                  }
                  Update: {
                    "conflict_count"?: number | null,"created_at"?: string | null,"emails_sent"?: number | null,"failed_count"?: number | null,"file_name"?: string | null,"id"?: string,"job_posting_id"?: string | null,"job_role"?: string | null,"recruiter_id"?: string | null,"success_count"?: number | null,"total_rows"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bulk_import_logs_job_posting_id_fkey"
      columns: ["job_posting_id"]
isOneToOne: false
      referencedRelation: "job_postings"
      referencedColumns: ["id"]
    }
                  ]
                },"candidates": {
                  Row: {
                    "avatar_initials": string | null,"created_at": string | null,"department": string | null,"email": string,"experience_level": string | null,"id": string,"name": string,"pii_encrypted": boolean | null,"role": string,"updated_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_initials"?: string | null,"created_at"?: string | null,"department"?: string | null,"email": string,"experience_level"?: string | null,"id"?: string,"name": string,"pii_encrypted"?: boolean | null,"role"?: string,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "avatar_initials"?: string | null,"created_at"?: string | null,"department"?: string | null,"email"?: string,"experience_level"?: string | null,"id"?: string,"name"?: string,"pii_encrypted"?: boolean | null,"role"?: string,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "candidates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"certificates": {
                  Row: {
                    "credential_code": string,"id": string,"issued_at": string,"meta": NonNullable<Json>,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "credential_code": string,"id"?: string,"issued_at"?: string,"meta"?: NonNullable<Json>,"title": string,"user_id": string
                  }
                  Update: {
                    "credential_code"?: string,"id"?: string,"issued_at"?: string,"meta"?: NonNullable<Json>,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coding_problems": {
                  Row: {
                    "created_at": string,"difficulty": string,"id": string,"prompt": string,"starter_code": string,"tests": NonNullable<Json>,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"difficulty"?: string,"id"?: string,"prompt"?: string,"starter_code"?: string,"tests"?: NonNullable<Json>,"title": string
                  }
                  Update: {
                    "created_at"?: string,"difficulty"?: string,"id"?: string,"prompt"?: string,"starter_code"?: string,"tests"?: NonNullable<Json>,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"coding_submissions": {
                  Row: {
                    "code": string,"created_at": string,"id": string,"problem_id": string,"score": number,"status": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code"?: string,"created_at"?: string,"id"?: string,"problem_id": string,"score"?: number,"status"?: string,"user_id": string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"id"?: string,"problem_id"?: string,"score"?: number,"status"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "coding_submissions_problem_id_fkey"
      columns: ["problem_id"]
isOneToOne: false
      referencedRelation: "coding_problems"
      referencedColumns: ["id"]
    }
                  ]
                },"company_pack_unlocks": {
                  Row: {
                    "id": string,"pack_id": string,"unlocked_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"pack_id": string,"unlocked_at"?: string,"user_id": string
                  }
                  Update: {
                    "id"?: string,"pack_id"?: string,"unlocked_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "company_pack_unlocks_pack_id_fkey"
      columns: ["pack_id"]
isOneToOne: false
      referencedRelation: "company_packs"
      referencedColumns: ["id"]
    }
                  ]
                },"company_packs": {
                  Row: {
                    "company_name": string,"created_at": string,"credit_cost": number,"description": string,"id": string,"is_published": boolean,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_name": string,"created_at"?: string,"credit_cost"?: number,"description"?: string,"id"?: string,"is_published"?: boolean,"title": string
                  }
                  Update: {
                    "company_name"?: string,"created_at"?: string,"credit_cost"?: number,"description"?: string,"id"?: string,"is_published"?: boolean,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"course_enrollments": {
                  Row: {
                    "completed_at": string | null,"course_id": string,"created_at": string,"id": string,"progress_pct": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"course_id": string,"created_at"?: string,"id"?: string,"progress_pct"?: number,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string | null,"course_id"?: string,"created_at"?: string,"id"?: string,"progress_pct"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "course_enrollments_course_id_fkey"
      columns: ["course_id"]
isOneToOne: false
      referencedRelation: "courses"
      referencedColumns: ["id"]
    }
                  ]
                },"courses": {
                  Row: {
                    "created_at": string,"description": string,"duration_hours": number,"id": string,"is_published": boolean,"level": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"duration_hours"?: number,"id"?: string,"is_published"?: boolean,"level"?: string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"duration_hours"?: number,"id"?: string,"is_published"?: boolean,"level"?: string,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_adjustment_batches": {
                  Row: {
                    "adjustment_type": Database["public"]['Enums']["credit_adjustment_type"],"applied_at": string | null,"applied_count": number | null,"batch_name": string,"created_at": string | null,"created_by": string | null,"csv_filename": string | null,"csv_row_count": number | null,"failed_count": number | null,"id": string,"notes": string | null,"promotion_code": string | null,"reason": string,"status": Database["public"]['Enums']["credit_adjustment_status"] | null,"total_subscriptions": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adjustment_type": Database["public"]['Enums']["credit_adjustment_type"],"applied_at"?: string | null,"applied_count"?: number | null,"batch_name": string,"created_at"?: string | null,"created_by"?: string | null,"csv_filename"?: string | null,"csv_row_count"?: number | null,"failed_count"?: number | null,"id"?: string,"notes"?: string | null,"promotion_code"?: string | null,"reason": string,"status"?: Database["public"]['Enums']["credit_adjustment_status"] | null,"total_subscriptions"?: number | null
                  }
                  Update: {
                    "adjustment_type"?: Database["public"]['Enums']["credit_adjustment_type"],"applied_at"?: string | null,"applied_count"?: number | null,"batch_name"?: string,"created_at"?: string | null,"created_by"?: string | null,"csv_filename"?: string | null,"csv_row_count"?: number | null,"failed_count"?: number | null,"id"?: string,"notes"?: string | null,"promotion_code"?: string | null,"reason"?: string,"status"?: Database["public"]['Enums']["credit_adjustment_status"] | null,"total_subscriptions"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_adjustment_batches_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_adjustments": {
                  Row: {
                    "adjustment_type": Database["public"]['Enums']["credit_adjustment_type"],"applied_at": string | null,"batch_id": string | null,"created_at": string | null,"credits_after": number | null,"credits_before": number | null,"credits_delta": number,"error_message": string | null,"id": string,"reason": string,"status": Database["public"]['Enums']["credit_adjustment_status"] | null,"subscription_id": string | null,"user_email": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adjustment_type": Database["public"]['Enums']["credit_adjustment_type"],"applied_at"?: string | null,"batch_id"?: string | null,"created_at"?: string | null,"credits_after"?: number | null,"credits_before"?: number | null,"credits_delta": number,"error_message"?: string | null,"id"?: string,"reason": string,"status"?: Database["public"]['Enums']["credit_adjustment_status"] | null,"subscription_id"?: string | null,"user_email": string,"user_id"?: string | null
                  }
                  Update: {
                    "adjustment_type"?: Database["public"]['Enums']["credit_adjustment_type"],"applied_at"?: string | null,"batch_id"?: string | null,"created_at"?: string | null,"credits_after"?: number | null,"credits_before"?: number | null,"credits_delta"?: number,"error_message"?: string | null,"id"?: string,"reason"?: string,"status"?: Database["public"]['Enums']["credit_adjustment_status"] | null,"subscription_id"?: string | null,"user_email"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_adjustments_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "credit_adjustment_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_adjustments_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_adjustments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_balances": {
                  Row: {
                    "balance": number,"reserved": number,"tenant_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "balance"?: number,"reserved"?: number,"tenant_id": string,"updated_at"?: string
                  }
                  Update: {
                    "balance"?: number,"reserved"?: number,"tenant_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"credit_topups": {
                  Row: {
                    "amount_paid_inr": number,"bonus_credits": number,"created_at": string,"credits_added": number,"id": string,"package_id": string | null,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"status": string,"subscription_id": string | null,"tenant_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paid_inr"?: number,"bonus_credits"?: number,"created_at"?: string,"credits_added"?: number,"id"?: string,"package_id"?: string | null,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"status"?: string,"subscription_id"?: string | null,"tenant_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "amount_paid_inr"?: number,"bonus_credits"?: number,"created_at"?: string,"credits_added"?: number,"id"?: string,"package_id"?: string | null,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"status"?: string,"subscription_id"?: string | null,"tenant_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_topups_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_topups_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"credit_usage": {
                  Row: {
                    "action_type": string,"created_at": string,"credits_consumed": number,"credits_used": number,"day_of_week": number | null,"feature": string,"hour_of_day": number | null,"id": string,"is_overage": boolean,"metadata": Json | null,"month_year": string | null,"overage_amount_paise": number,"reference_id": string | null,"reference_type": string | null,"subscription_id": string | null,"tenant_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_type": string,"created_at"?: string,"credits_consumed"?: number,"credits_used"?: number,"day_of_week"?: number | null,"feature": string,"hour_of_day"?: number | null,"id"?: string,"is_overage"?: boolean,"metadata"?: Json | null,"month_year"?: string | null,"overage_amount_paise"?: number,"reference_id"?: string | null,"reference_type"?: string | null,"subscription_id"?: string | null,"tenant_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "action_type"?: string,"created_at"?: string,"credits_consumed"?: number,"credits_used"?: number,"day_of_week"?: number | null,"feature"?: string,"hour_of_day"?: number | null,"id"?: string,"is_overage"?: boolean,"metadata"?: Json | null,"month_year"?: string | null,"overage_amount_paise"?: number,"reference_id"?: string | null,"reference_type"?: string | null,"subscription_id"?: string | null,"tenant_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_usage_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_leads": {
                  Row: {
                    "company": string,"created_at": string,"email": string,"id": string,"name": string,"owner_id": string | null,"stage": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "company"?: string,"created_at"?: string,"email"?: string,"id"?: string,"name": string,"owner_id"?: string | null,"stage"?: string,"value"?: number
                  }
                  Update: {
                    "company"?: string,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string,"owner_id"?: string | null,"stage"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_leads_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_tasks": {
                  Row: {
                    "created_at": string,"done": boolean,"due_at": string | null,"id": string,"lead_id": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done"?: boolean,"due_at"?: string | null,"id"?: string,"lead_id"?: string | null,"title": string
                  }
                  Update: {
                    "created_at"?: string,"done"?: boolean,"due_at"?: string | null,"id"?: string,"lead_id"?: string | null,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_tasks_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "crm_leads"
      referencedColumns: ["id"]
    }
                  ]
                },"diagnostic_sessions": {
                  Row: {
                    "admin_id": string,"created_at": string,"data_snapshot": Json | null,"ended_at": string | null,"id": string,"notes": string | null,"session_type": string,"target_user_email": string | null,"target_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_id": string,"created_at"?: string,"data_snapshot"?: Json | null,"ended_at"?: string | null,"id"?: string,"notes"?: string | null,"session_type"?: string,"target_user_email"?: string | null,"target_user_id"?: string | null
                  }
                  Update: {
                    "admin_id"?: string,"created_at"?: string,"data_snapshot"?: Json | null,"ended_at"?: string | null,"id"?: string,"notes"?: string | null,"session_type"?: string,"target_user_email"?: string | null,"target_user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"email_templates": {
                  Row: {
                    "body_html": string,"id": string,"name": string,"slug": string,"subject": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body_html"?: string,"id"?: string,"name": string,"slug": string,"subject"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body_html"?: string,"id"?: string,"name"?: string,"slug"?: string,"subject"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "email_templates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"health_probe_results": {
                  Row: {
                    "created_at": string,"detail": NonNullable<Json>,"id": string,"latency_ms": number | null,"probe_key": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"latency_ms"?: number | null,"probe_key": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"latency_ms"?: number | null,"probe_key"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"institution_applications": {
                  Row: {
                    "address": string | null,"bank_name": string | null,"contact_email": string,"contact_name": string,"contact_phone": string | null,"created_at": string | null,"id": string,"institution_name": string,"institution_type": string,"notes": string | null,"payment_amount": number | null,"payment_method": string,"payment_reference": string | null,"rejection_reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"seats_allocated": number | null,"seats_requested": number,"status": string,"transfer_date": string | null,"transfer_screenshot_url": string | null,"updated_at": string | null,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"bank_name"?: string | null,"contact_email": string,"contact_name": string,"contact_phone"?: string | null,"created_at"?: string | null,"id"?: string,"institution_name": string,"institution_type"?: string,"notes"?: string | null,"payment_amount"?: number | null,"payment_method"?: string,"payment_reference"?: string | null,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"seats_allocated"?: number | null,"seats_requested"?: number,"status"?: string,"transfer_date"?: string | null,"transfer_screenshot_url"?: string | null,"updated_at"?: string | null,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"bank_name"?: string | null,"contact_email"?: string,"contact_name"?: string,"contact_phone"?: string | null,"created_at"?: string | null,"id"?: string,"institution_name"?: string,"institution_type"?: string,"notes"?: string | null,"payment_amount"?: number | null,"payment_method"?: string,"payment_reference"?: string | null,"rejection_reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"seats_allocated"?: number | null,"seats_requested"?: number,"status"?: string,"transfer_date"?: string | null,"transfer_screenshot_url"?: string | null,"updated_at"?: string | null,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_applications_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institution_bulk_imports": {
                  Row: {
                    "available_seats_at_import": number | null,"created_at": string,"error_details": Json | null,"failed_rows": number,"file_name": string,"id": string,"imported_by": string | null,"institution_id": string | null,"seat_limit_exceeded": boolean,"status": string,"success_rows": number,"total_rows": number
                  }
                  ComputedFields: never
                  Insert: {
                    "available_seats_at_import"?: number | null,"created_at"?: string,"error_details"?: Json | null,"failed_rows"?: number,"file_name": string,"id"?: string,"imported_by"?: string | null,"institution_id"?: string | null,"seat_limit_exceeded"?: boolean,"status"?: string,"success_rows"?: number,"total_rows"?: number
                  }
                  Update: {
                    "available_seats_at_import"?: number | null,"created_at"?: string,"error_details"?: Json | null,"failed_rows"?: number,"file_name"?: string,"id"?: string,"imported_by"?: string | null,"institution_id"?: string | null,"seat_limit_exceeded"?: boolean,"status"?: string,"success_rows"?: number,"total_rows"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_bulk_imports_imported_by_fkey"
      columns: ["imported_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institution_candidates": {
                  Row: {
                    "branch": string,"course": string,"created_at": string,"email": string,"email_verified": boolean | null,"id": string,"institution_code": string | null,"institution_id": string,"name": string,"program": string,"registered_at": string,"roll_number": string | null,"score": number | null,"seat_issued": boolean,"seat_issued_at": string | null,"section": string,"status": string,"updated_at": string,"user_id": string | null,"verification_sent_at": string | null,"verification_token": string | null,"year": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch"?: string,"course"?: string,"created_at"?: string,"email": string,"email_verified"?: boolean | null,"id"?: string,"institution_code"?: string | null,"institution_id": string,"name": string,"program"?: string,"registered_at"?: string,"roll_number"?: string | null,"score"?: number | null,"seat_issued"?: boolean,"seat_issued_at"?: string | null,"section"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null,"verification_sent_at"?: string | null,"verification_token"?: string | null,"year"?: string
                  }
                  Update: {
                    "branch"?: string,"course"?: string,"created_at"?: string,"email"?: string,"email_verified"?: boolean | null,"id"?: string,"institution_code"?: string | null,"institution_id"?: string,"name"?: string,"program"?: string,"registered_at"?: string,"roll_number"?: string | null,"score"?: number | null,"seat_issued"?: boolean,"seat_issued_at"?: string | null,"section"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string | null,"verification_sent_at"?: string | null,"verification_token"?: string | null,"year"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "institution_candidates_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "institution_candidates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"institutions": {
                  Row: {
                    "address": string | null,"admin_email": string | null,"approved_at": string | null,"approved_by": string | null,"contact_person": string,"created_at": string,"email": string,"id": string,"name": string,"notes": string | null,"phone": string | null,"plan": string,"status": string,"total_seats": number,"updated_at": string,"used_seats": number,"website": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"admin_email"?: string | null,"approved_at"?: string | null,"approved_by"?: string | null,"contact_person"?: string,"created_at"?: string,"email": string,"id"?: string,"name": string,"notes"?: string | null,"phone"?: string | null,"plan"?: string,"status"?: string,"total_seats"?: number,"updated_at"?: string,"used_seats"?: number,"website"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"admin_email"?: string | null,"approved_at"?: string | null,"approved_by"?: string | null,"contact_person"?: string,"created_at"?: string,"email"?: string,"id"?: string,"name"?: string,"notes"?: string | null,"phone"?: string | null,"plan"?: string,"status"?: string,"total_seats"?: number,"updated_at"?: string,"used_seats"?: number,"website"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "institutions_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"interview_bookings": {
                  Row: {
                    "candidate_id": string,"confirmed": boolean | null,"created_at": string | null,"id": string,"interview_id": string | null,"job_posting_id": string | null,"notes": string | null,"slot_id": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id": string,"confirmed"?: boolean | null,"created_at"?: string | null,"id"?: string,"interview_id"?: string | null,"job_posting_id"?: string | null,"notes"?: string | null,"slot_id": string,"updated_at"?: string | null
                  }
                  Update: {
                    "candidate_id"?: string,"confirmed"?: boolean | null,"created_at"?: string | null,"id"?: string,"interview_id"?: string | null,"job_posting_id"?: string | null,"notes"?: string | null,"slot_id"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "interview_bookings_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interview_bookings_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interview_bookings_job_posting_id_fkey"
      columns: ["job_posting_id"]
isOneToOne: false
      referencedRelation: "job_postings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interview_bookings_slot_id_fkey"
      columns: ["slot_id"]
isOneToOne: false
      referencedRelation: "recruiter_availability"
      referencedColumns: ["id"]
    }
                  ]
                },"interview_questions": {
                  Row: {
                    "created_at": string | null,"id": string,"interview_id": string,"question_id": string,"question_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"id"?: string,"interview_id": string,"question_id": string,"question_order"?: number
                  }
                  Update: {
                    "created_at"?: string | null,"id"?: string,"interview_id"?: string,"question_id"?: string,"question_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "interview_questions_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interview_questions_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"interview_ratings": {
                  Row: {
                    "created_at": string,"id": string,"interview_id": string,"rating": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"interview_id": string,"rating": number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"interview_id"?: string,"rating"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "interview_ratings_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    }
                  ]
                },"interview_results": {
                  Row: {
                    "ai_feedback": Json | null,"ai_summary": string | null,"answer_feedbacks": NonNullable<Json>,"communication_score": number | null,"competencies": Json | null,"content_encrypted": boolean | null,"created_at": string | null,"final_score": number | null,"generated_at": string | null,"id": string,"improvement_tips": NonNullable<Json>,"improvements": Json | null,"interview_id": string,"recommendation": Database["public"]['Enums']["recommendation_type"] | null,"strengths": Json | null,"technical_depth_score": number | null,"transcript_highlights": Json | null,"updated_at": string | null,"weak_areas": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_feedback"?: Json | null,"ai_summary"?: string | null,"answer_feedbacks"?: NonNullable<Json>,"communication_score"?: number | null,"competencies"?: Json | null,"content_encrypted"?: boolean | null,"created_at"?: string | null,"final_score"?: number | null,"generated_at"?: string | null,"id"?: string,"improvement_tips"?: NonNullable<Json>,"improvements"?: Json | null,"interview_id": string,"recommendation"?: Database["public"]['Enums']["recommendation_type"] | null,"strengths"?: Json | null,"technical_depth_score"?: number | null,"transcript_highlights"?: Json | null,"updated_at"?: string | null,"weak_areas"?: NonNullable<Json>
                  }
                  Update: {
                    "ai_feedback"?: Json | null,"ai_summary"?: string | null,"answer_feedbacks"?: NonNullable<Json>,"communication_score"?: number | null,"competencies"?: Json | null,"content_encrypted"?: boolean | null,"created_at"?: string | null,"final_score"?: number | null,"generated_at"?: string | null,"id"?: string,"improvement_tips"?: NonNullable<Json>,"improvements"?: Json | null,"interview_id"?: string,"recommendation"?: Database["public"]['Enums']["recommendation_type"] | null,"strengths"?: Json | null,"technical_depth_score"?: number | null,"transcript_highlights"?: Json | null,"updated_at"?: string | null,"weak_areas"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "interview_results_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: true
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    }
                  ]
                },"interviews": {
                  Row: {
                    "ai_feedback_generated": boolean | null,"answered_count": number | null,"calendly_event_uri": string | null,"calendly_invitee_uri": string | null,"candidate_confirmed": boolean,"candidate_id": string | null,"candidate_responded_at": string | null,"communication_score": number | null,"company": string,"completed_at": string | null,"created_at": string | null,"department": string | null,"duration_minutes": number | null,"id": string,"interview_type": Database["public"]['Enums']["interview_type"],"job_posting_id": string | null,"overall_score": number | null,"question_count": number | null,"recommendation": Database["public"]['Enums']["recommendation_type"] | null,"recording_url": string | null,"recruiter_id": string | null,"recruiter_notes": string | null,"reminder_sent_at": string | null,"role": string,"role_alignment_score": number | null,"scheduled_at": string,"status": Database["public"]['Enums']["interview_status"],"technical_score": number | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "ai_feedback_generated"?: boolean | null,"answered_count"?: number | null,"calendly_event_uri"?: string | null,"calendly_invitee_uri"?: string | null,"candidate_confirmed"?: boolean,"candidate_id"?: string | null,"candidate_responded_at"?: string | null,"communication_score"?: number | null,"company"?: string,"completed_at"?: string | null,"created_at"?: string | null,"department"?: string | null,"duration_minutes"?: number | null,"id"?: string,"interview_type"?: Database["public"]['Enums']["interview_type"],"job_posting_id"?: string | null,"overall_score"?: number | null,"question_count"?: number | null,"recommendation"?: Database["public"]['Enums']["recommendation_type"] | null,"recording_url"?: string | null,"recruiter_id"?: string | null,"recruiter_notes"?: string | null,"reminder_sent_at"?: string | null,"role": string,"role_alignment_score"?: number | null,"scheduled_at"?: string,"status"?: Database["public"]['Enums']["interview_status"],"technical_score"?: number | null,"updated_at"?: string | null
                  }
                  Update: {
                    "ai_feedback_generated"?: boolean | null,"answered_count"?: number | null,"calendly_event_uri"?: string | null,"calendly_invitee_uri"?: string | null,"candidate_confirmed"?: boolean,"candidate_id"?: string | null,"candidate_responded_at"?: string | null,"communication_score"?: number | null,"company"?: string,"completed_at"?: string | null,"created_at"?: string | null,"department"?: string | null,"duration_minutes"?: number | null,"id"?: string,"interview_type"?: Database["public"]['Enums']["interview_type"],"job_posting_id"?: string | null,"overall_score"?: number | null,"question_count"?: number | null,"recommendation"?: Database["public"]['Enums']["recommendation_type"] | null,"recording_url"?: string | null,"recruiter_id"?: string | null,"recruiter_notes"?: string | null,"reminder_sent_at"?: string | null,"role"?: string,"role_alignment_score"?: number | null,"scheduled_at"?: string,"status"?: Database["public"]['Enums']["interview_status"],"technical_score"?: number | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "interviews_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interviews_job_posting_id_fkey"
      columns: ["job_posting_id"]
isOneToOne: false
      referencedRelation: "job_postings"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "interviews_recruiter_id_fkey"
      columns: ["recruiter_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ip_whitelist": {
                  Row: {
                    "applies_to": (string)[],"cidr_notation": string | null,"created_at": string,"created_by": string | null,"created_by_email": string | null,"enabled": boolean,"expires_at": string | null,"id": string,"ip_address": string,"label": string,"notes": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applies_to"?: (string)[],"cidr_notation"?: string | null,"created_at"?: string,"created_by"?: string | null,"created_by_email"?: string | null,"enabled"?: boolean,"expires_at"?: string | null,"id"?: string,"ip_address": string,"label"?: string,"notes"?: string | null
                  }
                  Update: {
                    "applies_to"?: (string)[],"cidr_notation"?: string | null,"created_at"?: string,"created_by"?: string | null,"created_by_email"?: string | null,"enabled"?: boolean,"expires_at"?: string | null,"id"?: string,"ip_address"?: string,"label"?: string,"notes"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"ip_whitelist_events": {
                  Row: {
                    "created_at": string,"event_type": string,"id": string,"ip_address": string,"reason": string | null,"user_email": string | null,"user_role": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_type": string,"id"?: string,"ip_address": string,"reason"?: string | null,"user_email"?: string | null,"user_role"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_type"?: string,"id"?: string,"ip_address"?: string,"reason"?: string | null,"user_email"?: string | null,"user_role"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"job_execution_log": {
                  Row: {
                    "attempt": number,"created_at": string | null,"duration_ms": number | null,"error_message": string | null,"finished_at": string | null,"id": string,"job_id": string,"log_output": string | null,"started_at": string | null,"status": Database["public"]['Enums']["bg_job_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt"?: number,"created_at"?: string | null,"duration_ms"?: number | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"job_id": string,"log_output"?: string | null,"started_at"?: string | null,"status": Database["public"]['Enums']["bg_job_status"]
                  }
                  Update: {
                    "attempt"?: number,"created_at"?: string | null,"duration_ms"?: number | null,"error_message"?: string | null,"finished_at"?: string | null,"id"?: string,"job_id"?: string,"log_output"?: string | null,"started_at"?: string | null,"status"?: Database["public"]['Enums']["bg_job_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_execution_log_job_id_fkey"
      columns: ["job_id"]
isOneToOne: false
      referencedRelation: "background_jobs"
      referencedColumns: ["id"]
    }
                  ]
                },"job_offers": {
                  Row: {
                    "candidate_feedback": string | null,"candidate_id": string | null,"company": string,"created_at": string | null,"department": string | null,"expires_at": string | null,"id": string,"interview_id": string | null,"interview_prep_tips": Json | null,"next_steps": Json | null,"offer_details": string | null,"recruiter_id": string | null,"responded_at": string | null,"role": string,"salary_range": string | null,"start_date": string | null,"status": Database["public"]['Enums']["offer_status"],"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_feedback"?: string | null,"candidate_id"?: string | null,"company"?: string,"created_at"?: string | null,"department"?: string | null,"expires_at"?: string | null,"id"?: string,"interview_id"?: string | null,"interview_prep_tips"?: Json | null,"next_steps"?: Json | null,"offer_details"?: string | null,"recruiter_id"?: string | null,"responded_at"?: string | null,"role": string,"salary_range"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["offer_status"],"updated_at"?: string | null
                  }
                  Update: {
                    "candidate_feedback"?: string | null,"candidate_id"?: string | null,"company"?: string,"created_at"?: string | null,"department"?: string | null,"expires_at"?: string | null,"id"?: string,"interview_id"?: string | null,"interview_prep_tips"?: Json | null,"next_steps"?: Json | null,"offer_details"?: string | null,"recruiter_id"?: string | null,"responded_at"?: string | null,"role"?: string,"salary_range"?: string | null,"start_date"?: string | null,"status"?: Database["public"]['Enums']["offer_status"],"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_offers_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_offers_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_offers_recruiter_id_fkey"
      columns: ["recruiter_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_postings": {
                  Row: {
                    "applications_count": number | null,"created_at": string | null,"created_by": string | null,"department": string | null,"description": string | null,"employment_type": string | null,"id": string,"is_active": boolean | null,"location": string | null,"requirements": string | null,"salary_max": number | null,"salary_min": number | null,"title": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "applications_count"?: number | null,"created_at"?: string | null,"created_by"?: string | null,"department"?: string | null,"description"?: string | null,"employment_type"?: string | null,"id"?: string,"is_active"?: boolean | null,"location"?: string | null,"requirements"?: string | null,"salary_max"?: number | null,"salary_min"?: number | null,"title": string,"updated_at"?: string | null
                  }
                  Update: {
                    "applications_count"?: number | null,"created_at"?: string | null,"created_by"?: string | null,"department"?: string | null,"description"?: string | null,"employment_type"?: string | null,"id"?: string,"is_active"?: boolean | null,"location"?: string | null,"requirements"?: string | null,"salary_max"?: number | null,"salary_min"?: number | null,"title"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_postings_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leaderboard_scores": {
                  Row: {
                    "id": string,"points": number,"rank_period": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"points"?: number,"rank_period"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "id"?: string,"points"?: number,"rank_period"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lsrw_attempts": {
                  Row: {
                    "created_at": string,"exercise_id": string,"id": string,"score": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"exercise_id": string,"id"?: string,"score"?: number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"exercise_id"?: string,"id"?: string,"score"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lsrw_attempts_exercise_id_fkey"
      columns: ["exercise_id"]
isOneToOne: false
      referencedRelation: "lsrw_exercises"
      referencedColumns: ["id"]
    }
                  ]
                },"lsrw_exercises": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"credit_cost": number,"id": string,"skill": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"credit_cost"?: number,"id"?: string,"skill": string,"title": string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"credit_cost"?: number,"id"?: string,"skill"?: string,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"mfa_sms_otps": {
                  Row: {
                    "attempts": number,"code_hash": string,"created_at": string,"expires_at": string,"phone": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"created_at"?: string,"expires_at": string,"phone": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"created_at"?: string,"expires_at"?: string,"phone"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "action_url": string | null,"created_at": string | null,"id": string,"is_read": boolean | null,"message": string,"metadata": Json | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action_url"?: string | null,"created_at"?: string | null,"id"?: string,"is_read"?: boolean | null,"message": string,"metadata"?: Json | null,"title": string,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string | null
                  }
                  Update: {
                    "action_url"?: string | null,"created_at"?: string | null,"id"?: string,"is_read"?: boolean | null,"message"?: string,"metadata"?: Json | null,"title"?: string,"type"?: Database["public"]['Enums']["notification_type"],"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"overage_alerts": {
                  Row: {
                    "alert_sent_at": string | null,"alert_type": string,"created_at": string,"credits_at_alert": number | null,"id": string,"resolved": boolean,"subscription_id": string | null,"threshold_pct": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_sent_at"?: string | null,"alert_type"?: string,"created_at"?: string,"credits_at_alert"?: number | null,"id"?: string,"resolved"?: boolean,"subscription_id"?: string | null,"threshold_pct"?: number,"user_id": string
                  }
                  Update: {
                    "alert_sent_at"?: string | null,"alert_type"?: string,"created_at"?: string,"credits_at_alert"?: number | null,"id"?: string,"resolved"?: boolean,"subscription_id"?: string | null,"threshold_pct"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "overage_alerts_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overage_alerts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_methods": {
                  Row: {
                    "bank_name": string | null,"card_brand": string | null,"created_at": string,"display_name": string,"expiry_month": number | null,"expiry_year": number | null,"id": string,"is_default": boolean,"last_four": string | null,"metadata": Json | null,"method_type": string,"razorpay_token_id": string | null,"updated_at": string,"upi_id": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_name"?: string | null,"card_brand"?: string | null,"created_at"?: string,"display_name": string,"expiry_month"?: number | null,"expiry_year"?: number | null,"id"?: string,"is_default"?: boolean,"last_four"?: string | null,"metadata"?: Json | null,"method_type"?: string,"razorpay_token_id"?: string | null,"updated_at"?: string,"upi_id"?: string | null,"user_id": string
                  }
                  Update: {
                    "bank_name"?: string | null,"card_brand"?: string | null,"created_at"?: string,"display_name"?: string,"expiry_month"?: number | null,"expiry_year"?: number | null,"id"?: string,"is_default"?: boolean,"last_four"?: string | null,"metadata"?: Json | null,"method_type"?: string,"razorpay_token_id"?: string | null,"updated_at"?: string,"upi_id"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_methods_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_retry_log": {
                  Row: {
                    "created_at": string | null,"fallback_method": string | null,"id": string,"last_error": string | null,"next_retry_at": string | null,"original_order_id": string | null,"resolved_at": string | null,"retry_attempt": number | null,"status": string | null,"subscription_id": string | null,"updated_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"fallback_method"?: string | null,"id"?: string,"last_error"?: string | null,"next_retry_at"?: string | null,"original_order_id"?: string | null,"resolved_at"?: string | null,"retry_attempt"?: number | null,"status"?: string | null,"subscription_id"?: string | null,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"fallback_method"?: string | null,"id"?: string,"last_error"?: string | null,"next_retry_at"?: string | null,"original_order_id"?: string | null,"resolved_at"?: string | null,"retry_attempt"?: number | null,"status"?: string | null,"subscription_id"?: string | null,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_retry_log_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_retry_log_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"placement_drive_candidates": {
                  Row: {
                    "candidate_email": string,"candidate_id": string | null,"candidate_name": string,"created_at": string,"drive_id": string,"id": string,"institution_candidate_id": string | null,"interview_id": string | null,"package_lpa": number | null,"stage": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_email"?: string,"candidate_id"?: string | null,"candidate_name"?: string,"created_at"?: string,"drive_id": string,"id"?: string,"institution_candidate_id"?: string | null,"interview_id"?: string | null,"package_lpa"?: number | null,"stage"?: string,"updated_at"?: string
                  }
                  Update: {
                    "candidate_email"?: string,"candidate_id"?: string | null,"candidate_name"?: string,"created_at"?: string,"drive_id"?: string,"id"?: string,"institution_candidate_id"?: string | null,"interview_id"?: string | null,"package_lpa"?: number | null,"stage"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placement_drive_candidates_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_drive_candidates_drive_id_fkey"
      columns: ["drive_id"]
isOneToOne: false
      referencedRelation: "placement_drives"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_drive_candidates_institution_candidate_id_fkey"
      columns: ["institution_candidate_id"]
isOneToOne: false
      referencedRelation: "institution_candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_drive_candidates_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    }
                  ]
                },"placement_drives": {
                  Row: {
                    "company_name": string,"created_at": string,"created_by": string | null,"drive_date": string | null,"id": string,"institution_id": string | null,"job_posting_id": string | null,"location": string | null,"notes": string | null,"package_lpa_max": number | null,"package_lpa_min": number | null,"role_title": string,"selected_count": number,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company_name": string,"created_at"?: string,"created_by"?: string | null,"drive_date"?: string | null,"id"?: string,"institution_id"?: string | null,"job_posting_id"?: string | null,"location"?: string | null,"notes"?: string | null,"package_lpa_max"?: number | null,"package_lpa_min"?: number | null,"role_title"?: string,"selected_count"?: number,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "company_name"?: string,"created_at"?: string,"created_by"?: string | null,"drive_date"?: string | null,"id"?: string,"institution_id"?: string | null,"job_posting_id"?: string | null,"location"?: string | null,"notes"?: string | null,"package_lpa_max"?: number | null,"package_lpa_min"?: number | null,"role_title"?: string,"selected_count"?: number,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "placement_drives_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_drives_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "placement_drives_job_posting_id_fkey"
      columns: ["job_posting_id"]
isOneToOne: false
      referencedRelation: "job_postings"
      referencedColumns: ["id"]
    }
                  ]
                },"pricing_tiers": {
                  Row: {
                    "badge_label": string,"billing_period": string,"cost_per_seat": number,"created_at": string,"cta_label": string,"description": string,"features": NonNullable<Json>,"id": string,"is_popular": boolean,"is_published": boolean,"name": string,"seat_maximum": number | null,"seat_minimum": number,"target_audience": string,"tier_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "badge_label"?: string,"billing_period"?: string,"cost_per_seat"?: number,"created_at"?: string,"cta_label"?: string,"description"?: string,"features"?: NonNullable<Json>,"id": string,"is_popular"?: boolean,"is_published"?: boolean,"name": string,"seat_maximum"?: number | null,"seat_minimum"?: number,"target_audience"?: string,"tier_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "badge_label"?: string,"billing_period"?: string,"cost_per_seat"?: number,"created_at"?: string,"cta_label"?: string,"description"?: string,"features"?: NonNullable<Json>,"id"?: string,"is_popular"?: boolean,"is_published"?: boolean,"name"?: string,"seat_maximum"?: number | null,"seat_minimum"?: number,"target_audience"?: string,"tier_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"proctoring_events": {
                  Row: {
                    "created_at": string,"detail": string,"event_type": string,"id": string,"interview_id": string | null,"occurred_at": string,"session_id": string,"severity": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"detail"?: string,"event_type": string,"id"?: string,"interview_id"?: string | null,"occurred_at"?: string,"session_id": string,"severity"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"detail"?: string,"event_type"?: string,"id"?: string,"interview_id"?: string | null,"occurred_at"?: string,"session_id"?: string,"severity"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "proctoring_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"question_bank_audit": {
                  Row: {
                    "action": string,"change_details": NonNullable<Json>,"created_at": string,"id": string,"ip_address": string | null,"outcome": string,"question_preview": string,"record_id": string,"table_key": string,"user_email": string,"user_id": string | null,"user_name": string,"user_role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"change_details"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"ip_address"?: string | null,"outcome"?: string,"question_preview"?: string,"record_id"?: string,"table_key": string,"user_email"?: string,"user_id"?: string | null,"user_name"?: string,"user_role"?: string
                  }
                  Update: {
                    "action"?: string,"change_details"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"ip_address"?: string | null,"outcome"?: string,"question_preview"?: string,"record_id"?: string,"table_key"?: string,"user_email"?: string,"user_id"?: string | null,"user_name"?: string,"user_role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_bank_audit_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"questions": {
                  Row: {
                    "category": Database["public"]['Enums']["question_category"],"created_at": string | null,"difficulty": Database["public"]['Enums']["question_difficulty"],"id": string,"is_active": boolean | null,"technology": string | null,"text": string,"usage_count": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: Database["public"]['Enums']["question_category"],"created_at"?: string | null,"difficulty"?: Database["public"]['Enums']["question_difficulty"],"id"?: string,"is_active"?: boolean | null,"technology"?: string | null,"text": string,"usage_count"?: number | null
                  }
                  Update: {
                    "category"?: Database["public"]['Enums']["question_category"],"created_at"?: string | null,"difficulty"?: Database["public"]['Enums']["question_difficulty"],"id"?: string,"is_active"?: boolean | null,"technology"?: string | null,"text"?: string,"usage_count"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"recruiter_availability": {
                  Row: {
                    "created_at": string | null,"duration_minutes": number,"end_time": string,"id": string,"notes": string | null,"recruiter_id": string,"slot_date": string,"start_time": string,"status": Database["public"]['Enums']["slot_status"],"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"duration_minutes"?: number,"end_time": string,"id"?: string,"notes"?: string | null,"recruiter_id": string,"slot_date": string,"start_time": string,"status"?: Database["public"]['Enums']["slot_status"],"updated_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"duration_minutes"?: number,"end_time"?: string,"id"?: string,"notes"?: string | null,"recruiter_id"?: string,"slot_date"?: string,"start_time"?: string,"status"?: Database["public"]['Enums']["slot_status"],"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recruiter_availability_recruiter_id_fkey"
      columns: ["recruiter_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recruiter_calendly_settings": {
                  Row: {
                    "created_at": string,"default_event_url": string | null,"recruiter_id": string,"scheduling_url": string,"updated_at": string,"user_uri": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"default_event_url"?: string | null,"recruiter_id": string,"scheduling_url": string,"updated_at"?: string,"user_uri"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"default_event_url"?: string | null,"recruiter_id"?: string,"scheduling_url"?: string,"updated_at"?: string,"user_uri"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recruiter_calendly_settings_recruiter_id_fkey"
      columns: ["recruiter_id"]
isOneToOne: true
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recruiter_candidate_meta": {
                  Row: {
                    "candidate_id": string,"created_at": string,"id": string,"recruiter_id": string,"saved": boolean,"tags": (string)[],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id": string,"created_at"?: string,"id"?: string,"recruiter_id": string,"saved"?: boolean,"tags"?: (string)[],"updated_at"?: string
                  }
                  Update: {
                    "candidate_id"?: string,"created_at"?: string,"id"?: string,"recruiter_id"?: string,"saved"?: boolean,"tags"?: (string)[],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "recruiter_candidate_meta_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    }
                  ]
                },"recruiter_feedback": {
                  Row: {
                    "candidate_id": string | null,"content_encrypted": boolean | null,"created_at": string | null,"gaps": string,"id": string,"interview_id": string | null,"is_confidential": boolean | null,"overall_recommendation": string | null,"recommendation_notes": string,"recruiter_id": string | null,"strengths": string,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id"?: string | null,"content_encrypted"?: boolean | null,"created_at"?: string | null,"gaps"?: string,"id"?: string,"interview_id"?: string | null,"is_confidential"?: boolean | null,"overall_recommendation"?: string | null,"recommendation_notes"?: string,"recruiter_id"?: string | null,"strengths"?: string,"updated_at"?: string | null
                  }
                  Update: {
                    "candidate_id"?: string | null,"content_encrypted"?: boolean | null,"created_at"?: string | null,"gaps"?: string,"id"?: string,"interview_id"?: string | null,"is_confidential"?: boolean | null,"overall_recommendation"?: string | null,"recommendation_notes"?: string,"recruiter_id"?: string | null,"strengths"?: string,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recruiter_feedback_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recruiter_feedback_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recruiter_feedback_recruiter_id_fkey"
      columns: ["recruiter_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"recruiter_structured_feedback": {
                  Row: {
                    "candidate_id": string | null,"competency_ratings": NonNullable<Json>,"created_at": string | null,"decision": string | null,"email_body": string | null,"email_sent": boolean | null,"email_subject": string | null,"id": string,"improvement_areas": string | null,"interview_id": string | null,"overall_notes": string,"recruiter_id": string | null,"strengths": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "candidate_id"?: string | null,"competency_ratings"?: NonNullable<Json>,"created_at"?: string | null,"decision"?: string | null,"email_body"?: string | null,"email_sent"?: boolean | null,"email_subject"?: string | null,"id"?: string,"improvement_areas"?: string | null,"interview_id"?: string | null,"overall_notes"?: string,"recruiter_id"?: string | null,"strengths"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "candidate_id"?: string | null,"competency_ratings"?: NonNullable<Json>,"created_at"?: string | null,"decision"?: string | null,"email_body"?: string | null,"email_sent"?: boolean | null,"email_subject"?: string | null,"id"?: string,"improvement_areas"?: string | null,"interview_id"?: string | null,"overall_notes"?: string,"recruiter_id"?: string | null,"strengths"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "recruiter_structured_feedback_candidate_id_fkey"
      columns: ["candidate_id"]
isOneToOne: false
      referencedRelation: "candidates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "recruiter_structured_feedback_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    }
                  ]
                },"referrals": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"id": string,"invitee_email": string,"referrer_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"invitee_email": string,"referrer_id": string,"status"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"invitee_email"?: string,"referrer_id"?: string,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"report_definitions": {
                  Row: {
                    "config": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "config"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "report_definitions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"responses": {
                  Row: {
                    "answer_text": string | null,"answer_type": string,"audio_url": string | null,"content_encrypted": boolean | null,"created_at": string | null,"id": string,"interview_id": string,"question_id": string,"submitted_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer_text"?: string | null,"answer_type"?: string,"audio_url"?: string | null,"content_encrypted"?: boolean | null,"created_at"?: string | null,"id"?: string,"interview_id": string,"question_id": string,"submitted_at"?: string | null
                  }
                  Update: {
                    "answer_text"?: string | null,"answer_type"?: string,"audio_url"?: string | null,"content_encrypted"?: boolean | null,"created_at"?: string | null,"id"?: string,"interview_id"?: string,"question_id"?: string,"submitted_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "responses_interview_id_fkey"
      columns: ["interview_id"]
isOneToOne: false
      referencedRelation: "interviews"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "responses_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"rls_audit_events": {
                  Row: {
                    "created_at": string,"details": Json | null,"event_type": string,"id": string,"ip_address": string | null,"operation": string,"policy_name": string | null,"query_snippet": string | null,"resolved": boolean,"resolved_at": string | null,"resolved_by": string | null,"resource_id": string | null,"risk_level": string,"table_name": string,"user_agent": string | null,"user_email": string | null,"user_id": string | null,"user_role": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"details"?: Json | null,"event_type": string,"id"?: string,"ip_address"?: string | null,"operation": string,"policy_name"?: string | null,"query_snippet"?: string | null,"resolved"?: boolean,"resolved_at"?: string | null,"resolved_by"?: string | null,"resource_id"?: string | null,"risk_level"?: string,"table_name": string,"user_agent"?: string | null,"user_email"?: string | null,"user_id"?: string | null,"user_role"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"details"?: Json | null,"event_type"?: string,"id"?: string,"ip_address"?: string | null,"operation"?: string,"policy_name"?: string | null,"query_snippet"?: string | null,"resolved"?: boolean,"resolved_at"?: string | null,"resolved_by"?: string | null,"resource_id"?: string | null,"risk_level"?: string,"table_name"?: string,"user_agent"?: string | null,"user_email"?: string | null,"user_id"?: string | null,"user_role"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"role_benchmarks": {
                  Row: {
                    "avg_score_benchmark": number | null,"communication_benchmark": number | null,"created_at": string | null,"id": string,"problem_solving_benchmark": number | null,"role_alignment_benchmark": number | null,"role_name": string,"system_design_benchmark": number | null,"technical_depth_benchmark": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avg_score_benchmark"?: number | null,"communication_benchmark"?: number | null,"created_at"?: string | null,"id"?: string,"problem_solving_benchmark"?: number | null,"role_alignment_benchmark"?: number | null,"role_name": string,"system_design_benchmark"?: number | null,"technical_depth_benchmark"?: number | null
                  }
                  Update: {
                    "avg_score_benchmark"?: number | null,"communication_benchmark"?: number | null,"created_at"?: string | null,"id"?: string,"problem_solving_benchmark"?: number | null,"role_alignment_benchmark"?: number | null,"role_name"?: string,"system_design_benchmark"?: number | null,"technical_depth_benchmark"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"seat_transactions": {
                  Row: {
                    "amount_paise": number,"created_at": string,"id": string,"institution_id": string,"notes": string | null,"offline_reference": string | null,"payment_method": string,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"razorpay_signature": string | null,"seats_requested": number,"status": string,"updated_at": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_paise": number,"created_at"?: string,"id"?: string,"institution_id": string,"notes"?: string | null,"offline_reference"?: string | null,"payment_method"?: string,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"razorpay_signature"?: string | null,"seats_requested": number,"status"?: string,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "amount_paise"?: number,"created_at"?: string,"id"?: string,"institution_id"?: string,"notes"?: string | null,"offline_reference"?: string | null,"payment_method"?: string,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"razorpay_signature"?: string | null,"seats_requested"?: number,"status"?: string,"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "seat_transactions_institution_id_fkey"
      columns: ["institution_id"]
isOneToOne: false
      referencedRelation: "institutions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "seat_transactions_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"security_events": {
                  Row: {
                    "created_at": string | null,"description": string | null,"details": Json | null,"event_type": string,"id": string,"ip_address": string | null,"resolved": boolean | null,"resolved_at": string | null,"resolved_by": string | null,"severity": string,"user_email": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"description"?: string | null,"details"?: Json | null,"event_type": string,"id"?: string,"ip_address"?: string | null,"resolved"?: boolean | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"severity"?: string,"user_email"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string | null,"description"?: string | null,"details"?: Json | null,"event_type"?: string,"id"?: string,"ip_address"?: string | null,"resolved"?: boolean | null,"resolved_at"?: string | null,"resolved_by"?: string | null,"severity"?: string,"user_email"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "security_events_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "security_events_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"security_rate_limits": {
                  Row: {
                    "blocked_until": string | null,"count": number,"key": string,"reset_at": string,"updated_at": string,"violations": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_until"?: string | null,"count"?: number,"key": string,"reset_at": string,"updated_at"?: string,"violations"?: number
                  }
                  Update: {
                    "blocked_until"?: string | null,"count"?: number,"key"?: string,"reset_at"?: string,"updated_at"?: string,"violations"?: number
                  }
                  Relationships: [
                    
                  ]
                },"security_token_buckets": {
                  Row: {
                    "blocked_count": number,"key": string,"last_refill": string,"tokens": number
                  }
                  ComputedFields: never
                  Insert: {
                    "blocked_count"?: number,"key": string,"last_refill": string,"tokens": number
                  }
                  Update: {
                    "blocked_count"?: number,"key"?: string,"last_refill"?: string,"tokens"?: number
                  }
                  Relationships: [
                    
                  ]
                },"skills_nodes": {
                  Row: {
                    "created_at": string,"description": string,"id": string,"name": string,"parent_id": string | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name": string,"parent_id"?: string | null,"sort_order"?: number
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"id"?: string,"name"?: string,"parent_id"?: string | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "skills_nodes_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "skills_nodes"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_email_alerts": {
                  Row: {
                    "alert_type": string,"id": string,"metadata": Json | null,"sent_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alert_type": string,"id"?: string,"metadata"?: Json | null,"sent_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "alert_type"?: string,"id"?: string,"metadata"?: Json | null,"sent_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscription_email_alerts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscription_pauses": {
                  Row: {
                    "admin_note": string | null,"created_at": string | null,"id": string,"initiated_by": string | null,"pause_months": number,"pause_reason": string | null,"paused_at": string,"resume_at": string,"resumed_at": string | null,"status": Database["public"]['Enums']["pause_status"] | null,"subscription_id": string | null,"updated_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_note"?: string | null,"created_at"?: string | null,"id"?: string,"initiated_by"?: string | null,"pause_months": number,"pause_reason"?: string | null,"paused_at"?: string,"resume_at": string,"resumed_at"?: string | null,"status"?: Database["public"]['Enums']["pause_status"] | null,"subscription_id"?: string | null,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "admin_note"?: string | null,"created_at"?: string | null,"id"?: string,"initiated_by"?: string | null,"pause_months"?: number,"pause_reason"?: string | null,"paused_at"?: string,"resume_at"?: string,"resumed_at"?: string | null,"status"?: Database["public"]['Enums']["pause_status"] | null,"subscription_id"?: string | null,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscription_pauses_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscription_pauses_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "billing_cycle": Database["public"]['Enums']["billing_cycle"],"cancel_at_period_end": boolean,"cancelled_at": string | null,"created_at": string,"credits_remaining": number,"credits_total": number,"credits_used": number,"current_period_end": string,"current_period_start": string,"data_retain_until": string | null,"downgrade_at": string | null,"downgrade_to_plan": string | null,"id": string,"metadata": Json | null,"overage_rate_paise": number,"plan_id": string,"plan_name": string,"price_inr": number,"razorpay_order_id": string | null,"razorpay_payment_id": string | null,"razorpay_subscription_id": string | null,"renewal_date": string,"status": Database["public"]['Enums']["subscription_status"],"tenant_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "billing_cycle"?: Database["public"]['Enums']["billing_cycle"],"cancel_at_period_end"?: boolean,"cancelled_at"?: string | null,"created_at"?: string,"credits_remaining"?: number,"credits_total"?: number,"credits_used"?: number,"current_period_end"?: string,"current_period_start"?: string,"data_retain_until"?: string | null,"downgrade_at"?: string | null,"downgrade_to_plan"?: string | null,"id"?: string,"metadata"?: Json | null,"overage_rate_paise"?: number,"plan_id"?: string,"plan_name"?: string,"price_inr"?: number,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"razorpay_subscription_id"?: string | null,"renewal_date"?: string,"status"?: Database["public"]['Enums']["subscription_status"],"tenant_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "billing_cycle"?: Database["public"]['Enums']["billing_cycle"],"cancel_at_period_end"?: boolean,"cancelled_at"?: string | null,"created_at"?: string,"credits_remaining"?: number,"credits_total"?: number,"credits_used"?: number,"current_period_end"?: string,"current_period_start"?: string,"data_retain_until"?: string | null,"downgrade_at"?: string | null,"downgrade_to_plan"?: string | null,"id"?: string,"metadata"?: Json | null,"overage_rate_paise"?: number,"plan_id"?: string,"plan_name"?: string,"price_inr"?: number,"razorpay_order_id"?: string | null,"razorpay_payment_id"?: string | null,"razorpay_subscription_id"?: string | null,"renewal_date"?: string,"status"?: Database["public"]['Enums']["subscription_status"],"tenant_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"support_ticket_comments": {
                  Row: {
                    "author_id": string | null,"content": string,"created_at": string | null,"id": string,"is_internal": boolean | null,"is_staff_reply": boolean | null,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"content": string,"created_at"?: string | null,"id"?: string,"is_internal"?: boolean | null,"is_staff_reply"?: boolean | null,"ticket_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"content"?: string,"created_at"?: string | null,"id"?: string,"is_internal"?: boolean | null,"is_staff_reply"?: boolean | null,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_ticket_comments_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_ticket_comments_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "support_tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"support_tickets": {
                  Row: {
                    "assigned_to": string | null,"category": Database["public"]['Enums']["ticket_category"] | null,"closed_at": string | null,"created_at": string | null,"description": string,"first_response_at": string | null,"id": string,"metadata": Json | null,"priority": Database["public"]['Enums']["ticket_priority"] | null,"resolution_notes": string | null,"resolved_at": string | null,"status": Database["public"]['Enums']["ticket_status"] | null,"subject": string,"ticket_number": string,"updated_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"] | null,"closed_at"?: string | null,"created_at"?: string | null,"description": string,"first_response_at"?: string | null,"id"?: string,"metadata"?: Json | null,"priority"?: Database["public"]['Enums']["ticket_priority"] | null,"resolution_notes"?: string | null,"resolved_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"] | null,"subject": string,"ticket_number": string,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "assigned_to"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"] | null,"closed_at"?: string | null,"created_at"?: string | null,"description"?: string,"first_response_at"?: string | null,"id"?: string,"metadata"?: Json | null,"priority"?: Database["public"]['Enums']["ticket_priority"] | null,"resolution_notes"?: string | null,"resolved_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"] | null,"subject"?: string,"ticket_number"?: string,"updated_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_tickets_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_profiles": {
                  Row: {
                    "avatar_initials": string | null,"company_name": string | null,"created_at": string | null,"email": string,"failed_login_count": number | null,"full_name": string,"id": string,"last_login_at": string | null,"last_login_ip": string | null,"locked_until": string | null,"mfa_enabled": boolean | null,"mfa_enrolled_at": string | null,"phone_number": string | null,"role": string,"sms_otp_enabled": boolean | null,"subscription_plan": string,"tenant_id": string | null,"timezone": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_initials"?: string | null,"company_name"?: string | null,"created_at"?: string | null,"email": string,"failed_login_count"?: number | null,"full_name"?: string,"id": string,"last_login_at"?: string | null,"last_login_ip"?: string | null,"locked_until"?: string | null,"mfa_enabled"?: boolean | null,"mfa_enrolled_at"?: string | null,"phone_number"?: string | null,"role"?: string,"sms_otp_enabled"?: boolean | null,"subscription_plan"?: string,"tenant_id"?: string | null,"timezone"?: string | null,"updated_at"?: string | null
                  }
                  Update: {
                    "avatar_initials"?: string | null,"company_name"?: string | null,"created_at"?: string | null,"email"?: string,"failed_login_count"?: number | null,"full_name"?: string,"id"?: string,"last_login_at"?: string | null,"last_login_ip"?: string | null,"locked_until"?: string | null,"mfa_enabled"?: boolean | null,"mfa_enrolled_at"?: string | null,"phone_number"?: string | null,"role"?: string,"sms_otp_enabled"?: boolean | null,"subscription_plan"?: string,"tenant_id"?: string | null,"timezone"?: string | null,"updated_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"user_sessions": {
                  Row: {
                    "created_at": string,"id": string,"ip_address": string | null,"last_active": string,"user_agent": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"ip_address"?: string | null,"last_active"?: string,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"ip_address"?: string | null,"last_active"?: string,"user_agent"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "failed_logins_summary": {
                  Row: {
                    "attempt_count": number | null,"is_locked": boolean | null,"last_attempt": string | null,"last_ip": string | null,"user_email": string | null,"user_role": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"hourly_threat_counts": {
                  Row: {
                    "blocked_count": number | null,"event_count": number | null,"failure_count": number | null,"hour_bucket": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"inbox_messages": {
                  Row: {
                    "action_url": string | null,"category": string | null,"created_at": string | null,"id": string,"is_read": boolean | null,"message": string,"metadata": Json | null,"title": string,"type": Database["public"]['Enums']["notification_type"],"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                           "action_url"?: string | null,"category"?: never,"created_at"?: string | null,"id"?: string | null,"is_read"?: boolean | null,"message"?: string | null,"metadata"?: Json | null,"title"?: string | null,"type"?: Database["public"]['Enums']["notification_type"] | null,"user_id"?: string | null
                         }
                        Update: {
                           "action_url"?: string | null,"category"?: never,"created_at"?: string | null,"id"?: string | null,"is_read"?: boolean | null,"message"?: string | null,"metadata"?: Json | null,"title"?: string | null,"type"?: Database["public"]['Enums']["notification_type"] | null,"user_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "user_profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "cancel_subscription":
{ Args: { "p_immediate"?: boolean,"p_user_id": string }; Returns: Json
                           },
"consume_credits":
{ Args: { "p_action_type": string,"p_credits": number,"p_feature": string,"p_reference_id"?: string,"p_reference_type"?: string,"p_user_id": string }; Returns: Json
                           },
"generate_invoice_number":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"generate_ticket_number":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_my_role":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"get_my_role_from_auth":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"increment_institution_seats":
{ Args: { "p_institution_id": string,"p_seats": number }; Returns: undefined
                           },
"increment_job_applications":
{ Args: { "p_job_id": string }; Returns: number
                           },
"is_admin_role":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_super_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"process_downgrade":
{ Args: { "p_new_credits": number,"p_new_overage_rate": number,"p_new_plan_id": string,"p_new_plan_name": string,"p_new_price": number,"p_user_id": string }; Returns: Json
                           },
"process_subscription_renewal":
{ Args: { "p_subscription_id": string }; Returns: Json
                           },
"rate_limit_hit":
{ Args: { "p_key": string,"p_limit": number,"p_window_secs": number }; Returns: Json
                           },
"token_bucket_consume":
{ Args: { "p_capacity": number,"p_cost"?: number,"p_key": string,"p_refill_rate": number }; Returns: Json
                           }
          }
          Enums: {
            "bg_job_status": "pending"|"running"|"completed"|"failed"|"cancelled"|"retrying","bg_job_type": "ai_evaluation"|"bulk_export"|"report_generation"|"renewal_reminder"|"overage_check"|"payment_retry","billing_cycle": "monthly"|"annual","competency_level": "Excellent"|"Good"|"Satisfactory"|"Needs Improvement","credit_adjustment_status": "pending"|"applied"|"failed"|"rolled_back","credit_adjustment_type": "grant"|"revoke"|"adjust","interview_status": "scheduled"|"in_progress"|"completed"|"evaluated"|"archived","interview_type": "technical"|"behavioral"|"mixed","invoice_status": "draft"|"open"|"paid"|"void"|"uncollectible","invoice_type": "subscription"|"overage"|"topup"|"prorated_refund","notification_type": "score_ready"|"offer_received"|"booking_confirmed"|"interview_scheduled"|"interview_completed"|"offer_accepted"|"offer_declined"|"system"|"assessment_assigned"|"shortlisted"|"task_due"|"seat_purchase"|"interview_reminder","offer_status": "pending"|"accepted"|"declined"|"expired","pause_status": "active"|"resumed"|"expired"|"cancelled","question_category": "Technical"|"Behavioral"|"Architecture"|"Problem Solving"|"Experience"|"Role Specific"|"HR"|"Managerial"|"Situational","question_difficulty": "Easy"|"Medium"|"Hard","recommendation_type": "strong_yes"|"yes"|"maybe"|"no","slot_status": "available"|"booked"|"cancelled","subscription_status": "trialing"|"active"|"past_due"|"cancelled"|"paused"|"downgrading","ticket_category": "billing"|"technical"|"account"|"feature_request"|"payment"|"subscription"|"other","ticket_priority": "low"|"medium"|"high"|"critical","ticket_status": "open"|"in_progress"|"resolved"|"closed"|"escalated"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "bg_job_status": ["pending", "running", "completed", "failed", "cancelled", "retrying"],"bg_job_type": ["ai_evaluation", "bulk_export", "report_generation", "renewal_reminder", "overage_check", "payment_retry"],"billing_cycle": ["monthly", "annual"],"competency_level": ["Excellent", "Good", "Satisfactory", "Needs Improvement"],"credit_adjustment_status": ["pending", "applied", "failed", "rolled_back"],"credit_adjustment_type": ["grant", "revoke", "adjust"],"interview_status": ["scheduled", "in_progress", "completed", "evaluated", "archived"],"interview_type": ["technical", "behavioral", "mixed"],"invoice_status": ["draft", "open", "paid", "void", "uncollectible"],"invoice_type": ["subscription", "overage", "topup", "prorated_refund"],"notification_type": ["score_ready", "offer_received", "booking_confirmed", "interview_scheduled", "interview_completed", "offer_accepted", "offer_declined", "system", "assessment_assigned", "shortlisted", "task_due", "seat_purchase", "interview_reminder"],"offer_status": ["pending", "accepted", "declined", "expired"],"pause_status": ["active", "resumed", "expired", "cancelled"],"question_category": ["Technical", "Behavioral", "Architecture", "Problem Solving", "Experience", "Role Specific", "HR", "Managerial", "Situational"],"question_difficulty": ["Easy", "Medium", "Hard"],"recommendation_type": ["strong_yes", "yes", "maybe", "no"],"slot_status": ["available", "booked", "cancelled"],"subscription_status": ["trialing", "active", "past_due", "cancelled", "paused", "downgrading"],"ticket_category": ["billing", "technical", "account", "feature_request", "payment", "subscription", "other"],"ticket_priority": ["low", "medium", "high", "critical"],"ticket_status": ["open", "in_progress", "resolved", "closed", "escalated"]
          }
        }
} as const
