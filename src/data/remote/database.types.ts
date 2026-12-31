export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      exercises: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          equipment: string;
          id: string;
          load_type: string;
          movement: string;
          name: string;
          notes: string | null;
          primary_muscles: string[];
          rev: number;
          secondary_muscles: string[];
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          equipment: string;
          id: string;
          load_type: string;
          movement: string;
          name: string;
          notes?: string | null;
          primary_muscles?: string[];
          rev?: number;
          secondary_muscles?: string[];
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          equipment?: string;
          id?: string;
          load_type?: string;
          movement?: string;
          name?: string;
          notes?: string | null;
          primary_muscles?: string[];
          rev?: number;
          secondary_muscles?: string[];
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          display_name: string | null;
          id: string;
          rev: number;
          theme: string;
          time_zone: string | null;
          units: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          display_name?: string | null;
          id: string;
          rev?: number;
          theme?: string;
          time_zone?: string | null;
          units?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          display_name?: string | null;
          id?: string;
          rev?: number;
          theme?: string;
          time_zone?: string | null;
          units?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      program_exercises: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          exercise_id: string;
          id: string;
          notes: string | null;
          position: number;
          program_workout_id: string;
          rest_seconds: number | null;
          rev: number;
          sets_version: string | null;
          superset_group: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          exercise_id: string;
          id: string;
          notes?: string | null;
          position: number;
          program_workout_id: string;
          rest_seconds?: number | null;
          rev?: number;
          sets_version?: string | null;
          superset_group?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          exercise_id?: string;
          id?: string;
          notes?: string | null;
          position?: number;
          program_workout_id?: string;
          rest_seconds?: number | null;
          rev?: number;
          sets_version?: string | null;
          superset_group?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "program_exercises_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "program_exercises_program_workout_id_user_id_fkey";
            columns: ["program_workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "program_workouts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      program_schedule: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          id: string;
          program_workout_id: string;
          rev: number;
          updated_at: string;
          user_id: string;
          valid_from: string;
          valid_to: string | null;
          weekday: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          id: string;
          program_workout_id: string;
          rev?: number;
          updated_at?: string;
          user_id: string;
          valid_from: string;
          valid_to?: string | null;
          weekday: number;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          program_workout_id?: string;
          rev?: number;
          updated_at?: string;
          user_id?: string;
          valid_from?: string;
          valid_to?: string | null;
          weekday?: number;
        };
        Relationships: [
          {
            foreignKeyName: "program_schedule_program_workout_id_user_id_fkey";
            columns: ["program_workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "program_workouts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      program_sets: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          effort_target: number | null;
          effort_type: string | null;
          id: string;
          kind: string;
          position: number;
          program_exercise_id: string;
          rep_max: number | null;
          rep_min: number | null;
          rev: number;
          target_load_kg: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          effort_target?: number | null;
          effort_type?: string | null;
          id: string;
          kind?: string;
          position: number;
          program_exercise_id: string;
          rep_max?: number | null;
          rep_min?: number | null;
          rev?: number;
          target_load_kg?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          effort_target?: number | null;
          effort_type?: string | null;
          id?: string;
          kind?: string;
          position?: number;
          program_exercise_id?: string;
          rep_max?: number | null;
          rep_min?: number | null;
          rev?: number;
          target_load_kg?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "program_sets_program_exercise_id_user_id_fkey";
            columns: ["program_exercise_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "program_exercises";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      program_workouts: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          id: string;
          name: string;
          notes: string | null;
          position: number;
          program_id: string;
          rev: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          id: string;
          name: string;
          notes?: string | null;
          position: number;
          program_id: string;
          rev?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          position?: number;
          program_id?: string;
          rev?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "program_workouts_program_id_user_id_fkey";
            columns: ["program_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "programs";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      programs: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          id: string;
          name: string;
          notes: string | null;
          rev: number;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          id: string;
          name: string;
          notes?: string | null;
          rev?: number;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          id?: string;
          name?: string;
          notes?: string | null;
          rev?: number;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      session_exercises: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          exercise_id: string;
          exercise_name: string;
          id: string;
          load_type: string;
          notes: string | null;
          position: number;
          rest_seconds: number | null;
          rev: number;
          session_id: string;
          superset_group: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          exercise_id: string;
          exercise_name: string;
          id: string;
          load_type: string;
          notes?: string | null;
          position: number;
          rest_seconds?: number | null;
          rev?: number;
          session_id: string;
          superset_group?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          exercise_id?: string;
          exercise_name?: string;
          id?: string;
          load_type?: string;
          notes?: string | null;
          position?: number;
          rest_seconds?: number | null;
          rev?: number;
          session_id?: string;
          superset_group?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_exercises_exercise_id_fkey";
            columns: ["exercise_id"];
            isOneToOne: false;
            referencedRelation: "exercises";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_exercises_session_id_user_id_fkey";
            columns: ["session_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      session_sets: {
        Row: {
          added: boolean;
          completed_at: string | null;
          created_at: string;
          deleted_at: string | null;
          effort: number | null;
          effort_target: number | null;
          effort_type: string | null;
          id: string;
          kind: string;
          load_kg: number | null;
          position: number;
          rep_max: number | null;
          rep_min: number | null;
          reps: number | null;
          rev: number;
          session_exercise_id: string;
          session_id: string;
          status: string;
          target_load_kg: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          added?: boolean;
          completed_at?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          effort?: number | null;
          effort_target?: number | null;
          effort_type?: string | null;
          id: string;
          kind?: string;
          load_kg?: number | null;
          position: number;
          rep_max?: number | null;
          rep_min?: number | null;
          reps?: number | null;
          rev?: number;
          session_exercise_id: string;
          session_id: string;
          status?: string;
          target_load_kg?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          added?: boolean;
          completed_at?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          effort?: number | null;
          effort_target?: number | null;
          effort_type?: string | null;
          id?: string;
          kind?: string;
          load_kg?: number | null;
          position?: number;
          rep_max?: number | null;
          rep_min?: number | null;
          reps?: number | null;
          rev?: number;
          session_exercise_id?: string;
          session_id?: string;
          status?: string;
          target_load_kg?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_sets_session_exercise_id_session_id_user_id_fkey";
            columns: ["session_exercise_id", "session_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "session_exercises";
            referencedColumns: ["id", "session_id", "user_id"];
          },
        ];
      };
      sessions: {
        Row: {
          created_at: string;
          deleted_at: string | null;
          finished_at: string | null;
          id: string;
          local_date: string;
          name: string;
          notes: string | null;
          program_workout_id: string | null;
          rest_ends_at: string | null;
          rest_started_at: string | null;
          rev: number;
          started_at: string;
          status: string;
          time_zone: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          deleted_at?: string | null;
          finished_at?: string | null;
          id: string;
          local_date: string;
          name: string;
          notes?: string | null;
          program_workout_id?: string | null;
          rest_ends_at?: string | null;
          rest_started_at?: string | null;
          rev?: number;
          started_at: string;
          status?: string;
          time_zone: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          deleted_at?: string | null;
          finished_at?: string | null;
          id?: string;
          local_date?: string;
          name?: string;
          notes?: string | null;
          program_workout_id?: string | null;
          rest_ends_at?: string | null;
          rest_started_at?: string | null;
          rev?: number;
          started_at?: string;
          status?: string;
          time_zone?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_program_workout_id_user_id_fkey";
            columns: ["program_workout_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "program_workouts";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
      sync_conflicts: {
        Row: {
          created_at: string;
          id: string;
          op_id: string;
          operation: NonNullable<Json>;
          server_rows: NonNullable<Json>;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          op_id: string;
          operation: NonNullable<Json>;
          server_rows: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          op_id?: string;
          operation?: NonNullable<Json>;
          server_rows?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      pull_changes: {
        Args: { account_id: string; library_version?: string; page_size?: number; since: number };
        Returns: Json;
      };
      push_operations: { Args: { account_id: string; operations: Json }; Returns: Json };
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
