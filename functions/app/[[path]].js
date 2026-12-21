// Cloudflare Pages Functions: /app/* → el Edge (packages/edge). Ver packages/edge/index.mjs.
import { handleApp } from '../../packages/edge/index.mjs';

export const onRequest = (context) => handleApp(context.request, context.env);
