// Single source of truth for Jaimini Pharmacy (जैमिनी फार्मेसी) static storefront.
// Verified facts come from the client brief and facebook.com/jaiminipharmacy (see research.md).

export const SITE = {
  name: 'JAIMINI PHARMACY',
  titleCaseName: 'Jaimini Pharmacy',
  nepaliName: 'जैमिनी फार्मेसी',
  taglineNe: 'स्वस्थ जीवनको विश्वासिलो साथी',
  taglineEn: 'Your Trusted Partner in Better Health.',
  secondaryTagline: 'Your Health, Our Priority.',
  address: 'Pokhara Metropolitan City-17, Birauta (Urban Health Centre Chowk), Kaski, Nepal',
  addressShort: 'Pokhara-17, Birauta (Urban Health Centre Chowk), Kaski',
  addressNe: 'पोखरा महानगरपालिका–१७, बिरौटा (शहरी स्वास्थ्य केन्द्र चोक), कास्की',
  phones: ['9867887979', '9846936831'],
  whatsapp: '9779867887979',
  whatsappDisplay: '+977 986-7887979',
  email: 'jaiminipharmacy@gmail.com',
  supportEmail: 'help@jaiminipharmacy.com',
  pan: '126610844',
  dda: '3820331201818',
  industryReg: '२९९०१/०८२/०८३',
  contactPerson: 'Prakash Thapa',
  contactPersonNe: 'प्रकाश थापा',
  url: 'https://jaimini-pharmacy.vercel.app', // ponytail: switch to the real domain once it points here
  facebook: 'https://www.facebook.com/jaiminipharmacy/',
  instagram: 'https://www.instagram.com/jaiminipharmacy',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=Jaimini+Pharmacy+Birauta+Pokhara+17+Nepal',
};

export const DISCOUNT_CONFIG = {
  enabled: true,
  rate: 0.05,
  percentLabel: '5%',
  label: 'Member Discount (5% Proposed)',
  excludedCategories: ['infant-formula'],
  excludeRx: true,
};

export const CATEGORIES = [
  {
    slug: 'medical-items',
    name: 'Medical Items',
    shortDesc: 'First aid kits, antiseptic solutions, wound care, and verified prescription refill support.',
    image: 'prod-firstaid',
    subcategories: ['First Aid & Wound Care', 'Antiseptics & Disinfectants', 'Prescription Refill Care'],
  },
  {
    slug: 'surgical-products',
    name: 'Surgical Products',
    shortDesc: 'Online surgical sales center: sterile gauze, crepe bandages, nitrile gloves, and dressings.',
    image: 'prod-surgical',
    subcategories: ['Bandages & Gauze', 'Surgical Gloves & Masks', 'Dressing & Sterile Supplies'],
  },
  {
    slug: 'orthopedic-supports',
    name: 'Orthopedic Supports',
    shortDesc: 'Breathable knee braces, lumbar back belts, wrist splints, and cervical collars.',
    image: 'prod-ortho',
    subcategories: ['Knee & Ankle Braces', 'Lumbar & Back Supports', 'Cervical & Wrist Supports'],
  },
  {
    slug: 'skin-care',
    name: 'Skin Care Products',
    shortDesc: 'Pharmacist-curated gentle cleansers, daily broad-spectrum sunscreens, and barrier creams.',
    image: 'prod-skincare',
    subcategories: ['Dermatologist Cleansers', 'Sunscreens & Moisturizers', 'Medicated Skin Care'],
  },
  {
    slug: 'nutritional-supplements',
    name: 'Nutritional Supplements',
    shortDesc: 'Calcium + Vitamin D3, daily multivitamins, electrolyte hydration, and immunity support.',
    image: 'prod-supplements',
    subcategories: ['Calcium & Vitamin D3', 'Multivitamins & Minerals', 'Immunity & Daily Wellness'],
  },
  {
    slug: 'baby-care',
    name: 'Baby Care Products',
    shortDesc: 'Gentle pH-balanced baby lotions, diaper barrier creams, and daily infant hygiene.',
    image: 'prod-babycare',
    subcategories: ['Baby Lotions & Oils', 'Diaper Rash & Hygiene', 'Gentle Bath Care'],
  },
  {
    slug: 'infant-formula',
    name: 'Infant Formula & Baby Food',
    shortDesc: 'Sealed infant nutrition formulas and weaning cereals (excluded from automatic member discounts).',
    image: 'prod-formula',
    subcategories: ['Infant Milk Formulas', 'Weaning & Baby Cereals'],
  },
  {
    slug: 'medical-devices',
    name: 'Medical Devices',
    shortDesc: 'Home-use portable nebulizers, digital BP monitors, pulse oximeters, and thermometers.',
    image: 'prod-nebulizer',
    subcategories: ['Nebulizers & Respiratory', 'BP Monitors', 'Pulse Oximeters & Thermometers'],
  },
];

export const SERVICES = [
  {
    title: 'Online Surgical & HomeCare Sales',
    titleNe: 'सर्जिकल सामग्रीहरूको अनलाइन बिक्री केन्द्र',
    desc: 'Bandages, sterile dressings, orthopedic braces, nebulizers, BP monitors, and home-healthcare essentials ordered seamlessly via WhatsApp.',
  },
  {
    title: 'BP & Blood Sugar Checkups',
    titleNe: 'सुगर तथा प्रेसर चेक जाँच',
    desc: 'In-pharmacy blood pressure and blood glucose screening by trained health personnel at Urban Health Centre Chowk, Birauta.',
  },
  {
    title: 'Seasonal Flu Vaccination & Lab Support',
    titleNe: 'फ्लू खोप तथा स्वास्थ्य परामर्श',
    desc: 'Annual influenza immunization and coordinated lab sample collection for families, seniors, and chronic-care patients.',
  },
  {
    title: 'Pharmacist Medication Counseling',
    titleNe: 'दक्ष फार्मासिस्टद्वारा औषधि परामर्श',
    desc: 'Direct guidance from Prakash Thapa and our Birauta pharmacy team on safe dosing, interactions, and prescription verification.',
  },
];

export const FAQ = [
  {
    q: 'How does ordering through WhatsApp work on Jaimini Pharmacy?',
    a: 'Add your items to the Dispensing Order Slip, enter your name, mobile number, and delivery or store pickup preference on the Checkout page, and click Send Order on WhatsApp. Your structured order summary opens directly in WhatsApp (+9779867887979) so you review and tap Send yourself.',
  },
  {
    q: 'Is my order confirmed immediately when I submit it?',
    a: 'No. Every order starts with the status Pending Confirmation. A licensed pharmacist at Jaimini Pharmacy verifies stock availability, pricing, and any required prescriptions before confirming dispatch or store pickup.',
  },
  {
    q: 'How does the proposed 5% Member Discount work?',
    a: 'Registered and logged-in members receive the proposed 5% discount automatically on eligible wellness, surgical, skincare, orthopedic, and medical device items. The discount is never applied twice. Prescription-only medicines and regulated infant nutrition products are excluded in accordance with Nepalese pharmaceutical regulations, and final discount settings remain subject to owner approval.',
  },
  {
    q: 'Can I place an order as a guest without creating an account?',
    a: 'Yes. Guest customers can browse products, upload prescriptions, and submit WhatsApp orders freely at standard listed prices without registering.',
  },
  {
    q: 'How are uploaded prescriptions handled and kept private?',
    a: 'Prescription files (JPG, JPEG, PNG, or PDF up to 10 MB per file) are validated strictly, stored privately for authorized pharmacy personnel only, and never exposed via public URLs in WhatsApp messages. WhatsApp only receives your Order Reference number noting that a prescription was attached for pharmacist review. We do not use automated AI prescription approval or diagnosis.',
  },
  {
    q: 'Can I pick up my order from the Birauta pharmacy counter instead of delivery?',
    a: 'Yes. At Checkout you can choose Store Pickup at Pokhara Metropolitan City-17, Birauta (Urban Health Centre Chowk), Kaski, or request delivery to your address.',
  },
];

export const POLICIES = {
  privacy: {
    title: 'Privacy Policy',
    updated: '2026',
    sections: [
      {
        heading: '1. Information We Collect',
        body: 'When you register an account, request a pharmacy order, or submit a prescription inquiry, Jaimini Pharmacy collects only the details needed to verify and fulfill your request: full name, mobile number, optional email address, delivery or pickup preference, order notes, and uploaded prescription documents.',
      },
      {
        heading: '2. Private Prescription Storage & Zero Public Links',
        body: 'Uploaded prescriptions (JPG, JPEG, PNG, or PDF up to 10 MB) are validated by file extension and MIME type and stored privately. Prescription files are never exposed through publicly accessible media URLs and are never pasted as downloadable links inside WhatsApp messages. Only authorized Jaimini Pharmacy personnel can inspect prescription documents inside the administrative dashboard.',
      },
      {
        heading: '3. Human-Only Verification',
        body: 'Jaimini Pharmacy does not run automated AI prescription approval, diagnosis, or automated medicine substitution. Every prescription is reviewed directly by qualified pharmacy staff in compliance with Department of Drug Administration (DDA) standards.',
      },
      {
        heading: '4. Retention, Deletion & Contact',
        body: 'Prescription records and customer details are retained solely for healthcare compliance, dispensing verification, and customer support. To request account updates or prescription record deletion, contact Grievance Officer Prakash Thapa at +977 9867887979 or jaiminipharmacy@gmail.com.',
      },
    ],
  },
  terms: {
    title: 'Terms and Conditions',
    updated: '2026',
    sections: [
      {
        heading: '1. Order Status & Pharmacy Verification',
        body: 'All orders submitted through the Jaimini Pharmacy website and WhatsApp (+9779867887979) carry an initial status of Pending Confirmation. Submission does not constitute binding acceptance; an order is confirmed only after Jaimini Pharmacy verifies product availability, final pricing, and applicable legal or prescription requirements.',
      },
      {
        heading: '2. Regulated & Prescription Medicines',
        body: 'Prescription-only and DDA-regulated medicines are never sold unconditionally online. Dispensing requires a valid, legible medical practitioner prescription verified by authorized pharmacy personnel prior to fulfillment.',
      },
      {
        heading: '3. Member Discounts & Pricing',
        body: 'Registered member discounts (proposed at 5% on eligible products) apply strictly once per eligible line item and exclude restricted categories such as prescription-only medicines and regulated infant nutrition. All prices are in Nepalese Rupees (NPR) and remain subject to Nepalese pharmaceutical pricing regulations.',
      },
      {
        heading: '4. Business Registration & Jurisdiction',
        body: 'Jaimini Pharmacy operates at Pokhara Metropolitan City-17, Birauta (Urban Health Centre Chowk), Kaski, Nepal under DDA Registration No. 3820331201818, PAN 126610844, and Kaski Industry Registration No. २९९०१/०८२/०८३.',
      },
    ],
  },
  shipping: {
    title: 'Shipping and Delivery Policy',
    updated: '2026',
    sections: [
      {
        heading: '1. Fulfillment Options',
        body: 'Customers can select Home/Clinic Delivery within Pokhara and surrounding service areas or Store Pickup directly from Jaimini Pharmacy at Urban Health Centre Chowk, Birauta, Pokhara-17.',
      },
      {
        heading: '2. Verification Before Dispatch',
        body: 'Once your WhatsApp order is received, our pharmacy team confirms stock, final payable total, delivery charge (if applicable based on location), and estimated dispatch timing before sending your package.',
      },
      {
        heading: '3. Packaging & Safe Handling',
        body: 'Surgical supplies, medical devices, and healthcare items are packed cleanly and discreetly. Any cold-chain or prescription items are handed over strictly after pharmacist verification and direct customer confirmation.',
      },
    ],
  },
  returns: {
    title: 'Return and Refund Policy',
    updated: '2026',
    sections: [
      {
        heading: '1. Non-Returnable Pharmaceutical & Hygiene Items',
        body: 'For patient safety and DDA compliance, opened medicines, temperature-sensitive items, sterile surgical consumables with broken seals, personal hygiene items, and opened infant nutrition packs cannot be returned once handed over.',
      },
      {
        heading: '2. Eligible Returns & Replacements',
        body: 'If you receive a damaged item, wrong product, manufacturing defect in a medical device, or an item with an incorrect pack size, please notify Jaimini Pharmacy within 24 hours of delivery or pickup on +977 9867887979 with your Order Reference number and original bill.',
      },
      {
        heading: '3. Inspection & Resolution',
        body: 'Verified defective or wrongly dispatched sealed items will be exchanged or refunded directly after inspection at our Birauta counter or coordinated delivery pickup.',
      },
    ],
  },
};
