import { Product, Review, GloveSize } from '../types';
import bothGloveImage from '../assets/images/Both .jpg';
import bigLogoGlovesImage from '../assets/images/Big logo gloves.jpeg';
import latexPalmImage from '../assets/images/Latex.jpeg';

// RDZN1 WHITEOUTS — To edit the 2 product pictures manually, replace these 2 files in src/assets/images/
// (or point these 2 imports to your own image filenames):
import rdzn1WhiteoutsImage1 from '../assets/images/regenerated_image_1795645182831.png';
import rdzn1WhiteoutsImage2 from '../assets/images/regenerated_image_1795645474292.png';
import rdzn1BlackoutsImage1 from '../assets/images/regenerated_image_1795813152015.jpg';
import rdzn1BlackoutsImage2 from '../assets/images/regenerated_image_1795813278611.jpg';

export const HERO_IMAGE = '/ocigloves1.jpeg';

export const SINGLE_PRODUCT: Product = {
  id: 'oci-elite-2-gloves',
  name: 'ELITE 1.0 GLOVES',
  subtitle: 'All-Weather Gaelic Football Match Gloves',
  badge: 'SALE',
  price: 12.99,
  originalPrice: 20.00,
  rating: 4.7,
  reviewCount: 3,
  images: {
    front: bothGloveImage,
    back: bigLogoGlovesImage,
    palm: latexPalmImage,
  },
  description: 'OCI GAA Gloves are designed to last — whether it’s rain, muck, snow or sunshine.\nAny Condition. We Have You Covered. OCI.',
  cut: 'Negative Cut',
  palmLatex: 'High-Tack All-Weather Contact Palm',
  bodyMaterial: 'Thermal Flex Neoprene with White 3D Silicone Print',
  wristClosure: 'Ergonomic Neoprene Lock Strap with OCI Tab',
  gripScore: 9.9,
  durabilityScore: 9.8,
  wetWeatherScore: 9.9,
  keyFeatures: [
    'Engineered for rain, muck, snow, or sunshine',
    'High-grip contact palm calibrated for size 5 O\'Neills leather',
    '3D silicone high-density OCI branding',
    'Reinforced negative stitching built to last through relentless match play'
  ],
  sizes: [
    { size: 'S', inStock: true, stockCount: 2 },
    { size: 'M', inStock: false, stockCount: 0 },
    { size: 'L', inStock: false, stockCount: 0 }
  ],
  colorway: 'Blackout Stealth',
  bestFor: 'Any Condition, All GAA Matches & Training'
};

export const RDZN1_WHITEOUTS_PRODUCT: Product = {
  id: 'rdzn1-whiteouts',
  name: 'RDZN1 WHITEOUTS',
  subtitle: 'All-Weather Gaelic Football Match Gloves',
  badge: 'SALE',
  price: 14.99,
  originalPrice: 20.00,
  rating: 4.7,
  reviewCount: 3,
  images: {
    front: rdzn1WhiteoutsImage1,
    back: rdzn1WhiteoutsImage2,
  },
  description: 'OCI GAA Gloves are designed to last — whether it’s rain, muck, snow or sunshine.\nAny Condition. We Have You Covered. OCI.',
  cut: 'Negative Cut',
  palmLatex: 'High-Tack All-Weather Contact Palm',
  bodyMaterial: 'Thermal Flex Neoprene with White 3D Silicone Print',
  wristClosure: 'Ergonomic Neoprene Lock Strap with OCI Tab',
  gripScore: 9.9,
  durabilityScore: 9.8,
  wetWeatherScore: 9.9,
  keyFeatures: [
    'Engineered for rain, muck, snow, or sunshine',
    'High-grip contact palm calibrated for size 5 O\'Neills leather',
    '3D silicone high-density OCI branding',
    'Reinforced negative stitching built to last through relentless match play'
  ],
  sizes: [
    { size: 'S', inStock: true, stockCount: 2 },
    { size: 'M', inStock: true, stockCount: 2 },
    { size: 'L', inStock: true, stockCount: 4 }
  ],
  colorway: 'White/Gold/Silver',
  bestFor: 'Any Condition, All GAA Matches & Training'
};

export const RDZN1_BLACKOUTS_PRODUCT: Product = {
  id: 'rdzn1-blackouts',
  name: 'RDZN1 BLACKOUTS',
  subtitle: 'All-Weather Gaelic Football Match Gloves',
  badge: 'SALE',
  price: 14.99,
  originalPrice: 20.00,
  rating: 4.7,
  reviewCount: 3,
  images: {
    front: rdzn1BlackoutsImage1,
    back: rdzn1BlackoutsImage2,
  },
  description: 'OCI GAA Gloves are designed to last — whether it’s rain, muck, snow or sunshine.\nAny Condition. We Have You Covered. OCI.',
  cut: 'Negative Cut',
  palmLatex: 'High-Tack All-Weather Contact Palm',
  bodyMaterial: 'Thermal Flex Neoprene with White 3D Silicone Print',
  wristClosure: 'Ergonomic Neoprene Lock Strap with OCI Tab',
  gripScore: 9.9,
  durabilityScore: 9.8,
  wetWeatherScore: 9.9,
  keyFeatures: [
    'Engineered for rain, muck, snow, or sunshine',
    'High-grip contact palm calibrated for size 5 O\'Neills leather',
    '3D silicone high-density OCI branding',
    'Reinforced negative stitching built to last through relentless match play'
  ],
  sizes: [
    { size: 'S', inStock: false, stockCount: 0 },
    { size: 'M', inStock: false, stockCount: 0 },
    { size: 'L', inStock: true, stockCount: 1 }
  ],
  colorway: 'Blackout Stealth',
  bestFor: 'Any Condition, All GAA Matches & Training'
};

export const PRODUCTS: Product[] = [RDZN1_WHITEOUTS_PRODUCT, RDZN1_BLACKOUTS_PRODUCT, SINGLE_PRODUCT];

export const REVIEWS: Review[] = [
  {
    id: 'rev-1',
    author: 'Patrick O’Ryan',
    club: 'Louth GAA',
    county: 'Louth',
    position: 'Forward',
    gloveModel: 'ELITE 1.0 GLOVES',
    rating: 5,
    date: 'Verified Buyer',
    title: 'Jesus they’re class',
    comment: 'Jesus they’re class, no matter how many games i play in them they don’t get damaged. Well worth it.',
    verifiedBuyer: true,
    gripRating: 5,
    durabilityRating: 5,
    helpfulCount: 24
  },
  {
    id: 'rev-2',
    author: 'Jamie McDaid',
    club: 'Galway GAA',
    county: 'Galway',
    position: 'Midfield',
    gloveModel: 'ELITE 1.0 GLOVES',
    rating: 4,
    date: 'Verified Buyer',
    title: 'Comfortable and fit good',
    comment: 'The gloves are comfortable and they fit good. Had them a while now and they’re good to be fair.',
    verifiedBuyer: true,
    gripRating: 4,
    durabilityRating: 5,
    helpfulCount: 16
  },
  {
    id: 'rev-3',
    author: 'John Walsh',
    club: 'Kerry GAA',
    county: 'Kerry',
    position: 'Forward',
    gloveModel: 'ELITE 1.0 GLOVES',
    rating: 5,
    date: 'Verified Buyer',
    title: 'Look class and feel class',
    comment: 'They look class and feel class, the lads in the dressing room all asked me where i got them from. Great pair of gloves to play with. Worth the money.',
    verifiedBuyer: true,
    gripRating: 5,
    durabilityRating: 5,
    helpfulCount: 31
  }
];

export const SIZING_DATA = [
  { size: 'S' as GloveSize, handLengthCm: '16.5 - 18.0', palmWidthCm: '7.5 - 8.2', ageGuide: 'Teens / Small Adult' },
  { size: 'M' as GloveSize, handLengthCm: '18.1 - 19.5', palmWidthCm: '8.3 - 9.0', ageGuide: 'Standard Adult' },
  { size: 'L' as GloveSize, handLengthCm: '19.6 - 21.0', palmWidthCm: '9.1 - 10.0', ageGuide: 'Large Adult' }
];

export const FAQS = [
  {
    q: 'How do the gloves perform in heavy rain & mud?',
    a: 'The all-weather contact palm is textured and naturally activates under moisture. When playing on wet Irish pitches, the surface prevents slipping against the leather of the Gaelic ball.'
  },
  {
    q: 'What is the best way to clean and care for ELITE 1.0 gloves?',
    a: 'Rinse in lukewarm water after matches to remove muck. Squeeze gently without twisting and allow to air dry naturally away from direct radiators or heat sources.'
  },
  {
    q: 'How fast is dispatch across Ireland?',
    a: 'All orders are dispatched from Ireland via DPD Express & An Post Tracked with typical 24–48 hour delivery to all 32 counties.'
  }
];

export const CHAT_KNOWLEDGE_BASE: Record<string, string> = {
  wet: 'The ELITE 1.0 GLOVES feature an all-weather contact grip designed specifically for wet Irish conditions, muck, and rain. The wetter the ball gets, the more friction the contact surface generates.',
  size: 'We offer sizes S, M, and L. Currently only size S is in stock (only 2 pairs left!), while sizes M and L are sold out!',
  delivery: 'Orders are shipped from Ireland via An Post Tracked & DPD 24h Express. Orders placed before 2 PM dispatch same-day.',
  care: 'Wash gently in lukewarm water after muck or wet pitch games. Never dry on hot radiators as this will dry out the grip.',
  contact: 'You can email our team directly at contactocisports@gmail.com anytime. We respond within a few hours!',
  default: 'Dia duit! I am your OCI Gaelic Gear Specialist. Ask me anything about sizing S/M/L, match delivery, or the ELITE 1.0 GLOVES!'
};
