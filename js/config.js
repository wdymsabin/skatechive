/* ------------------------------------------------------------------
   config.js — the only file you need to edit.
   ------------------------------------------------------------------ */

window.SKATE_CONFIG = {
  // 'local'    -> designs are saved in the visitor's own browser.
  //               Works immediately, zero setup — but only that visitor
  //               (and you, in that same browser) can see the posts.
  //
  // 'supabase' -> designs are saved in a free hosted database, so every
  //               visitor of the gallery sees every post. Setup takes
  //               about five minutes; see README.md.
  mode: 'supabase',

  // Only needed when mode is 'supabase'.
  supabaseUrl: 'https://wbskejidjvugbchabirb.supabase.co',   // e.g. 'https://abcdefghijklmno.supabase.co'
  supabaseKey: 'sb_publishable_s6QFAhNFW49XL5czKvNdBg_RT94IgUH',   // the "anon public" key — this one is safe in the browser
  table: 'skate_designs'
};
