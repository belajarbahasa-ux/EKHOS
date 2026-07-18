
(function () {
  const config = window.EKH_CONFIG;

  if (!config?.SUPABASE_URL || !config?.SUPABASE_PUBLISHABLE_KEY) {
    window.EKHSupabase = {
      client: null,
      configured: false,
      error: "Konfigurasi Supabase tidak lengkap."
    };
    return;
  }

  if (!window.supabase?.createClient) {
    window.EKHSupabase = {
      client: null,
      configured: false,
      error: "Pustaka Supabase gagal dimuatkan. Pastikan internet aktif."
    };
    return;
  }

  const client = window.supabase.createClient(
    config.SUPABASE_URL,
    config.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  window.EKHSupabase = {
    client,
    configured: true,
    error: null
  };
})();
