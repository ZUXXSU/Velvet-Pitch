export const CATEGORIES = [
  'fashion',
  'food',
  'gaming',
  'beauty',
  'tech',
  'fitness',
  'travel',
  'lifestyle',
  'finance',
  'parenting',
  'automotive',
  'education',
] as const;

export const CATEGORY_TAGS: Record<string, string[]> = {
  fashion: ['ootd', 'menswear', 'streetstyle', 'fashionindia', 'styleinspo', 'mumbaistyle', 'lookbook', 'festivelook', 'sustainablefashion', 'thriftfinds'],
  food: ['foodindia', 'southindianfood', 'bangalorefood', 'homecooking', 'streetfood', 'recipereels', 'foodblogger', 'filtercoffee', 'dosa', 'healthyeating'],
  gaming: ['gamingindia', 'esportsindia', 'bgmi', 'valorantindia', 'fpsgaming', 'gamingsetup', 'streamer', 'pcgaming', 'gameplay', 'gamingcommunity'],
  beauty: ['skincareindia', 'glowup', 'kbeauty', 'serumtalk', 'minimalskincare', 'dermtok', 'skinfluencer', 'barrierrepair', 'activesskincare', 'retinolseason', 'sunscreendaily', 'makeupindia'],
  tech: ['techindia', 'devlife', 'productivity', 'desksetup', 'coding', 'mechanicalkeyboard', 'gadgets', 'techreview', 'aitools', 'workflow'],
  fitness: ['homeworkout', 'hiit', 'mobility', 'fitnessindia', 'fitgirl', 'yoga', 'strengthtraining', 'workoutmotivation', 'stretching', 'healthylifestyle'],
  travel: ['incredibleindia', 'solotravel', 'offbeatindia', 'spiti', 'himalayas', 'roadtrip', 'travelgram', 'backpacking', 'northeastindia', 'travelindia'],
  lifestyle: ['slowliving', 'coastalliving', 'keralagram', 'morningroutine', 'minimalism', 'journaling', 'homedecor', 'selfcare', 'aesthetic', 'dailyvlog'],
  finance: ['personalfinance', 'moneytips', 'investing', 'stockmarketindia', 'mutualfunds', 'genzmoney', 'budgeting', 'sipinvestment', 'financialfreedom', 'taxsaving'],
  parenting: ['momlife', 'toddlerlife', 'parentingtips', 'indianmom', 'toddleractivities', 'momblogger', 'kidsfood', 'motherhood', 'parentinghacks', 'babyfood'],
  automotive: ['evindia', 'carreview', 'electricvehicle', 'superbikes', 'autoindia', 'testdrive', 'carsofinstagram', 'bikelife', 'performancecars', 'roadtest'],
  education: ['upsc', 'studygram', 'studytips', 'upscpreparation', 'studymotivation', 'booksofinstagram', 'examprep', 'notesaesthetic', 'learnwithme', 'studywithme'],
};

export const GLOBAL_TAGS = ['festiveglow', 'weddingprep', 'diwali2026', 'reelsindia', 'instagood', 'explorepage', 'trending', 'collab', 'madeinindia', 'creatorsofinstagram'];

export const CAPTION_LINES: Record<string, string[]> = {
  fashion: ['Three ways to style one overshirt', 'Monsoon fits that actually work', 'Fit check before the weekend', 'Thrifted everything in this look', 'Editorial mood, street budget'],
  food: ['Sunday breakfast thali, slow and easy', 'Crispiest ghee roast at home', 'Filter coffee ritual', 'Street food crawl in VV Puram', 'One-pot sambar in 20 minutes'],
  gaming: ['Clutch of the week', 'New sensitivity settings, try these', 'Ranked grind tonight', 'Setup tour 2026', 'Tournament highlights'],
  beauty: ['Barrier repair routine that saved my skin', 'Sunscreen reapplication over makeup', 'Serum layering 101', 'Unfiltered skin texture talk', 'Retinol mistakes to avoid'],
  tech: ['My terminal setup in 60 seconds', 'Keyboard sound test', 'Five AI tools I use daily', 'Desk upgrade under budget', 'Automate your morning standup'],
  fitness: ['10-minute mobility flow', 'No-equipment HIIT for small rooms', 'Stretch with me', 'Form check: Bulgarian split squats', 'Recovery day routine'],
  travel: ['Spiti on a shoestring', 'Sunrise at a village nobody visits', 'Packing light for 14 days', 'Night bus diaries', 'Offbeat homestays you will love'],
  lifestyle: ['Slow mornings by the backwaters', 'What I eat on a quiet Sunday', 'Journaling prompts for the week', 'Coastal home tour', 'A day without my phone'],
  finance: ['SIP vs lump sum explained', 'How I split my first salary', 'Tax saving checklist', 'Emergency fund math', 'Credit card traps to avoid'],
  parenting: ['Toddler snack ideas that work', 'Bedtime routine that finally worked', 'Rainy day activities at home', 'Lunchbox prep for the week', 'Screen-time rules we follow'],
  automotive: ['0-60 in city traffic', 'EV road trip range test', 'Long-term ownership review', 'First ride impressions', 'Charging network check'],
  education: ['How I revise current affairs', 'Study desk essentials', 'Answer writing practice', 'My UPSC timetable', 'Notes system that sticks'],
};

export const FIRST_NAMES = [
  'Aditi', 'Arjun', 'Kavya', 'Rahul', 'Sneha', 'Vivek', 'Pooja', 'Nikhil', 'Tanvi', 'Siddharth', 'Riya', 'Harsh', 'Ananya', 'Kunal', 'Diya',
  'Aman', 'Isha', 'Varun', 'Shruti', 'Pranav', 'Nandini', 'Rohan', 'Aisha', 'Kabir', 'Trisha', 'Manav', 'Zoya', 'Dev', 'Lavanya', 'Om',
  'Sana', 'Yuvraj', 'Charu', 'Ishaan', 'Mitali', 'Farhan', 'Gauri', 'Parth', 'Rhea', 'Tejas', 'Avni', 'Sameer', 'Juhi', 'Neel', 'Bhavya',
];

export const LAST_NAMES = [
  'Sharma', 'Verma', 'Iyer', 'Menon', 'Reddy', 'Gupta', 'Shah', 'Das', 'Ghosh', 'Pillai', 'Chopra', 'Bhat', 'Kulkarni', 'Naidu', 'Saxena',
  'Agarwal', 'Bose', 'Chatterjee', 'Hegde', 'Joshi', 'Khanna', 'Mishra', 'Nair', 'Pandey', 'Rao', 'Sinha', 'Thakur', 'Varma', 'Yadav', 'Zaveri',
];

export const HANDLE_SUFFIX: Record<string, string[]> = {
  fashion: ['styles', 'wears', 'fits', 'closet'],
  food: ['eats', 'kitchen', 'bites', 'cooks'],
  gaming: ['plays', 'gg', 'games', 'live'],
  beauty: ['glow', 'skin', 'beauty', 'blush'],
  tech: ['tech', 'codes', 'builds', 'dev'],
  fitness: ['fit', 'moves', 'lifts', 'flow'],
  travel: ['travels', 'wanders', 'roams', 'trails'],
  lifestyle: ['diaries', 'days', 'life', 'home'],
  finance: ['money', 'finance', 'invests', 'paisa'],
  parenting: ['mom', 'dad', 'parents', 'littleones'],
  automotive: ['drives', 'rides', 'garage', 'motors'],
  education: ['learns', 'studies', 'notes', 'reads'],
};

export const COMPETITOR_HANDLES: Array<{ username: string; name: string; category: string; followers: number }> = [
  { username: 'dermaishaa', name: 'Dr. Aisha Derma', category: 'beauty', followers: 412000 },
  { username: 'simar.skinlab', name: 'Simar Skin Lab', category: 'beauty', followers: 268000 },
  { username: 'rheaskincoach', name: 'Rhea Skin Coach', category: 'beauty', followers: 198000 },
  { username: 'nikitaglow', name: 'Nikita Glow', category: 'beauty', followers: 151000 },
];

export const BRANDS = ['Nomad Threads', 'Zephyr Tech', 'Boltride EV', 'Umami Bowls', 'Kaya Cosmetics', 'Little Sprout', 'PulseFit', 'Wanderloom'];

export const CITIES: Array<{ city: string; state: string; weight: number }> = [
  { city: 'Mumbai', state: 'Maharashtra', weight: 10 },
  { city: 'Delhi', state: 'Delhi', weight: 10 },
  { city: 'Bengaluru', state: 'Karnataka', weight: 9 },
  { city: 'Hyderabad', state: 'Telangana', weight: 7 },
  { city: 'Chennai', state: 'Tamil Nadu', weight: 7 },
  { city: 'Kolkata', state: 'West Bengal', weight: 6 },
  { city: 'Pune', state: 'Maharashtra', weight: 6 },
  { city: 'Ahmedabad', state: 'Gujarat', weight: 5 },
  { city: 'Jaipur', state: 'Rajasthan', weight: 4 },
  { city: 'Lucknow', state: 'Uttar Pradesh', weight: 4 },
  { city: 'Surat', state: 'Gujarat', weight: 3 },
  { city: 'Kochi', state: 'Kerala', weight: 3 },
  { city: 'Chandigarh', state: 'Chandigarh', weight: 3 },
  { city: 'Indore', state: 'Madhya Pradesh', weight: 3 },
  { city: 'Nagpur', state: 'Maharashtra', weight: 3 },
  { city: 'Bhopal', state: 'Madhya Pradesh', weight: 2 },
  { city: 'Patna', state: 'Bihar', weight: 2 },
  { city: 'Gurugram', state: 'Haryana', weight: 3 },
  { city: 'Noida', state: 'Uttar Pradesh', weight: 3 },
  { city: 'Thiruvananthapuram', state: 'Kerala', weight: 2 },
  { city: 'Coimbatore', state: 'Tamil Nadu', weight: 2 },
  { city: 'Visakhapatnam', state: 'Andhra Pradesh', weight: 2 },
  { city: 'Vadodara', state: 'Gujarat', weight: 2 },
  { city: 'Ludhiana', state: 'Punjab', weight: 2 },
  { city: 'Amritsar', state: 'Punjab', weight: 1 },
  { city: 'Guwahati', state: 'Assam', weight: 2 },
  { city: 'Bhubaneswar', state: 'Odisha', weight: 2 },
  { city: 'Dehradun', state: 'Uttarakhand', weight: 1 },
  { city: 'Mysuru', state: 'Karnataka', weight: 1 },
  { city: 'Mangaluru', state: 'Karnataka', weight: 1 },
  { city: 'Madurai', state: 'Tamil Nadu', weight: 1 },
  { city: 'Nashik', state: 'Maharashtra', weight: 1 },
  { city: 'Aurangabad', state: 'Maharashtra', weight: 1 },
  { city: 'Rajkot', state: 'Gujarat', weight: 1 },
  { city: 'Kanpur', state: 'Uttar Pradesh', weight: 1 },
  { city: 'Varanasi', state: 'Uttar Pradesh', weight: 1 },
  { city: 'Ranchi', state: 'Jharkhand', weight: 1 },
  { city: 'Raipur', state: 'Chhattisgarh', weight: 1 },
  { city: 'Jodhpur', state: 'Rajasthan', weight: 1 },
  { city: 'Udaipur', state: 'Rajasthan', weight: 1 },
  { city: 'Goa', state: 'Goa', weight: 1 },
  { city: 'Shillong', state: 'Meghalaya', weight: 1 },
  { city: 'Siliguri', state: 'West Bengal', weight: 1 },
  { city: 'Jammu', state: 'Jammu and Kashmir', weight: 1 },
  { city: 'Srinagar', state: 'Jammu and Kashmir', weight: 1 },
  { city: 'Vijayawada', state: 'Andhra Pradesh', weight: 1 },
  { city: 'Thrissur', state: 'Kerala', weight: 1 },
  { city: 'Hubballi', state: 'Karnataka', weight: 1 },
  { city: 'Agra', state: 'Uttar Pradesh', weight: 1 },
  { city: 'Meerut', state: 'Uttar Pradesh', weight: 1 },
];

export const COUNTRIES_DIASPORA = ['AE', 'US', 'GB', 'CA', 'SA', 'AU', 'SG', 'QA', 'KW', 'OM', 'BH', 'NP', 'BD', 'LK', 'MY', 'DE', 'NZ', 'IE', 'NL', 'FR', 'IT', 'JP', 'ZA', 'KE', 'PK', 'ID', 'TH', 'PH', 'HK', 'CH', 'SE', 'NO', 'DK', 'BE', 'ES', 'PT', 'PL', 'TR', 'EG', 'NG', 'BR', 'MX', 'AR', 'KR', 'VN', 'FI', 'AT'];

export const AGE_BUCKETS = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+'];

export const AGE_PROFILE: Record<string, number[]> = {
  gaming: [0.12, 0.48, 0.28, 0.08, 0.03, 0.007, 0.003],
  education: [0.08, 0.52, 0.3, 0.07, 0.02, 0.007, 0.003],
  finance: [0.02, 0.34, 0.42, 0.15, 0.05, 0.015, 0.005],
  parenting: [0.01, 0.12, 0.52, 0.27, 0.06, 0.015, 0.005],
  automotive: [0.04, 0.3, 0.4, 0.18, 0.06, 0.015, 0.005],
  default: [0.05, 0.38, 0.37, 0.13, 0.05, 0.015, 0.005],
};

export const FEMALE_SHARE: Record<string, number> = {
  beauty: 0.72,
  parenting: 0.78,
  fashion: 0.42,
  food: 0.55,
  gaming: 0.18,
  tech: 0.24,
  fitness: 0.58,
  travel: 0.46,
  lifestyle: 0.64,
  finance: 0.3,
  automotive: 0.12,
  education: 0.47,
};

export const SAVE_SHARE_RATES: Record<string, { save: number; share: number }> = {
  finance: { save: 0.045, share: 0.02 },
  education: { save: 0.05, share: 0.018 },
  food: { save: 0.035, share: 0.015 },
  beauty: { save: 0.03, share: 0.012 },
  fitness: { save: 0.03, share: 0.01 },
  tech: { save: 0.025, share: 0.012 },
  travel: { save: 0.028, share: 0.014 },
  parenting: { save: 0.03, share: 0.016 },
  gaming: { save: 0.008, share: 0.022 },
  fashion: { save: 0.02, share: 0.01 },
  lifestyle: { save: 0.018, share: 0.012 },
  automotive: { save: 0.012, share: 0.014 },
};

export const COMMENT_TEXTS = [
  'This is so helpful, thank you!',
  'Saving this for later',
  'Where did you get this?',
  'Need a part 2 please',
  'Tried it and it works',
  'Love the vibe here',
  'Can you share the link?',
  'Absolutely stunning',
  'This made my day',
  'How long did this take?',
  'Finally someone said it',
  'Underrated content',
  'Tagging my friend right now',
  'What camera do you use?',
  'Big fan from Pune',
  'Please do a full review',
  'Obsessed with this',
  'Quality content as always',
  'Is this available in Delhi?',
  'More videos like this please',
];
