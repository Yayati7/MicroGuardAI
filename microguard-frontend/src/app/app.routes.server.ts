import { RenderMode, ServerRoute } from '@angular/ssr';

// Signed-in pages depend on the browser session, so they render on the client only.
export const serverRoutes: ServerRoute[] = [
  { path: '', renderMode: RenderMode.Prerender },
  { path: 'login', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];
