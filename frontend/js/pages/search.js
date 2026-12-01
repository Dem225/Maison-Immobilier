// Route #/annonces — vitrine « Acheter » animée et synchronisée avec l'API.

import { renderBuy, mountBuy } from './buy-page.js';

export const search = {
  title: 'Acheter un bien — Ivoire Toit',
  auth: false,

  render(ctx) {
    return renderBuy(ctx);
  },

  mount(ctx, root) {
    return mountBuy(ctx, root);
  },
};
