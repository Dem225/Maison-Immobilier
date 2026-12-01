// Route #/estimer — page professionnelle d'estimation et de financement.

import { renderEstimate, mountEstimate } from './estimate-page.js';

export const estimate = {
  title: 'Estimer un bien et simuler un crédit — Ivoire Toit',
  auth: false,

  render() {
    return renderEstimate();
  },

  mount(_ctx, root) {
    return mountEstimate(root);
  },
};
