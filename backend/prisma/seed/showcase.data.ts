export interface CampaignTemplate {
  title: string;
  brief: string;
  type: 'paid' | 'barter';
  contentType: 'reel' | 'post' | 'video' | 'story' | 'mixed';
  budgetRupees?: number;
  productRupees?: number;
  slots: number;
  deliverables: string[];
  minFollowers?: number;
}

export interface BrandProfile {
  name: string;
  category: string;
  city: string;
  bio: string;
  website: string;
  socials: Record<string, string>;
  branches: { name: string; bio: string }[];
  tier: 'verified' | 'trusted' | 'top_brand' | null;
}

export const BRAND_PROFILES: Record<string, Omit<BrandProfile, 'name'>> = {
  'Kaya Cosmetics': {
    category: 'beauty',
    city: 'Mumbai',
    bio: 'Clean, cruelty-free colour and skincare made for Indian skin tones. Dermatologist tested, vegan formulas since 2016.',
    website: 'https://kaya-cosmetics.example.in',
    socials: { instagram: '@kayacosmetics', youtube: '@KayaCosmeticsIN', x: '@kaya_cosmetics' },
    branches: [
      { name: 'Kaya Cosmetics Bandra Studio', bio: 'Our flagship experience studio on Linking Road. Live shade-matching every weekend.' },
      { name: 'Kaya Cosmetics Pro Artists', bio: 'The professional line for bridal and editorial makeup artists.' },
    ],
    tier: 'top_brand',
  },
  'Nomad Threads': {
    category: 'fashion',
    city: 'Delhi',
    bio: 'Handloom-forward streetwear. Every drop is woven with artisan clusters from Bhagalpur, Pochampally and Kutch.',
    website: 'https://nomadthreads.example.in',
    socials: { instagram: '@nomadthreads', youtube: '@NomadThreads' },
    branches: [{ name: 'Nomad Threads Kids', bio: 'Breathable handloom basics for little explorers.' }],
    tier: 'trusted',
  },
  'Boltride EV': {
    category: 'automotive',
    city: 'Bengaluru',
    bio: 'Smart electric scooters built for Indian roads: 140 km real-world range, swappable batteries and 4-year warranty.',
    website: 'https://boltride.example.in',
    socials: { instagram: '@boltride.ev', youtube: '@BoltrideEV', linkedin: 'boltride-ev' },
    branches: [
      { name: 'Boltride Experience Centre Koramangala', bio: 'Test rides, servicing and swaps, 7 days a week.' },
      { name: 'Boltride Fleet', bio: 'EV fleets for quick-commerce and last-mile delivery partners.' },
    ],
    tier: 'trusted',
  },
  PulseFit: {
    category: 'fitness',
    city: 'Hyderabad',
    bio: 'Connected fitness: smart bands, home strength kits and coach-led programmes in 9 Indian languages.',
    website: 'https://pulsefit.example.in',
    socials: { instagram: '@pulsefit.in', youtube: '@PulseFitIndia' },
    branches: [{ name: 'PulseFit Studios Jubilee Hills', bio: 'Boutique HIIT and mobility studio.' }],
    tier: 'verified',
  },
  'Umami Bowls': {
    category: 'food',
    city: 'Pune',
    bio: 'Cloud kitchen serving pan-Asian rice and noodle bowls with Indian soul. 40 kitchens across 6 cities.',
    website: 'https://umamibowls.example.in',
    socials: { instagram: '@umamibowls', youtube: '@UmamiBowls' },
    branches: [{ name: 'Umami Bowls Koregaon Park', bio: 'Dine-in flagship with the full ramen bar.' }],
    tier: 'verified',
  },
  Wanderloom: {
    category: 'travel',
    city: 'Delhi',
    bio: 'Small-group journeys across the Himalaya, North-East and Konkan coast, hosted by local storytellers.',
    website: 'https://wanderloom.example.in',
    socials: { instagram: '@wanderloom.trips', youtube: '@Wanderloom' },
    branches: [{ name: 'Wanderloom Treks', bio: 'Guided Himalayan treks for first-timers and pros.' }],
    tier: null,
  },
  'Zephyr Tech': {
    category: 'tech',
    city: 'Bengaluru',
    bio: 'Audio and wearables engineered in India. ANC earbuds, smartwatches and creator microphones.',
    website: 'https://zephyrtech.example.in',
    socials: { instagram: '@zephyr.tech', youtube: '@ZephyrTech', x: '@zephyrtech_in' },
    branches: [{ name: 'Zephyr Creator Gear', bio: 'Microphones, lights and rigs for creators.' }],
    tier: 'verified',
  },
  'Little Sprout': {
    category: 'parenting',
    city: 'Mumbai',
    bio: 'Paediatrician-approved baby care: plant-based wipes, rash creams and organic cotton essentials.',
    website: 'https://littlesprout.example.in',
    socials: { instagram: '@littlesprout.in', youtube: '@LittleSproutCare' },
    branches: [{ name: 'Little Sprout Mom Circle', bio: 'Community and expert sessions for new parents.' }],
    tier: null,
  },
};

export const EXTRA_BRANDS: BrandProfile[] = [
  {
    name: 'Pixelforge Games',
    category: 'gaming',
    city: 'Pune',
    bio: 'Indie studio behind Raja Rush and Kabaddi Legends. 12M players across India and SEA.',
    website: 'https://pixelforge.example.in',
    socials: { instagram: '@pixelforge.games', youtube: '@PixelforgeGames', x: '@pixelforge' },
    branches: [{ name: 'Kabaddi Legends', bio: 'Official page for Kabaddi Legends, the mobile kabaddi league.' }],
    tier: 'verified',
  },
  {
    name: 'PaisaWise',
    category: 'finance',
    city: 'Bengaluru',
    bio: 'SEBI-registered investment advisory app making mutual funds and SIPs simple for first-time investors.',
    website: 'https://paisawise.example.in',
    socials: { instagram: '@paisawise', youtube: '@PaisaWise', linkedin: 'paisawise' },
    branches: [{ name: 'PaisaWise Academy', bio: 'Free money-skills courses in Hindi, Tamil and Marathi.' }],
    tier: null,
  },
  {
    name: 'Mirra Naturals',
    category: 'beauty',
    city: 'Jaipur',
    bio: 'Ayurveda-inspired clean skincare made in small batches with cold-pressed oils and Rajasthani botanicals.',
    website: 'https://mirranaturals.example.in',
    socials: { instagram: '@mirra.naturals', youtube: '@MirraNaturals' },
    branches: [{ name: 'Mirra Naturals Men', bio: 'Beard oils, face washes and grooming kits for men.' }],
    tier: 'verified',
  },
];

const t = (title: string, brief: string, opts: Partial<CampaignTemplate> = {}): CampaignTemplate => ({
  title,
  brief,
  type: 'paid',
  contentType: 'reel',
  budgetRupees: 60000,
  slots: 5,
  deliverables: ['1 Instagram Reel (30-45s)', '2 Stories with link sticker'],
  ...opts,
});

export const TEMPLATES: Record<string, CampaignTemplate[]> = {
  'Mirra Naturals': [
    t('Kumkumadi night oil 14-day glow', 'Use our Kumkumadi oil every night for two weeks. Share a day 1 and day 14 bare-skin check in natural light.', { budgetRupees: 65000, slots: 6 }),
    t('Ubtan face pack Sunday ritual', 'Film your Sunday self-care ritual with our ubtan pack. Calm, slow and ASMR-friendly.', { budgetRupees: 40000, slots: 8, contentType: 'mixed', deliverables: ['1 Reel', '2 Stories'] }),
    t('Beard oil for first-time growers', 'Honest 3-week review of our beard oil for patchy beards. Weekly progress stories.', { type: 'barter', budgetRupees: undefined, productRupees: 1800, slots: 10, contentType: 'story', deliverables: ['3 Stories over three weeks'] }),
    t('Rose water toner: 3 ways', 'Show three ways to use our rose water toner: makeup setting, cooling mist and toner pad.', { budgetRupees: 50000, slots: 7, contentType: 'post', deliverables: ['1 carousel post', '1 Story'] }),
    t('Clean skincare haul under Rs 999', 'Build a full routine from our range under Rs 999 and explain each step for oily and dry skin.', { budgetRupees: 90000, slots: 5, contentType: 'video', deliverables: ['1 YouTube video (6-10 min)', '1 Reel cut-down'] }),
  ],
  beauty: [
    t('Monsoon Glow Serum launch', 'Show your 7-day routine with the Vitamin C + Niacinamide serum. Natural light, no filters, before/after on day 1 and day 7.', { budgetRupees: 85000, slots: 8 }),
    t('Bridal shade-match challenge', 'Find your perfect foundation shade from our 32-shade range and create a bridal base look. Tag a bride-to-be.', { budgetRupees: 120000, slots: 6, contentType: 'video', deliverables: ['1 YouTube video (6-10 min)', '1 Reel cut-down'] }),
    t('Matte lip edit: 5 looks under Rs 500', 'Style our new matte liquid lipsticks for office, date night, festive, brunch and wedding guest looks.', { budgetRupees: 45000, slots: 10 }),
    t('Sunscreen reapplication habit', 'Make reapplying SPF 50 PA++++ easy and fun. Show it over makeup with our spray.', { budgetRupees: 55000, slots: 8, contentType: 'mixed', deliverables: ['1 Reel', '3 Stories', '1 carousel post'] }),
    t('Kajal that lasts 24 hours', 'A day-in-the-life wear test from morning commute to night out. Honest review only.', { type: 'barter', budgetRupees: undefined, productRupees: 2500, slots: 15, contentType: 'story', deliverables: ['4 Stories over one day'] }),
    t('Festive gift box unboxing', 'Unbox our Diwali gift box and suggest who it is perfect for. ASMR-style audio welcome.', { budgetRupees: 70000, slots: 6 }),
    t('Hair-fall routine with Onion Shampoo', 'Document a 4-week routine. Weekly check-in stories plus a final reel.', { budgetRupees: 95000, slots: 5, contentType: 'mixed', deliverables: ['4 Stories', '1 final Reel'] }),
  ],
  fashion: [
    t('Handloom Monday office looks', 'Style 3 office outfits using Nomad handloom shirts and kurtas. Mention the artisan cluster.', { budgetRupees: 65000, slots: 8 }),
    t('Street-style Diwali drop', 'Create a festive street look with our block-print co-ords. Shoot outdoors, golden hour preferred.', { budgetRupees: 90000, slots: 6 }),
    t('Capsule wardrobe: 10 pieces, 30 looks', 'Carousel and reel showing 30 outfits from 10 Nomad pieces.', { budgetRupees: 110000, slots: 4, contentType: 'mixed', deliverables: ['1 carousel (10 slides)', '1 Reel'] }),
    t('Sneaker x saree styling', 'Pair our cotton sarees with sneakers for everyday wear. Fun, confident, Gen-Z tone.', { budgetRupees: 50000, slots: 10 }),
    t('Thrift-to-treasure upcycling', 'Upcycle an old Nomad piece and tell its story. Sustainability angle.', { type: 'barter', budgetRupees: undefined, productRupees: 4000, slots: 12, contentType: 'post', deliverables: ['1 carousel post'] }),
    t('Monsoon layering lookbook', 'Light jackets and quick-dry pants for rainy commutes.', { budgetRupees: 60000, slots: 6 }),
  ],
  automotive: [
    t('100 km on one charge challenge', 'Ride the Boltride S2 for a full day in your city and show the range left. Real roads, real traffic.', { budgetRupees: 150000, slots: 5, contentType: 'video', deliverables: ['1 YouTube video (8-12 min)', '1 Reel'] }),
    t('Battery swap in 90 seconds', 'Film a swap at any Boltride station. Show the app flow and timing.', { budgetRupees: 40000, slots: 10 }),
    t('Monthly savings vs petrol', 'Compare a month of commuting costs, petrol vs Boltride. Clear numbers on screen.', { budgetRupees: 75000, slots: 6, contentType: 'mixed', deliverables: ['1 Reel', '1 carousel with numbers'] }),
    t('College commute with Boltride', 'Students: show your campus commute and parking hacks.', { budgetRupees: 35000, slots: 15, minFollowers: 5000 }),
    t('Night ride safety features', 'Show headlights, regen braking and SOS features on a night ride.', { budgetRupees: 60000, slots: 5 }),
    t('Delivery partner day-in-life', 'Follow a quick-commerce rider using Boltride Fleet for a shift.', { budgetRupees: 80000, slots: 4, contentType: 'video', deliverables: ['1 long-form video', '2 Shorts'] }),
  ],
  fitness: [
    t('21-day PulseFit band challenge', 'Track steps, sleep and heart rate for 21 days. Weekly progress stories and a final reel.', { budgetRupees: 90000, slots: 8, contentType: 'mixed', deliverables: ['3 Stories per week', '1 final Reel'] }),
    t('Home strength in 20 minutes', 'Use the PulseFit kettlebell kit for a full-body routine anyone can follow.', { budgetRupees: 60000, slots: 8 }),
    t('Yoga for desk workers', 'A 10-minute desk-break flow. Calm, beginner friendly.', { budgetRupees: 40000, slots: 10 }),
    t('Run club Sunday', 'Host or join a 5K run with friends wearing PulseFit bands.', { budgetRupees: 55000, slots: 6 }),
    t('Protein on a budget', 'Show 3 high-protein Indian meals under Rs 100 with PulseFit coach tips.', { type: 'barter', budgetRupees: undefined, productRupees: 3500, slots: 12, contentType: 'post', deliverables: ['1 carousel post'] }),
    t('Mobility for gamers', 'Wrist, neck and back mobility routine for long gaming sessions.', { budgetRupees: 45000, slots: 6 }),
  ],
  food: [
    t('Ramen night at home', 'Order the Tonkotsu ramen kit and turn it into a cosy date-night reel.', { budgetRupees: 40000, slots: 10 }),
    t('Office lunch bowl review', 'Honest taste test of 3 bowls during a work lunch break.', { budgetRupees: 30000, slots: 15, contentType: 'story', deliverables: ['3 Stories'] }),
    t('Spicy challenge: Ghost Pepper Bowl', 'Try our hottest bowl on camera. Bonus: a friend joins in.', { budgetRupees: 55000, slots: 8 }),
    t('Healthy bowls under 500 kcal', 'Show macros and taste for 2 bowls from the Lean range.', { budgetRupees: 45000, slots: 6 }),
    t('Late-night cravings in Pune', 'Show your 1 AM study or work session fuelled by Umami Bowls.', { type: 'barter', budgetRupees: undefined, productRupees: 1500, slots: 20, contentType: 'story', deliverables: ['2 Stories'] }),
    t('Cook-along with our chef', 'Recreate our Thai basil bowl with the chef recipe card. Side-by-side comparison.', { budgetRupees: 65000, slots: 4, contentType: 'video', deliverables: ['1 YouTube video', '1 Reel'] }),
  ],
  travel: [
    t('Spiti winter expedition', '8-day hosted trip. Document stays, food and people. Respectful, slow-travel storytelling.', { type: 'barter', budgetRupees: undefined, productRupees: 65000, slots: 3, contentType: 'video', deliverables: ['1 vlog', '3 Reels', 'Daily Stories'] }),
    t('Meghalaya living root bridges', 'Hike to Nongriat with our local host and share sustainable travel tips.', { budgetRupees: 85000, slots: 3, contentType: 'mixed', deliverables: ['2 Reels', '1 carousel'] }),
    t('Konkan coast weekend under Rs 10k', 'Plan a budget-friendly weekend from Mumbai with Wanderloom.', { budgetRupees: 45000, slots: 6 }),
    t('First trek: Kedarkantha guide', 'For first-timers: packing, fitness prep and summit day.', { budgetRupees: 60000, slots: 4, contentType: 'video', deliverables: ['1 YouTube video', '1 Reel'] }),
    t('Solo female travel safety tips', 'Share honest safety tips from a Wanderloom small-group trip.', { budgetRupees: 70000, slots: 4 }),
    t('Homestay hosts of Ladakh', 'Profile a homestay family. Human stories over scenery.', { budgetRupees: 55000, slots: 3, contentType: 'post', deliverables: ['1 carousel (8 slides)'] }),
  ],
  tech: [
    t('Zephyr Buds Pro ANC test', 'Test noise cancelling in metro, traffic and office. Show the transparency mode too.', { budgetRupees: 90000, slots: 8 }),
    t('Creator mic shootout', 'Compare Zephyr Mic One vs your phone mic in 3 settings.', { budgetRupees: 75000, slots: 6, contentType: 'video', deliverables: ['1 YouTube video', '1 Short'] }),
    t('Smartwatch for students', 'Show study timers, reminders and battery life over a college week.', { budgetRupees: 50000, slots: 10 }),
    t('Desk setup makeover', 'Upgrade your desk with Zephyr gear. Before/after reveal.', { budgetRupees: 85000, slots: 5 }),
    t('Unboxing in 30 seconds', 'Fast, punchy unboxing of the Zephyr Watch 3.', { type: 'barter', budgetRupees: undefined, productRupees: 6999, slots: 15, deliverables: ['1 Reel'] }),
    t('Gaming with zero lag', 'Show low-latency game mode on Zephyr Buds while gaming.', { budgetRupees: 60000, slots: 6 }),
  ],
  parenting: [
    t('Newborn bag essentials', 'Pack a hospital or day-out bag with Little Sprout essentials. Practical and calm.', { budgetRupees: 50000, slots: 8 }),
    t('Rash-free monsoon routine', 'Show your baby care routine for humid months with our rash cream.', { budgetRupees: 45000, slots: 8 }),
    t('Dad duty: bath time', 'Dads take over bath time with Little Sprout wash. Wholesome and fun.', { budgetRupees: 40000, slots: 6 }),
    t('Organic cotton swaddle review', 'Honest 2-week review of our swaddles and sleep suits.', { type: 'barter', budgetRupees: undefined, productRupees: 3000, slots: 15, contentType: 'post', deliverables: ['1 carousel post'] }),
    t('First foods with Dr. Mehta', 'Co-create a first-foods guide with our paediatrician partner.', { budgetRupees: 80000, slots: 3, contentType: 'video', deliverables: ['1 long-form video', '1 Reel'] }),
    t('Travel with toddlers', 'Tips for a road trip with a toddler, Little Sprout on-the-go kit included.', { budgetRupees: 55000, slots: 5 }),
  ],
  gaming: [
    t('Kabaddi Legends season 3 launch', 'Stream your first 10 matches of the new season. Show the new raider abilities.', { budgetRupees: 120000, slots: 6, contentType: 'video', deliverables: ['1 live stream (60 min)', '2 Shorts'] }),
    t('Raja Rush speedrun', 'Attempt the fastest Chapter 1 run and share your best route.', { budgetRupees: 50000, slots: 8 }),
    t('Squad up: 4-player co-op', 'Play with your squad and capture the funniest moments.', { budgetRupees: 70000, slots: 5 }),
    t('Beginner tips in Hindi', 'A 5-minute beginner guide for Kabaddi Legends in Hindi.', { budgetRupees: 45000, slots: 6, contentType: 'video', deliverables: ['1 YouTube video'] }),
    t('Fan art contest', 'Draw your favourite Raja Rush hero and share the process.', { type: 'barter', budgetRupees: undefined, productRupees: 2000, slots: 20, contentType: 'post', deliverables: ['1 post'] }),
    t('Mobile setup for pro play', 'Show your sensitivity settings, HUD and phone cooling hacks.', { budgetRupees: 55000, slots: 6 }),
  ],
  finance: [
    t('My first SIP at 22', 'Explain how you started a Rs 1,000 SIP using PaisaWise. No return promises; follow the disclosure script.', { budgetRupees: 80000, slots: 6 }),
    t('Budgeting a Rs 30k salary', 'Show a realistic 50-30-20 budget for a first job salary.', { budgetRupees: 60000, slots: 8, contentType: 'post', deliverables: ['1 carousel (8 slides)'] }),
    t('Emergency fund explained in 60s', 'A crisp reel on why and how to build an emergency fund.', { budgetRupees: 45000, slots: 8 }),
    t('Tax-saving basics before March', 'Explain 80C options neutrally and how to track them in the app.', { budgetRupees: 70000, slots: 5, contentType: 'video', deliverables: ['1 YouTube video', '1 Reel'] }),
    t('Money talk with parents', 'A light-hearted conversation with your parents about saving habits.', { budgetRupees: 65000, slots: 5 }),
    t('Myth vs fact: mutual funds', 'Bust 3 common myths with clear on-screen facts.', { budgetRupees: 50000, slots: 6 }),
  ],
};
