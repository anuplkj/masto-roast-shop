export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

type BlogPost = {
  id:string; title:string; slug:string; author:string; excerpt:string; body:string;
  cover:string; alt:string; related:string; published:boolean; published_at:string|null; updated_at:string
}
export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      blog_posts: {
        Row: BlogPost
        Insert: Partial<BlogPost> & {title:string;slug:string}
        Update: Partial<BlogPost>
        Relationships: []
      }
      settings_history: {
        Row: { id: number; actor: string|null; fields: string[]; changed_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
      coupons: {
        Row: {
          expires_on: string | null
          minimum_npr: number
          max_uses: number | null
          redemptions: number
          active: boolean
          code: string
          created_at: string
          type: Database["public"]["Enums"]["coupon_type"]
          value: number
        }
        Insert: {
          expires_on?: string | null
          minimum_npr?: number
          max_uses?: number | null
          redemptions?: number
          active?: boolean
          code: string
          created_at?: string
          type: Database["public"]["Enums"]["coupon_type"]
          value: number
        }
        Update: {
          expires_on?: string | null
          minimum_npr?: number
          max_uses?: number | null
          redemptions?: number
          active?: boolean
          code?: string
          created_at?: string
          type?: Database["public"]["Enums"]["coupon_type"]
          value?: number
        }
        Relationships: []
      }
      gallery_images: {
        Row: {
          alt_text: string | null
          caption: string | null
          created_at: string
          id: string
          image_url: string
          sort_order: number
        }
        Insert: {
          alt_text?: string | null
          caption?: string | null
          created_at?: string
          id?: string
          image_url: string
          sort_order?: number
        }
        Update: {
          alt_text?: string | null
          caption?: string | null
          created_at?: string
          id?: string
          image_url?: string
          sort_order?: number
        }
        Relationships: []
      }
      order_items: {
        Row: {
          grind: string
          id: string
          order_id: string
          product_id: string | null
          product_name: string
          qty: number
          unit_price: number
          weight: Database["public"]["Enums"]["weight_option"]
        }
        Insert: {
          grind?: string
          id?: string
          order_id: string
          product_id?: string | null
          product_name: string
          qty: number
          unit_price: number
          weight: Database["public"]["Enums"]["weight_option"]
        }
        Update: {
          grind?: string
          id?: string
          order_id?: string
          product_id?: string | null
          product_name?: string
          qty?: number
          unit_price?: number
          weight?: Database["public"]["Enums"]["weight_option"]
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          exclude_reports: boolean
          packing_stage: string | null
          payment_state: string
          delivery_zone: string | null
          coupon_code: string | null
          created_at: string
          customer_address: string | null
          customer_name: string
          customer_phone: string
          delivery: Database["public"]["Enums"]["delivery_method"]
          discount: number
          id: string
          notes: string | null
          payment: Database["public"]["Enums"]["payment_method"]
          shipping: number
          status: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          user_id: string | null
        }
        Insert: {
          exclude_reports?: boolean
          packing_stage?: string | null
          payment_state?: string
          delivery_zone?: string | null
          coupon_code?: string | null
          created_at?: string
          customer_address?: string | null
          customer_name: string
          customer_phone: string
          delivery?: Database["public"]["Enums"]["delivery_method"]
          discount?: number
          id?: string
          notes?: string | null
          payment?: Database["public"]["Enums"]["payment_method"]
          shipping?: number
          status?: Database["public"]["Enums"]["order_status"]
          subtotal: number
          total: number
          user_id?: string | null
        }
        Update: {
          exclude_reports?: boolean
          packing_stage?: string | null
          payment_state?: string
          delivery_zone?: string | null
          coupon_code?: string | null
          created_at?: string
          customer_address?: string | null
          customer_name?: string
          customer_phone?: string
          delivery?: Database["public"]["Enums"]["delivery_method"]
          discount?: number
          id?: string
          notes?: string | null
          payment?: Database["public"]["Enums"]["payment_method"]
          shipping?: number
          status?: Database["public"]["Enums"]["order_status"]
          subtotal?: number
          total?: number
          user_id?: string | null
        }
        Relationships: []
      }
      product_variants: {
        Row: {
          low_stock_at: number
          created_at: string
          id: string
          price_npr: number
          product_id: string
          stock: number
          weight: Database["public"]["Enums"]["weight_option"]
        }
        Insert: {
          low_stock_at?: number
          created_at?: string
          id?: string
          price_npr: number
          product_id: string
          stock?: number
          weight: Database["public"]["Enums"]["weight_option"]
        }
        Update: {
          low_stock_at?: number
          created_at?: string
          id?: string
          price_npr?: number
          product_id?: string
          stock?: number
          weight?: Database["public"]["Enums"]["weight_option"]
        }
        Relationships: [
          {
            foreignKeyName: "product_variants_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          dispatch_note: string | null
          archived: boolean
          active: boolean
          brew_recommendations: string[]
          created_at: string
          description: string | null
          elevation_m: number | null
          featured: boolean
          flavor_notes: string[]
          harvest_year: number | null
          id: string
          image_url: string | null
          name: string
          origin: string | null
          process: string | null
          roast: string | null
          seo_description: string | null
          short_note: string | null
          slug: string
          sort_order: number
          updated_at: string
          variety: string | null
        }
        Insert: {
          dispatch_note?: string | null
          archived?: boolean
          active?: boolean
          brew_recommendations?: string[]
          created_at?: string
          description?: string | null
          elevation_m?: number | null
          featured?: boolean
          flavor_notes?: string[]
          harvest_year?: number | null
          id?: string
          image_url?: string | null
          name: string
          origin?: string | null
          process?: string | null
          roast?: string | null
          seo_description?: string | null
          short_note?: string | null
          slug: string
          sort_order?: number
          updated_at?: string
          variety?: string | null
        }
        Update: {
          dispatch_note?: string | null
          archived?: boolean
          active?: boolean
          brew_recommendations?: string[]
          created_at?: string
          description?: string | null
          elevation_m?: number | null
          featured?: boolean
          flavor_notes?: string[]
          harvest_year?: number | null
          id?: string
          image_url?: string | null
          name?: string
          origin?: string | null
          process?: string | null
          roast?: string | null
          seo_description?: string | null
          short_note?: string | null
          slug?: string
          sort_order?: number
          updated_at?: string
          variety?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
        }
        Relationships: []
      }
      settings: {
        Row: {
          merchant_qr: string | null
          outside_rate: number | null
          hero_image: string | null
          headline: string | null
          supporting_text: string | null
          shop_label: string | null
          business_label: string | null
          bank_details: string
          bank_transfer_enabled: boolean
          brand_name: string
          contact_email: string
          contact_phone: string | null
          facebook_url: string | null
          free_shipping_threshold: number
          id: number
          instagram_url: string | null
          logo_url: string | null
          notification_email: string
          pickup_address: string | null
          shipping_flat_rate: number
          updated_at: string
          whatsapp_number: string
          wholesale_whatsapp: string | null
        }
        Insert: {
          merchant_qr?: string | null
          outside_rate?: number | null
          hero_image?: string | null
          headline?: string | null
          supporting_text?: string | null
          shop_label?: string | null
          business_label?: string | null
          bank_details?: string
          bank_transfer_enabled?: boolean
          brand_name?: string
          contact_email?: string
          contact_phone?: string | null
          facebook_url?: string | null
          free_shipping_threshold?: number
          id?: number
          instagram_url?: string | null
          logo_url?: string | null
          notification_email?: string
          pickup_address?: string | null
          shipping_flat_rate?: number
          updated_at?: string
          whatsapp_number?: string
          wholesale_whatsapp?: string | null
        }
        Update: {
          merchant_qr?: string | null
          outside_rate?: number | null
          hero_image?: string | null
          headline?: string | null
          supporting_text?: string | null
          shop_label?: string | null
          business_label?: string | null
          bank_details?: string
          bank_transfer_enabled?: boolean
          brand_name?: string
          contact_email?: string
          contact_phone?: string | null
          facebook_url?: string | null
          free_shipping_threshold?: number
          id?: number
          instagram_url?: string | null
          logo_url?: string | null
          notification_email?: string
          pickup_address?: string | null
          shipping_flat_rate?: number
          updated_at?: string
          whatsapp_number?: string
          wholesale_whatsapp?: string | null
        }
        Relationships: []
      }
      testimonials: {
        Row: {
          active: boolean
          author: string | null
          created_at: string
          id: string
          kind: string
          logo_url: string | null
          quote: string | null
          role: string | null
          sort_order: number
        }
        Insert: {
          active?: boolean
          author?: string | null
          created_at?: string
          id?: string
          kind?: string
          logo_url?: string | null
          quote?: string | null
          role?: string | null
          sort_order?: number
        }
        Update: {
          active?: boolean
          author?: string | null
          created_at?: string
          id?: string
          kind?: string
          logo_url?: string | null
          quote?: string | null
          role?: string | null
          sort_order?: number
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      wholesale_inquiries: {
        Row: {
          recurring_kg: number | null
          location: string | null
          business_type: string | null
          preferred_contact: string | null
          request_kind: string | null
          stage: string
          lead_id: string
          first_contact_at: string | null
          owner_name: string | null
          follow_up: string | null
          outcome: string | null
          sample_status: string | null
          business: string
          created_at: string
          id: string
          monthly_demand: string
          name: string
          notes: string | null
          phone: string
          status: Database["public"]["Enums"]["inquiry_status"]
        }
        Insert: {
          recurring_kg?: number | null
          location?: string | null
          business_type?: string | null
          preferred_contact?: string | null
          request_kind?: string | null
          stage?: string
          lead_id?: string
          first_contact_at?: string | null
          owner_name?: string | null
          follow_up?: string | null
          outcome?: string | null
          sample_status?: string | null
          business: string
          created_at?: string
          id?: string
          monthly_demand: string
          name: string
          notes?: string | null
          phone: string
          status?: Database["public"]["Enums"]["inquiry_status"]
        }
        Update: {
          recurring_kg?: number | null
          location?: string | null
          business_type?: string | null
          preferred_contact?: string | null
          request_kind?: string | null
          stage?: string
          lead_id?: string
          first_contact_at?: string | null
          owner_name?: string | null
          follow_up?: string | null
          outcome?: string | null
          sample_status?: string | null
          business?: string
          created_at?: string
          id?: string
          monthly_demand?: string
          name?: string
          notes?: string | null
          phone?: string
          status?: Database["public"]["Enums"]["inquiry_status"]
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      watch_bag: { Args: { bag_id:string; watching:boolean }; Returns: undefined }
      my_watches: { Args: Record<never, never>; Returns: Json }
      shop_customers: { Args: { page_no:number; segment:string; term:string }; Returns: Json }
      shop_report: { Args: { days_back: number }; Returns: Json }
      shop_event: { Args: { event_name: string }; Returns: undefined }
      shop_inventory: { Args: { bag?: string | null; older_than?: number | null }; Returns: Json }
      shop_stock_change: { Args: { bag: string; expected: number; expected_limit: number; operation: string; amount: number; reason: string }; Returns: undefined }
      admin_queue: { Args: { search_term: string; status_filter: string; day_filter: string; page_number: number }; Returns: Json }
      save_catalogue: { Args: { p_product: Json; p_before?: Json }; Returns: string }
      store_settings: { Args: Record<never, never>; Returns: Json }
      active_coupon: { Args: { p_code: string }; Returns: Json }
      order_receipt: { Args: { p_id: string; p_key: string | null }; Returns: Json }
      checkout_result: { Args: { p_key: string }; Returns: string | null }
      place_order: { Args: { p_key: string; p_order: Json }; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "user"
      coupon_type: "percent" | "flat"
      delivery_method: "delivery" | "pickup"
      inquiry_status: "new" | "contacted" | "closed"
      order_status: "new" | "confirmed" | "fulfilled" | "cancelled"
      payment_method: "cod" | "bank"
      weight_option: "250g" | "500g" | "1kg"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "user"],
      coupon_type: ["percent", "flat"],
      delivery_method: ["delivery", "pickup"],
      inquiry_status: ["new", "contacted", "closed"],
      order_status: ["new", "confirmed", "fulfilled", "cancelled"],
      payment_method: ["cod", "bank"],
      weight_option: ["250g", "500g", "1kg"],
    },
  },
} as const
