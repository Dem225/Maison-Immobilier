// Configuration frontend — jamais de secret, jamais de donnée de démonstration.

const servedByBackend = /:3000(?:\/|$)/.test(window.location.origin);

export const API_BASE = servedByBackend
  ? `${window.location.origin}/api/v1`
  : 'http://localhost:3000/api/v1';

export const SITE = {
  name: 'Ivoire Toit',
  tagline: 'Immobilier certifié en Côte d’Ivoire',
  phone: '+225 01 40 44 53 50',
  email: 'contact@ivoiretoit.ci',
};

export const FALLBACK_IMAGE = '/IMAGE/LOGO.png';
export const DEFAULT_PROPERTY_IMAGE = '/IMAGE/Maision_1.jpeg';
export const BAND_IMAGES = [
  '/IMAGE/Acceuil3.jpeg',
  '/IMAGE/Maision_1.jpeg',
  '/IMAGE/Maision_2.jpeg',
  '/IMAGE/Maision_3.jpeg',
];

export const LABELS = {
  transaction: { sale: 'À vendre', rent: 'À louer' },
  transactionShort: { sale: 'Acheter', rent: 'Louer' },
  propertyType: {
    villa: 'Villa',
    apartment: 'Appartement',
    house: 'Maison',
    land: 'Terrain',
    studio: 'Studio',
    commercial: 'Commercial',
  },
  status: {
    draft: 'Brouillon',
    published: 'Publié',
    sold: 'Vendu',
    rented: 'Loué',
    archived: 'Archivé',
  },
  role: { buyer: 'Acheteur', seller: 'Vendeur', super_admin: 'Administrateur' },
  sort: {
    recent: 'Plus récents',
    price_asc: 'Prix croissant',
    price_desc: 'Prix décroissant',
    area_desc: 'Surface décroissante',
  },
};

export const PROPERTY_TYPES = Object.keys(LABELS.propertyType);
export const TRANSACTION_TYPES = Object.keys(LABELS.transaction);
export const SORT_KEYS = Object.keys(LABELS.sort);
export const AMENITIES = [
  'Parking', 'Piscine', 'Climatisation', 'Jardin', 'Sécurité', 'Ascenseur',
  'Cuisine équipée', 'Forage', 'Clôture', 'Terrasse', 'Store', 'Meublé',
];
