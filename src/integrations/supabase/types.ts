export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      call_ice_candidates: {
        Row: { call_id: string; candidate: Json; created_at: string; id: string; sender_id: string }
        Insert: { call_id: string; candidate: Json; created_at?: string; id?: string; sender_id: string }
        Update: { call_id?: string; candidate?: Json; created_at?: string; id?: string; sender_id?: string }
        Relationships: [{ foreignKeyName: "call_ice_candidates_call_id_fkey"; columns: ["call_id"]; isOneToOne: false; referencedRelation: "call_sessions"; referencedColumns: ["id"] }]
      };
      call_sessions: {
        Row: { answer: Json | null; callee_id: string; caller_id: string; created_at: string; ended_at: string | null; expires_at: string; id: string; kind: string; offer: Json | null; pair_id: string; status: string; updated_at: string }
        Insert: { answer?: Json | null; callee_id: string; caller_id: string; created_at?: string; ended_at?: string | null; expires_at?: string; id?: string; kind: string; offer?: Json | null; pair_id: string; status?: string; updated_at?: string }
        Update: { answer?: Json | null; callee_id?: string; caller_id?: string; created_at?: string; ended_at?: string | null; expires_at?: string; id?: string; kind?: string; offer?: Json | null; pair_id?: string; status?: string; updated_at?: string }
        Relationships: [{ foreignKeyName: "call_sessions_pair_id_fkey"; columns: ["pair_id"]; isOneToOne: false; referencedRelation: "pairs"; referencedColumns: ["id"] }]
      };
      cycle_entries: {
        Row: {
          created_at: string;
          end_date: string | null;
          id: string;
          note: string | null;
          start_date: string;
          symptoms: string[];
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          end_date?: string | null;
          id?: string;
          note?: string | null;
          start_date: string;
          symptoms?: string[];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          end_date?: string | null;
          id?: string;
          note?: string | null;
          start_date?: string;
          symptoms?: string[];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      cycle_settings: {
        Row: {
          checkin_answered_on: string | null;
          checkin_snoozed_on: string | null;
          created_at: string;
          cycle_length: number;
          estimate_delayed_from: string | null;
          period_length: number;
          reminder_enabled: boolean;
          share_with_partner: boolean;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          checkin_answered_on?: string | null;
          checkin_snoozed_on?: string | null;
          created_at?: string;
          cycle_length?: number;
          estimate_delayed_from?: string | null;
          period_length?: number;
          reminder_enabled?: boolean;
          share_with_partner?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          checkin_answered_on?: string | null;
          checkin_snoozed_on?: string | null;
          created_at?: string;
          cycle_length?: number;
          estimate_delayed_from?: string | null;
          period_length?: number;
          reminder_enabled?: boolean;
          share_with_partner?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      daily_answers: {
        Row: {
          answer: string;
          created_at: string;
          day: string;
          id: string;
          pair_id: string;
          prompt_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          answer: string;
          created_at?: string;
          day?: string;
          id?: string;
          pair_id: string;
          prompt_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          answer?: string;
          created_at?: string;
          day?: string;
          id?: string;
          pair_id?: string;
          prompt_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "daily_answers_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      fun_answers: {
        Row: {
          activity: string;
          choice: string;
          created_at: string;
          id: string;
          pair_id: string;
          prompt_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          activity: string;
          choice: string;
          created_at?: string;
          id?: string;
          pair_id: string;
          prompt_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          activity?: string;
          choice?: string;
          created_at?: string;
          id?: string;
          pair_id?: string;
          prompt_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fun_answers_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      fun_challenges: {
        Row: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          day: string;
          id: string;
          pair_id: string;
          prompt_id: string;
          updated_at: string;
        };
        Insert: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          day: string;
          id?: string;
          pair_id: string;
          prompt_id: string;
          updated_at?: string;
        };
        Update: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          day?: string;
          id?: string;
          pair_id?: string;
          prompt_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "fun_challenges_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      love_letters: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          deliver_at: string | null;
          id: string;
          is_draft: boolean;
          letter_type: string;
          pair_id: string;
          sender_id: string;
          status: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          deliver_at?: string | null;
          id?: string;
          is_draft?: boolean;
          letter_type?: string;
          pair_id: string;
          sender_id: string;
          status?: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          deliver_at?: string | null;
          id?: string;
          is_draft?: boolean;
          letter_type?: string;
          pair_id?: string;
          sender_id?: string;
          status?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "love_letters_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      memories: {
        Row: {
          author_id: string;
          caption: string | null;
          created_at: string;
          happened_on: string;
          id: string;
          media_type: string;
          pair_id: string;
          photo_path: string | null;
          title: string;
        };
        Insert: {
          author_id: string;
          caption?: string | null;
          created_at?: string;
          happened_on?: string;
          id?: string;
          media_type?: string;
          pair_id: string;
          photo_path?: string | null;
          title: string;
        };
        Update: {
          author_id?: string;
          caption?: string | null;
          created_at?: string;
          happened_on?: string;
          id?: string;
          media_type?: string;
          pair_id?: string;
          photo_path?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "memories_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          body: string;
          created_at: string;
          deleted_at: string | null;
          edited_at: string | null;
          id: string;
          message_kind: string;
          metadata: Json;
          media_name: string | null;
          media_path: string | null;
          media_type: string | null;
          expires_at: string | null;
          pair_id: string;
          pinned_at: string | null;
          pinned_by: string | null;
          reply_to_id: string | null;
          sender_id: string;
        };
        Insert: {
          body: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          id?: string;
          message_kind?: string;
          metadata?: Json;
          media_name?: string | null;
          media_path?: string | null;
          media_type?: string | null;
          expires_at?: string | null;
          pair_id: string;
          pinned_at?: string | null;
          pinned_by?: string | null;
          reply_to_id?: string | null;
          sender_id: string;
        };
        Update: {
          body?: string;
          created_at?: string;
          deleted_at?: string | null;
          edited_at?: string | null;
          id?: string;
          message_kind?: string;
          metadata?: Json;
          media_name?: string | null;
          media_path?: string | null;
          media_type?: string | null;
          expires_at?: string | null;
          pair_id?: string;
          pinned_at?: string | null;
          pinned_by?: string | null;
          reply_to_id?: string | null;
          sender_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "messages_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      message_reactions: {
        Row: {
          id: string;
          message_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          message_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          message_id?: string;
          user_id?: string;
          emoji?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      message_reads: {
        Row: {
          message_id: string;
          user_id: string;
          read_at: string;
        };
        Insert: {
          message_id: string;
          user_id: string;
          read_at?: string;
        };
        Update: {
          message_id?: string;
          user_id?: string;
          read_at?: string;
        };
        Relationships: [];
      };
      moods: {
        Row: {
          created_at: string;
          day: string;
          id: string;
          mood: string;
          note: string | null;
          pair_id: string;
          updated_at: string;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          day?: string;
          id?: string;
          mood: string;
          note?: string | null;
          pair_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          day?: string;
          id?: string;
          mood?: string;
          note?: string | null;
          pair_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "moods_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      notes: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          pair_id: string;
        };
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          pair_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          pair_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notes_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          actor_id: string | null;
          body: string | null;
          created_at: string;
          id: string;
          kind: string;
          link: string | null;
          pair_id: string;
          read_at: string | null;
          recipient_id: string;
          source_id: string | null;
          title: string;
        };
        Insert: {
          actor_id?: string | null;
          body?: string | null;
          created_at?: string;
          id?: string;
          kind: string;
          link?: string | null;
          pair_id: string;
          read_at?: string | null;
          recipient_id: string;
          source_id?: string | null;
          title: string;
        };
        Update: {
          actor_id?: string | null;
          body?: string | null;
          created_at?: string;
          id?: string;
          kind?: string;
          link?: string | null;
          pair_id?: string;
          read_at?: string | null;
          recipient_id?: string;
          source_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      pairs: {
        Row: {
          created_at: string;
          id: string;
          invite_code: string;
          next_date_at: string | null;
          next_date_note: string | null;
          next_date_title: string | null;
          together_since: string | null;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          invite_code?: string;
          next_date_at?: string | null;
          next_date_note?: string | null;
          next_date_title?: string | null;
          together_since?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          invite_code?: string;
          next_date_at?: string | null;
          next_date_note?: string | null;
          next_date_title?: string | null;
          together_since?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      plan_events: {
        Row: {
          created_at: string;
          created_by: string;
          event_date: string;
          event_time: string | null;
          id: string;
          notes: string | null;
          pair_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          event_date: string;
          event_time?: string | null;
          id?: string;
          notes?: string | null;
          pair_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          event_date?: string;
          event_time?: string | null;
          id?: string;
          notes?: string | null;
          pair_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_events_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_goals: {
        Row: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string;
          description: string | null;
          id: string;
          pair_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by: string;
          description?: string | null;
          id?: string;
          pair_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by?: string;
          description?: string | null;
          id?: string;
          pair_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_goals_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      plan_tasks: {
        Row: {
          completed_at: string | null;
          completed_by: string | null;
          created_at: string;
          created_by: string;
          id: string;
          pair_id: string;
          title: string;
          updated_at: string;
        };
        Insert: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          pair_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          completed_at?: string | null;
          completed_by?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          pair_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "plan_tasks_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          birthday: string | null;
          created_at: string;
          display_name: string;
          doll_id: number;
          gender: string | null;
          id: string;
          notify_enabled: boolean;
          pair_id: string | null;
          updated_at: string;
        };
        Insert: {
          avatar_url?: string | null;
          birthday?: string | null;
          created_at?: string;
          display_name?: string;
          doll_id?: number;
          gender?: string | null;
          id: string;
          notify_enabled?: boolean;
          pair_id?: string | null;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          birthday?: string | null;
          created_at?: string;
          display_name?: string;
          doll_id?: number;
          gender?: string | null;
          id?: string;
          notify_enabled?: boolean;
          pair_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
      push_tokens: {
        Row: {
          created_at: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      us_dates: {
        Row: {
          created_at: string;
          created_by: string;
          id: string;
          kind: string;
          note: string | null;
          on_date: string;
          pair_id: string;
          recurring: boolean;
          title: string;
          updated_at: string;
        };
        Insert: {
          created_at?: string;
          created_by: string;
          id?: string;
          kind?: string;
          note?: string | null;
          on_date: string;
          pair_id: string;
          recurring?: boolean;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string;
          id?: string;
          kind?: string;
          note?: string | null;
          on_date?: string;
          pair_id?: string;
          recurring?: boolean;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "us_dates_pair_id_fkey";
            columns: ["pair_id"];
            isOneToOne: false;
            referencedRelation: "pairs";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      broadcast_chat_activity: { Args: { _typing?: boolean }; Returns: undefined };
      create_pair: { Args: { _together_since?: string }; Returns: string };
      current_pair_id: { Args: never; Returns: string };
      deliver_due_letters: { Args: never; Returns: undefined };
      ensure_cycle_reminder: { Args: never; Returns: undefined };
      ensure_date_reminders: { Args: never; Returns: undefined };
      has_daily_answer: {
        Args: { _day: string; _pair_id: string };
        Returns: boolean;
      };
      join_pair_by_code: { Args: { _code: string }; Returns: string };
      unlink_pair_admin: { Args: { _user_id: string }; Returns: undefined };
      notify_partner: {
        Args: {
          _actor_id: string;
          _body: string;
          _kind: string;
          _link: string;
          _pair_id: string;
          _source_id: string;
          _title: string;
        };
        Returns: undefined;
      };
      partner_cycle_summary: {
        Args: never;
        Returns: {
          cycle_length: number;
          estimated_next: string;
          last_start: string;
          partner_id: string;
          period_length: number;
        }[];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
