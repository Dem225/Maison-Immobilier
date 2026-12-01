// Espace administrateur : pilotage des comptes, annonces et estimations (rôle super_admin).

import { renderAdminDashboard, mountAdminDashboard } from './admin-dashboard.js';

export const admin = {
  title: 'Administration — Ivoire Toit',
  auth: true,
  role: 'admin',

  render() {
    return renderAdminDashboard();
  },

  mount(_ctx, root) {
    return mountAdminDashboard(root);
  },
};
