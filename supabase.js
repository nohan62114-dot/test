import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

// Client serveur uniquement. La clé service_role ne doit JAMAIS être exposée au navigateur.
export const supabase = createClient(config.supabaseUrl, config.supabaseServiceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
  global: { headers: { 'X-Client-Info': 'cashgen-server' } },
});
