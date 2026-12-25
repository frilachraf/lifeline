
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "attachments": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"edited_at": string,"file_name": string,"file_path": string,"file_size": number,"file_type": string,"id": string,"memory_id": string,"preview_path": string | null,"revision": number,"updated_at": string,"uploaded_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"file_name": string,"file_path": string,"file_size": number,"file_type": string,"id"?: string,"memory_id": string,"preview_path"?: string | null,"revision"?: number,"updated_at"?: string,"uploaded_at"?: string | null,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"file_name"?: string,"file_path"?: string,"file_size"?: number,"file_type"?: string,"id"?: string,"memory_id"?: string,"preview_path"?: string | null,"revision"?: number,"updated_at"?: string,"uploaded_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attachments_memory_id_user_id_fkey"
      columns: ["memory_id","user_id"]
isOneToOne: false
      referencedRelation: "memories"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"categories": {
                  Row: {
                    "color": string | null,"created_at": string,"deleted_at": string | null,"edited_at": string,"icon": string | null,"id": string,"name": string,"revision": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"icon"?: string | null,"id"?: string,"name": string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "color"?: string | null,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"icon"?: string | null,"id"?: string,"name"?: string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"memories": {
                  Row: {
                    "category_id": string | null,"created_at": string,"date_precision": Database["public"]['Enums']["date_precision"],"deleted_at": string | null,"description": string,"edited_at": string,"end_date": string | null,"id": string,"is_favorite": boolean,"memory_type": Database["public"]['Enums']["memory_type"],"metadata": NonNullable<Json>,"revision": number,"start_date": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"date_precision"?: Database["public"]['Enums']["date_precision"],"deleted_at"?: string | null,"description"?: string,"edited_at"?: string,"end_date"?: string | null,"id"?: string,"is_favorite"?: boolean,"memory_type"?: Database["public"]['Enums']["memory_type"],"metadata"?: NonNullable<Json>,"revision"?: number,"start_date": string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"date_precision"?: Database["public"]['Enums']["date_precision"],"deleted_at"?: string | null,"description"?: string,"edited_at"?: string,"end_date"?: string | null,"id"?: string,"is_favorite"?: boolean,"memory_type"?: Database["public"]['Enums']["memory_type"],"metadata"?: NonNullable<Json>,"revision"?: number,"start_date"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memories_category_fkey"
      columns: ["category_id","user_id"]
isOneToOne: false
      referencedRelation: "categories"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"memory_tags": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"edited_at": string,"memory_id": string,"revision": number,"tag_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"memory_id": string,"revision"?: number,"tag_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"memory_id"?: string,"revision"?: number,"tag_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memory_tags_memory_id_user_id_fkey"
      columns: ["memory_id","user_id"]
isOneToOne: false
      referencedRelation: "memories"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "memory_tags_tag_id_user_id_fkey"
      columns: ["tag_id","user_id"]
isOneToOne: false
      referencedRelation: "tags"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "avatar_url": string | null,"birthday": string | null,"created_at": string,"full_name": string,"id": string,"updated_at": string,"username": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_url"?: string | null,"birthday"?: string | null,"created_at"?: string,"full_name"?: string,"id": string,"updated_at"?: string,"username"?: string | null
                  }
                  Update: {
                    "avatar_url"?: string | null,"birthday"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"updated_at"?: string,"username"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"sync_metadata": {
                  Row: {
                    "created_at": string,"device_id": string,"device_name": string | null,"id": string,"last_pulled_revision": number,"last_synced_at": string | null,"sync_status": Database["public"]['Enums']["sync_state"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"device_id": string,"device_name"?: string | null,"id"?: string,"last_pulled_revision"?: number,"last_synced_at"?: string | null,"sync_status"?: Database["public"]['Enums']["sync_state"],"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"device_id"?: string,"device_name"?: string | null,"id"?: string,"last_pulled_revision"?: number,"last_synced_at"?: string | null,"sync_status"?: Database["public"]['Enums']["sync_state"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"tags": {
                  Row: {
                    "created_at": string,"deleted_at": string | null,"edited_at": string,"id": string,"name": string,"revision": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"id"?: string,"name": string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string,"id"?: string,"name"?: string,"revision"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            [_ in never]: never
          }
          Enums: {
            "date_precision": "day"|"month"|"year","memory_type": "event"|"period"|"note"|"photo"|"video"|"sticker"|"milestone","sync_state": "idle"|"syncing"|"error"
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
  "public": {
          Enums: {
            "date_precision": ["day", "month", "year"],"memory_type": ["event", "period", "note", "photo", "video", "sticker", "milestone"],"sync_state": ["idle", "syncing", "error"]
          }
        }
} as const
