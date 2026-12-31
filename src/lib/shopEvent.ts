import { supabase } from "@/integrations/supabase/client";

// No identifiers or customer fields. Analytics failures must never block checkout.
export function shopEvent(event_name:"view"|"add"|"checkout"){
  if(navigator.doNotTrack==="1" || import.meta.env.VITE_SAMPLE_CATALOGUE==="true") return;
  void Promise.resolve(supabase.rpc("shop_event",{event_name})).catch(()=>undefined);
}
