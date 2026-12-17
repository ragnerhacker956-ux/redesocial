import path from 'node:path';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';

function injectSupabaseConfig(supabaseUrl: string, supabasePublishableKey: string): Plugin {
  return {
    name: 'solvex-supabase-config',
    transformIndexHtml() {
      return [
        {
          tag: 'script',
          attrs: { type: 'text/javascript' },
          children: `window.__SOLVEX_CONFIG__=${JSON.stringify({
            SUPABASE_URL: supabaseUrl,
            SUPABASE_PUBLISHABLE_KEY: supabasePublishableKey,
          })};`,
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const supabaseUrl = (env.SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const supabasePublishableKey = (
    env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    ''
  ).trim();

  return {
    plugins: [react(), injectSupabaseConfig(supabaseUrl, supabasePublishableKey)],
    define: {
      'process.env.SUPABASE_URL': JSON.stringify(supabaseUrl),
      'process.env.SUPABASE_PUBLISHABLE_KEY': JSON.stringify(supabasePublishableKey),
    },
    resolve: {
      alias: {
        '@': path.resolve(process.cwd(), 'client'),
      },
    },
    build: {
      outDir: 'dist/client',
      emptyOutDir: true,
    },
    server: {
      hmr: false,
      ws: false,
    },
  };
});
