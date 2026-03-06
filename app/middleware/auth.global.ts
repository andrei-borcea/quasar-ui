export default defineNuxtRouteMiddleware((to) => {
  if (to.path === '/login') return

  // Only check on client side where localStorage is available
  if (import.meta.server) return

  const { authenticated } = usePulsarAuth()
  if (!authenticated.value) {
    return navigateTo('/login')
  }
})
