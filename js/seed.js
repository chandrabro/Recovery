// Default questions, cross-question rules and demo data.
// The same questions/rules are inserted into Supabase by supabase/schema.sql.

export const CATEGORIES = [
  ['abroad', 'विदेश गएको / Abroad'],
  ['sickness', 'बिरामी / Sickness'],
  ['business_loss', 'व्यवसाय घाटा / Business loss'],
  ['no_income', 'आम्दानी छैन / No income'],
  ['agriculture', 'खेती-बाली / Agriculture'],
  ['disaster', 'प्राकृतिक प्रकोप / Disaster'],
  ['death', 'मृत्यु / Death'],
  ['not_found', 'सम्पर्कमा नआएको / Not found'],
  ['refused', 'तिर्न नमानेको / Refused'],
  ['willing_to_pay', 'तिर्न तयार / Willing to pay'],
  ['other', 'अन्य / Other'],
];

export const TRIGGERS = [
  ['keywords', 'Answer contains any keyword'],
  ['answer_no', 'Answer is NO (छैन / भएन / गरिन)'],
  ['answer_yes', 'Answer is YES (हो / गरेँ / भयो)'],
  ['promise_less_than_overdue', 'Promised amount is less than overdue'],
  ['previous_promise_broken', 'Member broke an earlier promise'],
  ['overdue_days_over', 'Overdue days more than value'],
];

export const QTYPES = [
  ['yesno', 'Yes / No'],
  ['text', 'Free answer'],
  ['date', 'Date (when)'],
  ['amount', 'Amount (how much)'],
];

export const DEFAULT_QUESTIONS = [
  { sort_order: 1, field: 'contacted', qtype: 'yesno', required: true, active: true,
    text_ne: 'सदस्य {name}, बक्यौता रुपैयाँ {overdue}, {days} दिन नाघेको छ। यो हप्ता उहाँलाई सम्पर्क गर्नुभयो?' },
  { sort_order: 2, field: 'reason', qtype: 'text', required: true, active: true,
    text_ne: '{name} ले किस्ता नतिर्नुको मुख्य कारण के हो?' },
  { sort_order: 3, field: 'promise_date', qtype: 'date', required: true, active: true,
    text_ne: '{name} ले कहिले तिर्छु भन्नुभएको छ?' },
  { sort_order: 4, field: 'promise_amount', qtype: 'amount', required: true, active: true,
    text_ne: 'कति रकम तिर्छु भन्नुभएको छ?' },
  { sort_order: 5, field: 'next_action', qtype: 'text', required: true, active: true,
    text_ne: 'अब असुलीका लागि तपाईंको अर्को कदम के हुन्छ?' },
  { sort_order: 6, field: 'remarks', qtype: 'text', required: false, active: true,
    text_ne: 'यो सदस्यबारे अरू केही भन्नु छ? नभए छैन भन्नुहोस्।' },
];

export const DEFAULT_RULES = [
  { name: 'Not contacted', after_field: 'contacted', trigger: 'answer_no', priority: 1,
    followup_ne: 'किन सम्पर्क हुन सकेन? अब कहिलेसम्म भेट्नुहुन्छ?' },
  { name: 'Abroad', after_field: 'reason', trigger: 'keywords', category: 'abroad', priority: 1,
    keywords: 'विदेश,बिदेश,खाडी,मलेसिया,कतार,दुबई,साउदी,कोरिया,जापान,abroad,foreign,bidesh,malaysia,qatar,dubai',
    followup_ne: 'परिवारमा अहिले किस्ता कसले तिर्छ? विदेशबाट पैसा कहिले पठाउँछ?' },
  { name: 'Sickness', after_field: 'reason', trigger: 'keywords', category: 'sickness', priority: 2,
    keywords: 'बिरामी,बिमारी,अस्पताल,उपचार,रोग,अपरेसन,sick,hospital,treatment,birami',
    followup_ne: 'कसलाई के भएको हो र उपचार कहिलेसम्म चल्छ? परिवारमा अरू आम्दानी छ?' },
  { name: 'Business loss', after_field: 'reason', trigger: 'keywords', category: 'business_loss', priority: 3,
    keywords: 'व्यापार,ब्यापार,व्यवसाय,पसल,घाटा,नोक्सान,business,loss,shop,byapar',
    followup_ne: 'व्यवसाय अहिले चलिरहेको छ कि बन्द छ? महिनामा करिब कति आम्दानी हुन्छ?' },
  { name: 'Agriculture', after_field: 'reason', trigger: 'keywords', category: 'agriculture', priority: 4,
    keywords: 'खेती,बाली,धान,मकै,तरकारी,पशु,भैंसी,बाख्रा,farming,crop,harvest',
    followup_ne: 'बाली वा पशु कहिले बिक्री हुन्छ? त्यसपछि कति रकम तिर्न सक्नुहुन्छ?' },
  { name: 'Disaster', after_field: 'reason', trigger: 'keywords', category: 'disaster', priority: 4,
    keywords: 'बाढी,पहिरो,आगलागी,भूकम्प,flood,landslide,fire,earthquake',
    followup_ne: 'कति क्षति भएको छ? राहत वा बीमा दाबी गरिएको छ?' },
  { name: 'Death', after_field: 'reason', trigger: 'keywords', category: 'death', priority: 1,
    keywords: 'मृत्यु,निधन,बित्नुभयो,बिते,death,died,passed away',
    followup_ne: 'बीमा दाबीको प्रक्रिया सुरु भयो? कुन कागजात बाँकी छ?' },
  { name: 'Not found', after_field: 'reason', trigger: 'keywords', category: 'not_found', priority: 2,
    keywords: 'भेटिएन,भेटिनँ,फरार,हराए,सम्पर्क हुँदैन,फोन उठ्दैन,फोन बन्द,not found,absconded,phone off,missing',
    followup_ne: 'समूहका सदस्य, छिमेकी वा जमानीलाई सोध्नुभयो? अहिले कहाँ छन् भन्ने थाहा छ?' },
  { name: 'Refused', after_field: 'reason', trigger: 'keywords', category: 'refused', priority: 1,
    keywords: 'तिर्दिन,तिर्दैन,मान्दैन,इन्कार,झगडा,refuse,refused,will not pay',
    followup_ne: 'जमानी र समूहलाई जानकारी दिनुभयो? अब कारबाहीको के तयारी छ?' },
  { name: 'No income', after_field: 'reason', trigger: 'keywords', category: 'no_income', priority: 5,
    keywords: 'पैसा छैन,आम्दानी छैन,काम छैन,बेरोजगार,no money,no income,no job,paisa chaina',
    followup_ne: 'परिवारमा अरू कसैको आम्दानी छ? सानो-सानो किस्तामा भए पनि तिर्न सक्नुहुन्छ?' },
  { name: 'No promise date', after_field: 'promise_date', trigger: 'answer_no', priority: 1,
    followup_ne: 'तिर्ने मिति किन दिन मानेनन्? फेरि कहिले भेटेर कुरा गर्नुहुन्छ?' },
  { name: 'Partial promise', after_field: 'promise_amount', trigger: 'promise_less_than_overdue', priority: 1,
    followup_ne: 'बाँकी रुपैयाँ {remaining} कहिलेसम्म तिर्नुहुन्छ?' },
  { name: 'Broken earlier promise', after_field: 'promise_amount', trigger: 'previous_promise_broken', priority: 2,
    followup_ne: 'पहिले {last_promise_date} सम्ममा रुपैयाँ {last_promise_amount} तिर्ने वाचा गरिएको थियो। त्यो वाचा किन पूरा भएन?' },
  { name: 'Over 90 days', after_field: 'next_action', trigger: 'overdue_days_over', value: 90, priority: 1,
    followup_ne: 'यो कर्जा {days} दिन नाघिसक्यो। जमानीलाई पत्र वा कानुनी प्रक्रिया सुरु भयो?' },
];

export const DEMO_BRANCHES = [
  { code: 'KTM', name: 'Kathmandu' },
  { code: 'PKR', name: 'Pokhara' },
  { code: 'BTW', name: 'Butwal' },
];

export const DEMO_MEMBERS = [
  ['M0001', 'सीता श्रेष्ठ', 'KTM', '9841000001', 'Kalimati Center', 100000, 12500, 35],
  ['M0002', 'राम बहादुर थापा', 'KTM', '9841000002', 'Kalimati Center', 150000, 42000, 120],
  ['M0003', 'गीता गुरुङ', 'KTM', '9841000003', 'Balkhu Center', 80000, 6000, 15],
  ['M0004', 'हरि प्रसाद शर्मा', 'KTM', '9841000004', 'Balkhu Center', 200000, 25000, 64],
  ['M0005', 'कमला तामाङ', 'PKR', '9856000005', 'Lakeside Center', 90000, 9000, 22],
  ['M0006', 'बिष्णु के.सी.', 'PKR', '9856000006', 'Lakeside Center', 120000, 30000, 95],
  ['M0007', 'मीना मगर', 'PKR', '9856000007', 'Bagar Center', 60000, 4500, 10],
  ['M0008', 'दिल बहादुर राई', 'PKR', '9856000008', 'Bagar Center', 175000, 52000, 150],
  ['M0009', 'सरिता पौडेल', 'BTW', '9857000009', 'Traffic Chowk Center', 70000, 7000, 18],
  ['M0010', 'कृष्ण चौधरी', 'BTW', '9857000010', 'Traffic Chowk Center', 110000, 21000, 48],
  ['M0011', 'लक्ष्मी अधिकारी', 'BTW', '9857000011', 'Golpark Center', 95000, 15000, 72],
  ['M0012', 'गणेश बस्नेत', 'BTW', '9857000012', 'Golpark Center', 130000, 38000, 110],
].map(([member_code, name, branch_code, phone, center, loan_amount, overdue_amount, overdue_days]) =>
  ({ member_code, name, branch_code, phone, center, loan_amount, overdue_amount, overdue_days }));
