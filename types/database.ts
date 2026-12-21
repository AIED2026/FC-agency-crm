// Generated from supabase/migrations. Regenerate against your project with:
//   npx supabase gen types typescript --project-id <project-ref> --schema public > types/database.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      activity_events: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string | null;
          actor_id: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          old_values: Json | null;
          new_values: Json | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id?: string | null;
          actor_id?: string | null;
          entity_type: string;
          entity_id: string;
          action: string;
          old_values?: Json | null;
          new_values?: Json | null;
          metadata?: Json;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string | null;
          actor_id?: string | null;
          entity_type?: string;
          entity_id?: string;
          action?: string;
          old_values?: Json | null;
          new_values?: Json | null;
          metadata?: Json;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "activity_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_events_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "activity_events_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_accounts: {
        Row: {
          id: string;
          organization_id: string;
          integration_id: string;
          provider: Database["public"]["Enums"]["ad_provider"];
          external_account_id: string;
          account_name: string | null;
          currency: string | null;
          timezone: string | null;
          account_status: string | null;
          metadata: Json;
          last_synced_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          integration_id: string;
          provider: Database["public"]["Enums"]["ad_provider"];
          external_account_id: string;
          account_name?: string | null;
          currency?: string | null;
          timezone?: string | null;
          account_status?: string | null;
          metadata?: Json;
          last_synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          integration_id?: string;
          provider?: Database["public"]["Enums"]["ad_provider"];
          external_account_id?: string;
          account_name?: string | null;
          currency?: string | null;
          timezone?: string | null;
          account_status?: string | null;
          metadata?: Json;
          last_synced_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "ad_accounts_integration_id_organization_id_fkey";
            columns: ["integration_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "integrations";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      ad_objects: {
        Row: {
          id: string;
          organization_id: string;
          ad_account_id: string;
          parent_id: string | null;
          object_type: string;
          external_object_id: string;
          name: string | null;
          status: string | null;
          objective: string | null;
          metadata: Json;
          last_synced_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          ad_account_id: string;
          parent_id?: string | null;
          object_type: string;
          external_object_id: string;
          name?: string | null;
          status?: string | null;
          objective?: string | null;
          metadata?: Json;
          last_synced_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          ad_account_id?: string;
          parent_id?: string | null;
          object_type?: string;
          external_object_id?: string;
          name?: string | null;
          status?: string | null;
          objective?: string | null;
          metadata?: Json;
          last_synced_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ad_objects_ad_account_id_organization_id_fkey";
            columns: ["ad_account_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "ad_accounts";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "ad_objects_parent_id_fkey";
            columns: ["parent_id"];
            isOneToOne: false;
            referencedRelation: "ad_objects";
            referencedColumns: ["id"];
          },
        ];
      };
      ad_sync_runs: {
        Row: {
          id: string;
          organization_id: string;
          integration_id: string;
          trigger: string;
          status: string;
          accounts_synced: number;
          rows_upserted: number;
          error: string | null;
          triggered_by: string | null;
          started_at: string;
          finished_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          integration_id: string;
          trigger: string;
          status?: string;
          accounts_synced?: number;
          rows_upserted?: number;
          error?: string | null;
          triggered_by?: string | null;
          started_at?: string;
          finished_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          integration_id?: string;
          trigger?: string;
          status?: string;
          accounts_synced?: number;
          rows_upserted?: number;
          error?: string | null;
          triggered_by?: string | null;
          started_at?: string;
          finished_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "ad_sync_runs_integration_id_organization_id_fkey";
            columns: ["integration_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "integrations";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "ad_sync_runs_triggered_by_fkey";
            columns: ["triggered_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attachments: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          entity_type: string;
          entity_id: string;
          file_name: string;
          storage_path: string;
          mime_type: string | null;
          file_size: number | null;
          uploaded_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          entity_type: string;
          entity_id: string;
          file_name: string;
          storage_path: string;
          mime_type?: string | null;
          file_size?: number | null;
          uploaded_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          entity_type?: string;
          entity_id?: string;
          file_name?: string;
          storage_path?: string;
          mime_type?: string | null;
          file_size?: number | null;
          uploaded_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attachments_project_id_organization_id_fkey";
            columns: ["project_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "attachments_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      clients: {
        Row: {
          id: string;
          organization_id: string;
          client_name: string;
          client_code: string | null;
          industry: string | null;
          website: string | null;
          contact_name: string | null;
          contact_email: string | null;
          contact_phone: string | null;
          account_manager_id: string | null;
          status: Database["public"]["Enums"]["client_status"];
          notes: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_name: string;
          client_code?: string | null;
          industry?: string | null;
          website?: string | null;
          contact_name?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          account_manager_id?: string | null;
          status?: Database["public"]["Enums"]["client_status"];
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_name?: string;
          client_code?: string | null;
          industry?: string | null;
          website?: string | null;
          contact_name?: string | null;
          contact_email?: string | null;
          contact_phone?: string | null;
          account_manager_id?: string | null;
          status?: Database["public"]["Enums"]["client_status"];
          notes?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clients_account_manager_id_fkey";
            columns: ["account_manager_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clients_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "clients_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      daily_ad_metrics: {
        Row: {
          id: string;
          organization_id: string;
          ad_account_id: string;
          ad_object_id: string | null;
          metric_date: string;
          entity_level: string;
          impressions: number;
          reach: number | null;
          clicks: number;
          spend: number;
          conversions: number;
          conversion_value: number;
          currency: string | null;
          raw_metrics: Json;
          synced_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          ad_account_id: string;
          ad_object_id?: string | null;
          metric_date: string;
          entity_level: string;
          impressions?: number;
          reach?: number | null;
          clicks?: number;
          spend?: number;
          conversions?: number;
          conversion_value?: number;
          currency?: string | null;
          raw_metrics?: Json;
          synced_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          ad_account_id?: string;
          ad_object_id?: string | null;
          metric_date?: string;
          entity_level?: string;
          impressions?: number;
          reach?: number | null;
          clicks?: number;
          spend?: number;
          conversions?: number;
          conversion_value?: number;
          currency?: string | null;
          raw_metrics?: Json;
          synced_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "daily_ad_metrics_ad_account_id_organization_id_fkey";
            columns: ["ad_account_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "ad_accounts";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "daily_ad_metrics_ad_object_id_fkey";
            columns: ["ad_object_id"];
            isOneToOne: false;
            referencedRelation: "ad_objects";
            referencedColumns: ["id"];
          },
        ];
      };
      integrations: {
        Row: {
          id: string;
          organization_id: string;
          provider: Database["public"]["Enums"]["integration_provider"];
          display_name: string;
          external_business_id: string | null;
          connection_status: Database["public"]["Enums"]["connection_status"];
          secret_ref: string | null;
          scopes: Json;
          connected_by: string | null;
          expires_at: string | null;
          last_verified_at: string | null;
          last_error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          provider: Database["public"]["Enums"]["integration_provider"];
          display_name: string;
          external_business_id?: string | null;
          connection_status?: Database["public"]["Enums"]["connection_status"];
          secret_ref?: string | null;
          scopes?: Json;
          connected_by?: string | null;
          expires_at?: string | null;
          last_verified_at?: string | null;
          last_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          provider?: Database["public"]["Enums"]["integration_provider"];
          display_name?: string;
          external_business_id?: string | null;
          connection_status?: Database["public"]["Enums"]["connection_status"];
          secret_ref?: string | null;
          scopes?: Json;
          connected_by?: string | null;
          expires_at?: string | null;
          last_verified_at?: string | null;
          last_error?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "integrations_connected_by_fkey";
            columns: ["connected_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "integrations_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_deliveries: {
        Row: {
          id: string;
          notification_id: string;
          organization_id: string;
          user_id: string;
          channel: Database["public"]["Enums"]["notification_channel"];
          status: Database["public"]["Enums"]["delivery_status"];
          attempts: number;
          next_attempt_at: string;
          locked_at: string | null;
          last_error: string | null;
          provider_message_id: string | null;
          sent_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          notification_id: string;
          organization_id: string;
          user_id: string;
          channel: Database["public"]["Enums"]["notification_channel"];
          status?: Database["public"]["Enums"]["delivery_status"];
          attempts?: number;
          next_attempt_at?: string;
          locked_at?: string | null;
          last_error?: string | null;
          provider_message_id?: string | null;
          sent_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          notification_id?: string;
          organization_id?: string;
          user_id?: string;
          channel?: Database["public"]["Enums"]["notification_channel"];
          status?: Database["public"]["Enums"]["delivery_status"];
          attempts?: number;
          next_attempt_at?: string;
          locked_at?: string | null;
          last_error?: string | null;
          provider_message_id?: string | null;
          sent_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_deliveries_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_deliveries_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          user_id: string;
          type: string;
          in_app: boolean;
          email: boolean;
          whatsapp: boolean;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          type: string;
          in_app?: boolean;
          email?: boolean;
          whatsapp?: boolean;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          type?: string;
          in_app?: boolean;
          email?: boolean;
          whatsapp?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          project_id: string | null;
          actor_id: string | null;
          type: string;
          title: string;
          body: string | null;
          link: string | null;
          entity_type: string | null;
          entity_id: string | null;
          dedupe_key: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          project_id?: string | null;
          actor_id?: string | null;
          type: string;
          title: string;
          body?: string | null;
          link?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          dedupe_key?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          project_id?: string | null;
          actor_id?: string | null;
          type?: string;
          title?: string;
          body?: string | null;
          link?: string | null;
          entity_type?: string | null;
          entity_id?: string | null;
          dedupe_key?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organization_members: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["org_role"];
          status: Database["public"]["Enums"]["member_status"];
          invited_by: string | null;
          joined_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["org_role"];
          status?: Database["public"]["Enums"]["member_status"];
          invited_by?: string | null;
          joined_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["org_role"];
          status?: Database["public"]["Enums"]["member_status"];
          invited_by?: string | null;
          joined_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "organization_members_invited_by_fkey";
            columns: ["invited_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "organization_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          logo_url: string | null;
          timezone: string;
          currency: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          logo_url?: string | null;
          timezone?: string;
          currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          slug?: string;
          logo_url?: string | null;
          timezone?: string;
          currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          full_name: string;
          email: string;
          job_title: string | null;
          avatar_url: string | null;
          phone_e164: string | null;
          whatsapp_opt_in_at: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string;
          email: string;
          job_title?: string | null;
          avatar_url?: string | null;
          phone_e164?: string | null;
          whatsapp_opt_in_at?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string;
          email?: string;
          job_title?: string | null;
          avatar_url?: string | null;
          phone_e164?: string | null;
          whatsapp_opt_in_at?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_ad_accounts: {
        Row: {
          id: string;
          project_id: string;
          ad_account_id: string;
          mapped_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          ad_account_id: string;
          mapped_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          ad_account_id?: string;
          mapped_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_ad_accounts_ad_account_id_fkey";
            columns: ["ad_account_id"];
            isOneToOne: false;
            referencedRelation: "ad_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_ad_accounts_mapped_by_fkey";
            columns: ["mapped_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_ad_accounts_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      project_members: {
        Row: {
          id: string;
          project_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["project_role"];
          can_view_ads: boolean;
          can_export_ads: boolean;
          added_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["project_role"];
          can_view_ads?: boolean;
          can_export_ads?: boolean;
          added_by?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string;
          user_id?: string;
          role?: Database["public"]["Enums"]["project_role"];
          can_view_ads?: boolean;
          can_export_ads?: boolean;
          added_by?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_members_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      project_milestones: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          title: string;
          description: string | null;
          due_date: string | null;
          status: Database["public"]["Enums"]["milestone_status"];
          completed_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          title: string;
          description?: string | null;
          due_date?: string | null;
          status?: Database["public"]["Enums"]["milestone_status"];
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          title?: string;
          description?: string | null;
          due_date?: string | null;
          status?: Database["public"]["Enums"]["milestone_status"];
          completed_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_milestones_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_milestones_project_id_organization_id_fkey";
            columns: ["project_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "organization_id"];
          },
        ];
      };
      projects: {
        Row: {
          id: string;
          organization_id: string;
          client_id: string;
          project_name: string;
          project_code: string | null;
          description: string | null;
          service_type: string;
          start_date: string | null;
          deadline: string | null;
          priority: Database["public"]["Enums"]["priority_level"];
          status: Database["public"]["Enums"]["project_status"];
          project_manager_id: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          archived_at: string | null;
        };
        Insert: {
          id?: string;
          organization_id: string;
          client_id: string;
          project_name: string;
          project_code?: string | null;
          description?: string | null;
          service_type?: string;
          start_date?: string | null;
          deadline?: string | null;
          priority?: Database["public"]["Enums"]["priority_level"];
          status?: Database["public"]["Enums"]["project_status"];
          project_manager_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          archived_at?: string | null;
        };
        Update: {
          id?: string;
          organization_id?: string;
          client_id?: string;
          project_name?: string;
          project_code?: string | null;
          description?: string | null;
          service_type?: string;
          start_date?: string | null;
          deadline?: string | null;
          priority?: Database["public"]["Enums"]["priority_level"];
          status?: Database["public"]["Enums"]["project_status"];
          project_manager_id?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
          archived_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "projects_client_id_organization_id_fkey";
            columns: ["client_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "projects_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_organization_id_fkey";
            columns: ["organization_id"];
            isOneToOne: false;
            referencedRelation: "organizations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_project_manager_id_fkey";
            columns: ["project_manager_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      task_checklist_items: {
        Row: {
          id: string;
          task_id: string;
          title: string;
          is_completed: boolean;
          position: number;
          completed_by: string | null;
          completed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          title: string;
          is_completed?: boolean;
          position?: number;
          completed_by?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          title?: string;
          is_completed?: boolean;
          position?: number;
          completed_by?: string | null;
          completed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_checklist_items_completed_by_fkey";
            columns: ["completed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_checklist_items_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      task_comments: {
        Row: {
          id: string;
          task_id: string;
          user_id: string | null;
          comment: string;
          parent_comment_id: string | null;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
        };
        Insert: {
          id?: string;
          task_id: string;
          user_id?: string | null;
          comment: string;
          parent_comment_id?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Update: {
          id?: string;
          task_id?: string;
          user_id?: string | null;
          comment?: string;
          parent_comment_id?: string | null;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "task_comments_parent_comment_id_fkey";
            columns: ["parent_comment_id"];
            isOneToOne: false;
            referencedRelation: "task_comments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_comments_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_comments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      task_reviews: {
        Row: {
          id: string;
          task_id: string;
          reviewer_id: string | null;
          status: Database["public"]["Enums"]["review_status"];
          feedback: string | null;
          reviewed_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          task_id: string;
          reviewer_id?: string | null;
          status?: Database["public"]["Enums"]["review_status"];
          feedback?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          task_id?: string;
          reviewer_id?: string | null;
          status?: Database["public"]["Enums"]["review_status"];
          feedback?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "task_reviews_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "task_reviews_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
        ];
      };
      tasks: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          parent_task_id: string | null;
          title: string;
          description: string | null;
          status: Database["public"]["Enums"]["task_status"];
          priority: Database["public"]["Enums"]["priority_level"];
          assigned_to: string | null;
          created_by: string | null;
          reviewer_id: string | null;
          start_date: string | null;
          due_date: string | null;
          estimated_hours: number | null;
          completed_at: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          parent_task_id?: string | null;
          title: string;
          description?: string | null;
          status?: Database["public"]["Enums"]["task_status"];
          priority?: Database["public"]["Enums"]["priority_level"];
          assigned_to?: string | null;
          created_by?: string | null;
          reviewer_id?: string | null;
          start_date?: string | null;
          due_date?: string | null;
          estimated_hours?: number | null;
          completed_at?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          parent_task_id?: string | null;
          title?: string;
          description?: string | null;
          status?: Database["public"]["Enums"]["task_status"];
          priority?: Database["public"]["Enums"]["priority_level"];
          assigned_to?: string | null;
          created_by?: string | null;
          reviewer_id?: string | null;
          start_date?: string | null;
          due_date?: string | null;
          estimated_hours?: number | null;
          completed_at?: string | null;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tasks_assigned_to_fkey";
            columns: ["assigned_to"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_parent_task_id_fkey";
            columns: ["parent_task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tasks_project_id_organization_id_fkey";
            columns: ["project_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "tasks_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      work_logs: {
        Row: {
          id: string;
          organization_id: string;
          project_id: string;
          task_id: string | null;
          user_id: string;
          work_date: string;
          description: string;
          time_spent_minutes: number;
          work_type: Database["public"]["Enums"]["work_type"];
          created_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          project_id: string;
          task_id?: string | null;
          user_id: string;
          work_date?: string;
          description: string;
          time_spent_minutes: number;
          work_type?: Database["public"]["Enums"]["work_type"];
          created_at?: string;
        };
        Update: {
          id?: string;
          organization_id?: string;
          project_id?: string;
          task_id?: string | null;
          user_id?: string;
          work_date?: string;
          description?: string;
          time_spent_minutes?: number;
          work_type?: Database["public"]["Enums"]["work_type"];
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "work_logs_project_id_organization_id_fkey";
            columns: ["project_id", "organization_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id", "organization_id"];
          },
          {
            foreignKeyName: "work_logs_task_id_fkey";
            columns: ["task_id"];
            isOneToOne: false;
            referencedRelation: "tasks";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "work_logs_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      accept_pending_invitations: { Args: Record<PropertyKey, never>; Returns: number };
      bootstrap_organization: { Args: { p_owner_user_id: string; p_name: string; p_slug: string; p_timezone?: string; p_currency?: string }; Returns: string };
      can_export_project_ads: { Args: { p_project_id: string }; Returns: boolean };
      claim_notification_deliveries: { Args: { p_limit?: number }; Returns: { delivery_id: string; channel: Database["public"]["Enums"]["notification_channel"]; attempts: number; notification_type: string; title: string; body: string; link: string; recipient_name: string; recipient_email: string; recipient_phone: string; organization_name: string }[] };
      complete_notification_delivery: { Args: { p_delivery_id: string; p_status: Database["public"]["Enums"]["delivery_status"]; p_error?: string; p_provider_message_id?: string; p_retry?: boolean }; Returns: undefined };
      delete_integration_secret: { Args: { p_integration_id: string }; Returns: undefined };
      get_integration_secret: { Args: { p_integration_id: string }; Returns: string };
      ingest_ad_objects: { Args: { p_ad_account_id: string; p_objects: Json }; Returns: number };
      ingest_daily_metrics: { Args: { p_ad_account_id: string; p_rows: Json }; Returns: number };
      record_integration_error: { Args: { p_integration_id: string; p_error: string; p_status?: Database["public"]["Enums"]["connection_status"] }; Returns: undefined };
      report_ads_campaigns: { Args: { p_project_id: string; p_from: string; p_to: string }; Returns: { ad_account_id: string; campaign_id: string; campaign_name: string; campaign_status: string; spend: number; impressions: number; clicks: number; conversions: number; conversion_value: number }[] };
      report_ads_daily: { Args: { p_project_id: string; p_from: string; p_to: string }; Returns: { metric_date: string; spend: number; impressions: number; clicks: number; conversions: number; conversion_value: number }[] };
      report_project_summary: { Args: { p_from: string; p_to: string }; Returns: { project_id: string; project_name: string; client_name: string; status: Database["public"]["Enums"]["project_status"]; priority: Database["public"]["Enums"]["priority_level"]; deadline: string; manager_name: string; tasks_total: number; tasks_open: number; tasks_overdue: number; tasks_blocked: number; tasks_completed_in_period: number; minutes_logged_in_period: number; ad_spend: number; ad_clicks: number; ad_conversions: number; ad_conversion_value: number; ads_visible: boolean }[] };
      report_team_summary: { Args: { p_organization_id: string; p_from: string; p_to: string }; Returns: { user_id: string; full_name: string; job_title: string; role: Database["public"]["Enums"]["org_role"]; tasks_open: number; tasks_overdue: number; tasks_completed_in_period: number; minutes_logged_in_period: number; projects: number }[] };
      set_integration_secret: { Args: { p_integration_id: string; p_secret: string }; Returns: undefined };
      submit_task_review: { Args: { p_task_id: string; p_decision: Database["public"]["Enums"]["review_status"]; p_feedback?: string; p_send_for_approval?: boolean }; Returns: string };
    };
    Enums: {
      ad_provider: "google_ads" | "meta_ads";
      client_status: "active" | "paused" | "completed" | "inactive";
      connection_status: "connected" | "expired" | "disconnected" | "error" | "needs_reauthorization";
      delivery_status: "pending" | "processing" | "sent" | "failed" | "skipped";
      integration_provider: "google_ads" | "meta_ads" | "whatsapp_cloud" | "email";
      member_status: "invited" | "active" | "suspended" | "removed";
      milestone_status: "pending" | "in_progress" | "completed" | "missed" | "cancelled";
      notification_channel: "in_app" | "email" | "whatsapp";
      org_role: "owner" | "admin" | "operations_manager" | "member";
      priority_level: "low" | "medium" | "high" | "urgent";
      project_role: "project_manager" | "specialist" | "contributor" | "viewer";
      project_status: "planning" | "active" | "on_hold" | "completed" | "cancelled";
      review_status: "pending" | "approved" | "rejected" | "changes_requested";
      task_status: "todo" | "in_progress" | "blocked" | "internal_review" | "awaiting_approval" | "completed" | "cancelled";
      work_type: "execution" | "meeting" | "research" | "reporting" | "review" | "other";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];
