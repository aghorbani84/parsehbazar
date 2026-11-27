import { saleEndpoint } from '../../server/commerce.js';
export const onRequest = (ctx) => saleEndpoint(ctx);
