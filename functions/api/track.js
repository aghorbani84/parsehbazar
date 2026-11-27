import { trackingEndpoint } from '../../server/commerce.js';
export const onRequest = (ctx) => trackingEndpoint(ctx);
