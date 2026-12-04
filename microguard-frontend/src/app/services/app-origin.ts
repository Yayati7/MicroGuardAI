/**
 * The app is served by nginx, which also reverse-proxies /api (gateway) and /auth (Keycloak) on the SAME origin.
 * So no host name is hard-coded: the same build works on localhost, a VM IP or a domain.
 */
export function appOrigin(): string {
  return typeof window !== 'undefined' ? window.location.origin : '';
}
export const keycloakUrl = () => appOrigin() + '/auth';
