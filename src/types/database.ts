// Mirrors supabase/migrations/20261208000000_init.sql.
// Regenerate from a linked project with:  npm run db:types
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type PartyStatus = "lobby" | "picking" | "locked" | "closed";

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "13.0.5";
  };
  public: {
    Tables: {
      hosts: {
        Row: {
          id: string;
          display_name: string | null;
          default_currency: string;
          created_at: string;
        };
        Insert: never;
        Update: {
          display_name?: string | null;
          default_currency?: string;
        };
        Relationships: [];
      };
      menu_items: {
        Row: {
          id: string;
          host_id: string;
          name: string;
          price: number;
          image_path: string | null;
          tags: string[];
          is_archived: boolean;
          created_at: string;
        };
        Insert: {
          name: string;
          price: number;
          image_path?: string | null;
          tags?: string[];
        };
        Update: {
          name?: string;
          price?: number;
          image_path?: string | null;
          tags?: string[];
          is_archived?: boolean;
        };
        Relationships: [];
      };
      parties: {
        Row: {
          id: string;
          host_id: string;
          pin: string;
          title: string | null;
          currency: string;
          sponsor_name: string;
          sponsor_budget: number | null;
          status: PartyStatus;
          created_at: string;
          locked_at: string | null;
          closed_at: string | null;
        };
        Insert: never;
        Update: {
          title?: string | null;
          currency?: string;
          sponsor_name?: string;
          sponsor_budget?: number | null;
          status?: PartyStatus;
        };
        Relationships: [];
      };
      party_items: {
        Row: {
          id: string;
          party_id: string;
          menu_item_id: string;
          base_price: number;
          price_override: number | null;
          is_sold_out: boolean;
          sort_order: number;
        };
        Insert: {
          party_id: string;
          menu_item_id: string;
          price_override?: number | null;
          sort_order?: number;
        };
        Update: {
          price_override?: number | null;
          is_sold_out?: boolean;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "party_items_menu_item_id_fkey";
            columns: ["menu_item_id"];
            isOneToOne: false;
            referencedRelation: "menu_items";
            referencedColumns: ["id"];
          },
        ];
      };
      participants: {
        Row: {
          id: string;
          party_id: string;
          display_name: string;
          session_token_hash: string;
          joined_at: string;
          confirmed_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      people: {
        Row: {
          id: string;
          party_id: string;
          name: string;
          created_by_participant_id: string;
          is_proxy: boolean;
          created_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          party_id: string;
          person_id: string;
          picked_by_participant_id: string;
          party_item_id: string;
          qty: number;
          note: string | null;
          is_purchased: boolean;
          is_handed_out: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: never;
        Update: {
          qty?: number;
          note?: string | null;
          is_purchased?: boolean;
          is_handed_out?: boolean;
        };
        Relationships: [];
      };
    };
    Views: {
      party_order_lines: {
        Row: {
          id: string;
          party_id: string;
          qty: number;
          note: string | null;
          is_purchased: boolean;
          is_handed_out: boolean;
          created_at: string;
          person_id: string;
          for_name: string;
          is_proxy: boolean;
          picked_by_participant_id: string;
          picked_by_name: string;
          party_item_id: string;
          item_name: string;
          image_path: string | null;
          unit_price: number;
          line_total: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      create_party: {
        Args: {
          p_sponsor_name: string;
          p_items: Json;
          p_title?: string | null;
          p_sponsor_budget?: number | null;
          p_currency?: string;
        };
        Returns: Database["public"]["Tables"]["parties"]["Row"];
      };
      peek_party: { Args: { p_pin: string }; Returns: Json };
      join_party: {
        Args: { p_pin: string; p_name: string; p_allow_duplicate?: boolean };
        Returns: Json;
      };
      get_party_state: { Args: { p_party_id: string; p_token: string }; Returns: Json };
      add_proxy_person: {
        Args: { p_party_id: string; p_token: string; p_name: string; p_allow_duplicate?: boolean };
        Returns: Json;
      };
      remove_proxy_person: {
        Args: { p_party_id: string; p_token: string; p_person_id: string };
        Returns: undefined;
      };
      set_order: {
        Args: {
          p_party_id: string;
          p_token: string;
          p_person_id: string;
          p_party_item_id: string;
          p_qty: number;
          p_note?: string | null;
        };
        Returns: Json;
      };
      confirm_picks: {
        Args: { p_party_id: string; p_token: string; p_confirmed?: boolean };
        Returns: Json;
      };
    };
    Enums: {
      party_status: PartyStatus;
    };
    CompositeTypes: Record<never, never>;
  };
};

type PublicSchema = Database["public"];
export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type Views<T extends keyof PublicSchema["Views"]> = PublicSchema["Views"][T]["Row"];
