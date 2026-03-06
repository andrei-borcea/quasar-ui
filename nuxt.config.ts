export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },
  modules: ['@nuxt/ui'],
  css: ['~/assets/css/main.css'],

  colorMode: {
    preference: 'dark',
    fallback: 'dark',
    storageKey: false,
  },

  devServer: {
    port: 5005,
  },

  app: {
    pageTransition: { name: 'page', mode: 'out-in' }
  },

  runtimeConfig: {
    pulsarApiUrl: 'http://localhost:8080',
    public: {
      pulsarApiUrl: 'http://localhost:8080'
    }
  }
})
