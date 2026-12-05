export const FIRST_NAMES = [
  'Aditi', 'Anjali', 'Arjun', 'Bhavna', 'Chaitanya', 'Deepak', 'Divya', 'Esha', 'Farhan', 'Gauri',
  'Harsh', 'Ira', 'Jaideep', 'Kavya', 'Kunal', 'Lakshmi', 'Manish', 'Meghna', 'Nikhil', 'Nisha',
  'Omkar', 'Pallavi', 'Pranav', 'Rhea', 'Rahul', 'Sana', 'Saurabh', 'Shreya', 'Tanvi', 'Uday',
  'Vaishnavi', 'Varun', 'Yamini', 'Zoya', 'Abhinav', 'Bhumika', 'Charu', 'Dev', 'Fatima', 'Gopal',
  'Hina', 'Ishaan', 'Jyoti', 'Karan', 'Leela', 'Mohit', 'Nandini', 'Parth', 'Radhika', 'Siddharth',
];

export const LAST_NAMES = [
  'Agarwal', 'Bhatt', 'Chopra', 'Desai', 'Dutta', 'Fernandes', 'Gill', 'Hegde', 'Iyer', 'Jain',
  'Kapoor', 'Khan', 'Kulkarni', 'Mishra', 'Nair', 'Pillai', 'Reddy', 'Saxena', 'Sethi', 'Shah',
  'Sinha', 'Thakur', 'Trivedi', 'Varma', 'Verma', 'Yadav', 'Banerjee', 'Chatterjee', 'Menon', 'Patel',
];

export const HANDLE_SUFFIX: Record<string, string[]> = {
  fashion: ['styles', 'wears', 'ootd'],
  beauty: ['glows', 'beauty', 'skin'],
  tech: ['tech', 'gadgets', 'bytes'],
  food: ['eats', 'bites', 'kitchen'],
  fitness: ['fit', 'moves', 'lifts'],
  travel: ['roams', 'trails', 'wanders'],
  gaming: ['plays', 'gg', 'streams'],
  finance: ['money', 'invests', 'wealth'],
  parenting: ['moms', 'parents', 'tots'],
  automotive: ['rides', 'drives', 'garage'],
  lifestyle: ['living', 'diaries', 'daily'],
  education: ['learns', 'reads', 'studies'],
};

export const EXTRA_CREATOR_CATEGORIES: Array<[string, number]> = [
  ['beauty', 7],
  ['fashion', 6],
  ['food', 6],
  ['tech', 5],
  ['fitness', 5],
  ['lifestyle', 4],
  ['travel', 2],
  ['gaming', 1],
  ['finance', 1],
  ['parenting', 1],
  ['automotive', 1],
  ['education', 1],
];

export const EXTRA_TIER_PLAN: Array<[string, number]> = [
  ['nano', 12],
  ['micro', 14],
  ['macro', 8],
  ['mega', 4],
  ['celebrity', 2],
];

export interface CityRow {
  name: string;
  state: string;
  tier: number;
}

export const BASE_CITIES: CityRow[] = [
  { name: 'Mumbai', state: 'Maharashtra', tier: 1 },
  { name: 'Delhi', state: 'Delhi', tier: 1 },
  { name: 'Bengaluru', state: 'Karnataka', tier: 1 },
  { name: 'Hyderabad', state: 'Telangana', tier: 1 },
  { name: 'Chennai', state: 'Tamil Nadu', tier: 1 },
  { name: 'Pune', state: 'Maharashtra', tier: 1 },
  { name: 'Kolkata', state: 'West Bengal', tier: 1 },
  { name: 'Ahmedabad', state: 'Gujarat', tier: 2 },
  { name: 'Jaipur', state: 'Rajasthan', tier: 2 },
  { name: 'Lucknow', state: 'Uttar Pradesh', tier: 2 },
  { name: 'Indore', state: 'Madhya Pradesh', tier: 2 },
  { name: 'Kochi', state: 'Kerala', tier: 2 },
  { name: 'Nagpur', state: 'Maharashtra', tier: 2 },
  { name: 'Bhopal', state: 'Madhya Pradesh', tier: 2 },
  { name: 'Guwahati', state: 'Assam', tier: 3 },
  { name: 'Ranchi', state: 'Jharkhand', tier: 3 },
];

export const EXTRA_CITIES: CityRow[] = [
  { name: 'Surat', state: 'Gujarat', tier: 2 },
  { name: 'Vadodara', state: 'Gujarat', tier: 2 },
  { name: 'Chandigarh', state: 'Chandigarh', tier: 2 },
  { name: 'Coimbatore', state: 'Tamil Nadu', tier: 2 },
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', tier: 2 },
  { name: 'Patna', state: 'Bihar', tier: 2 },
  { name: 'Bhubaneswar', state: 'Odisha', tier: 2 },
  { name: 'Thiruvananthapuram', state: 'Kerala', tier: 2 },
  { name: 'Nashik', state: 'Maharashtra', tier: 2 },
  { name: 'Mysuru', state: 'Karnataka', tier: 3 },
  { name: 'Dehradun', state: 'Uttarakhand', tier: 3 },
  { name: 'Raipur', state: 'Chhattisgarh', tier: 3 },
  { name: 'Jodhpur', state: 'Rajasthan', tier: 3 },
  { name: 'Amritsar', state: 'Punjab', tier: 3 },
  { name: 'Shillong', state: 'Meghalaya', tier: 3 },
  { name: 'Siliguri', state: 'West Bengal', tier: 3 },
];

export const CITY_WEIGHTS: Array<[string, number]> = [
  ['Mumbai', 9], ['Delhi', 9], ['Bengaluru', 8], ['Hyderabad', 5], ['Chennai', 5], ['Pune', 5], ['Kolkata', 4],
  ['Ahmedabad', 3], ['Jaipur', 3], ['Lucknow', 3], ['Indore', 2], ['Kochi', 3], ['Nagpur', 2], ['Bhopal', 2],
  ['Guwahati', 2], ['Ranchi', 1], ['Surat', 2], ['Vadodara', 1], ['Chandigarh', 2], ['Coimbatore', 2],
  ['Visakhapatnam', 1], ['Patna', 1], ['Bhubaneswar', 1], ['Thiruvananthapuram', 1], ['Nashik', 1],
  ['Mysuru', 1], ['Dehradun', 1], ['Raipur', 1], ['Jodhpur', 1], ['Amritsar', 1], ['Shillong', 1], ['Siliguri', 1],
];

export const STATE_LANGUAGES: Record<string, string[]> = {
  Maharashtra: ['mr', 'hi', 'en'],
  Delhi: ['hi', 'en', 'pa'],
  Karnataka: ['kn', 'en', 'hi'],
  Telangana: ['te', 'hi', 'en'],
  'Tamil Nadu': ['ta', 'en'],
  'West Bengal': ['bn', 'hi', 'en'],
  Gujarat: ['gu', 'hi', 'en'],
  Rajasthan: ['hi', 'en'],
  'Uttar Pradesh': ['hi', 'en', 'ur'],
  'Madhya Pradesh': ['hi', 'en'],
  Kerala: ['ml', 'en'],
  Assam: ['as', 'en', 'hi'],
  Jharkhand: ['hi', 'en'],
  Chandigarh: ['pa', 'hi', 'en'],
  'Andhra Pradesh': ['te', 'en', 'hi'],
  Bihar: ['hi', 'en'],
  Odisha: ['or', 'en', 'hi'],
  Uttarakhand: ['hi', 'en'],
  Chhattisgarh: ['hi', 'en'],
  Punjab: ['pa', 'hi', 'en'],
  Meghalaya: ['en', 'as'],
};

export const LANGUAGE_NAME_TO_CODE: Record<string, string> = {
  English: 'en',
  Hindi: 'hi',
  Marathi: 'mr',
  Tamil: 'ta',
  Telugu: 'te',
  Kannada: 'kn',
  Bengali: 'bn',
  Malayalam: 'ml',
  Gujarati: 'gu',
  Punjabi: 'pa',
  Odia: 'or',
  Assamese: 'as',
  Urdu: 'ur',
};

export const STATE_CODES: Record<string, string> = {
  Maharashtra: '27',
  Delhi: '07',
  Karnataka: '29',
  Telangana: '36',
  'Tamil Nadu': '33',
  'West Bengal': '19',
  Gujarat: '24',
  Rajasthan: '08',
  'Uttar Pradesh': '09',
  'Madhya Pradesh': '23',
  Kerala: '32',
  Assam: '18',
  Jharkhand: '20',
};

export const CATEGORY_TAGS: Record<string, string[]> = {
  fashion: ['ootd', 'mensfashion', 'streetstyle', 'styleinspo', 'indianfashion', 'thrifthaul', 'lookbook', 'fashionreels', 'capsulewardrobe', 'minimalstyle'],
  beauty: ['skincareindia', 'glowup', 'kbeauty', 'serumtalk', 'minimalskincare', 'dermtok', 'makeupreels', 'grwm', 'haircareindia', 'selfcaresunday'],
  tech: ['techreview', 'unboxing', 'gadgetsindia', 'smartphones', 'techtips', 'budgettech', 'laptoplife', 'aiwithme', 'desksetup', 'wearables'],
  food: ['foodiesofindia', 'streetfoodindia', 'homecooking', 'southindianfood', 'recipereels', 'foodvlog', 'chaiwithme', 'biryanilove', 'cafehopping', 'mealprep'],
  fitness: ['fitnessindia', 'homeworkout', 'gymmotivation', 'yogaeveryday', 'weightlossjourney', 'proteinpower', 'runningclub', 'mobilitymonday', 'fitfam', 'calisthenics'],
  travel: ['travelindia', 'hillstations', 'roadtripindia', 'backpackerlife', 'wanderlust', 'solotravel', 'traveltips', 'hiddengems', 'monsoontrip', 'weekendgetaway'],
  gaming: ['bgmi', 'valorantindia', 'gamingreels', 'esportsindia', 'pcgaming', 'mobilegaming', 'gamerlife', 'streamerindia', 'gtaonline', 'indiegames'],
  finance: ['moneytalks', 'sipinvesting', 'stockmarketindia', 'personalfinance', 'taxsaving', 'financialfreedom', 'mutualfunds', 'budgeting101', 'creditcards', 'sidehustle'],
  parenting: ['momlife', 'parentingtips', 'newbornessentials', 'toddlerlife', 'kidsactivities', 'mommyandme', 'babyfood', 'schoolreadiness', 'familytime', 'dadlife'],
  automotive: ['evindia', 'bikelife', 'roadtest', 'carsofindia', 'longride', 'electricscooter', 'superbikes', 'carreview', 'autoexpo', 'ridersofindia'],
  lifestyle: ['dayinmylife', 'slowliving', 'homedecorindia', 'plantparent', 'journaling', 'minimalistliving', 'morningroutine', 'bookstagram', 'mindfulness', 'cozyhome'],
  education: ['studywithme', 'upscprep', 'careerguidance', 'booktok', 'studytips', 'examprep', 'learnenglish', 'edtechindia', 'scholarships', 'codingforbeginners'],
};

export const GLOBAL_TAGS: Array<[string, number, number]> = [
  ['reels', 1.1, 30],
  ['trending', 0.9, 22],
  ['viral', 0.85, 18],
  ['explorepage', 0.95, 16],
  ['indiancreator', 1.05, 14],
  ['instagood', 0.9, 10],
];

export const SPONSORED_TAGS = ['collab', 'ad'];

export const TAG_EFFECTS = [1.55, 1.35, 1.15, 1.05, 1, 1, 0.97, 0.92, 0.85, 0.8];

export const BRAND_TITLES: Record<string, string[]> = {
  beauty: ['Monsoon Skin Reset', 'Glow Serum Launch', 'Sunscreen Season Stories', 'Lip Tint Drop'],
  fashion: ['Festive Edit Lookbook', 'Denim Week Challenge', 'Winter Layers Try-On', 'Weekend Capsule Drop'],
  automotive: ['City Ride Reviews', 'Range Test Challenge', 'Owners Stories Series', 'Charge and Chill Diaries'],
  food: ['Bowl of the Month Taste Test', 'Late Night Cravings Reels', 'Office Lunch Makeover', 'Chef Collab Specials'],
  fitness: ['30 Day Pulse Challenge', 'Smart Band Workout Diaries', 'Protein Pledge', 'Morning Yoga Series'],
  tech: ['Buds Unboxing Week', 'Creator Desk Setup Contest', 'Smartwatch Week Review', 'Budget Laptop Showdown'],
  travel: ['Hidden Himachal Trails', 'Weekend Getaway Stories', 'Packing Hacks Series', 'Monsoon Escapes'],
  parenting: ['Toddler Meal Hacks', 'Back to School Haul', 'Bedtime Routine Reels', 'Newborn Essentials Guide'],
};

export const GENERIC_TITLES = ['Brand Story Series', 'Launch Week Reels', 'Creator Spotlight', 'Seasonal Showcase'];

export const GUIDELINES = [
  'Show the product in natural light. Mention the brand handle in the first line of the caption.',
  'No competitor mentions. Disclose the collaboration with #collab in the caption.',
  'Keep the hook under three seconds. Avoid exaggerated claims or medical language.',
  'Original audio preferred. Share raw footage on request before posting.',
  'Post between 6pm and 9pm IST. Add the brand sticker in stories.',
];

export const APPLICATION_NOTES = [
  'Audience in this niche engages strongly with product-led storytelling.',
  'I have done two similar collaborations this quarter with strong saves.',
  'Happy to deliver an extra story set at no additional cost.',
  'My followers are mostly 18 to 28 from tier 1 cities which fits this brief.',
  'Can shoot within 5 days of product receipt.',
  'Regular poster with consistent reel performance over the last 90 days.',
];

export const REJECT_REASONS = [
  'Audience geography does not match the campaign brief.',
  'Engagement rate below the campaign threshold.',
  'Category mismatch with the brand positioning.',
  'Slots filled with higher fit creators.',
  'Content style does not match the creative direction.',
];

export const NOTIFICATION_TEMPLATES: Record<string, Array<{ title: string; body: string; deepLink: string }>> = {
  shortlisted: [{ title: 'You have been shortlisted', body: 'A brand shortlisted you for a campaign.', deepLink: '/applications' }],
  rejected: [{ title: 'Application update', body: 'The brand chose other creators for this campaign.', deepLink: '/applications' }],
  payout: [{ title: 'Payout processed', body: 'Your payout was credited to your bank account.', deepLink: '/payouts' }],
  credits: [{ title: 'Monthly credits added', body: 'Your free monthly credits have been added.', deepLink: '/credits' }],
  new_campaign: [{ title: 'New campaign matches you', body: 'A new campaign that fits your profile just went live.', deepLink: '/campaigns' }],
  reminder: [{ title: 'Post your content', body: 'Your deliverable is due soon. Submit the live link to start tracking.', deepLink: '/applications' }],
  kyc: [{ title: 'KYC update', body: 'Your KYC documents have been reviewed.', deepLink: '/kyc' }],
  system: [{ title: 'Welcome to Velvet Pitch', body: 'Complete your profile to get discovered by brands.', deepLink: '/profile' }],
};

export const BRAND_NOTIFICATION_TEMPLATES: Array<{ type: string; title: string; body: string; deepLink: string }> = [
  { type: 'applicant', title: 'New applicants', body: 'New creators applied to your live campaign.', deepLink: '/campaigns' },
  { type: 'invoice', title: 'Invoice issued', body: 'A new tax invoice is available in billing.', deepLink: '/billing' },
  { type: 'report', title: 'Weekly report ready', body: 'Your campaign performance report is ready.', deepLink: '/reports' },
  { type: 'system', title: 'Team update', body: 'A new team member joined your workspace.', deepLink: '/team' },
];

export const MODERATION_SAMPLES: Array<{ field: string; entity: string; original: string; masked: string; rules: string[] }> = [
  { field: 'note', entity: 'application', original: 'Call me on 9876501234 for a better rate outside the platform.', masked: 'Call me on ********** for a better rate outside the platform.', rules: ['phone'] },
  { field: 'note', entity: 'application', original: 'Mail me at demo.person@example.test to discuss directly.', masked: 'Mail me at ***************** to discuss directly.', rules: ['email'] },
  { field: 'guidelines', entity: 'campaign', original: 'Reach the brand manager on WhatsApp 9123456780 for approvals.', masked: 'Reach the brand manager on WhatsApp ********** for approvals.', rules: ['phone'] },
  { field: 'brief', entity: 'campaign_request', original: 'Send creator payments to my UPI id demo@upi to skip the invoice.', masked: 'Send creator payments to my UPI id ******** to skip the invoice.', rules: ['payment_handle'] },
  { field: 'caption', entity: 'submission', original: 'DM me on instagram.com/demo.handle for paid promotions.', masked: 'DM me on ************************ for paid promotions.', rules: ['social_link'] },
  { field: 'note', entity: 'application', original: 'This brand is a scam, do not work with them.', masked: 'This brand is a ****, do not work with them.', rules: ['abuse'] },
];
