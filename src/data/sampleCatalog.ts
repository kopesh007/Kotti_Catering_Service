import type { FoodCategory } from '../models/category';
import type { FoodItem } from '../models/foodItem';
import type { MediaAsset } from '../models/mediaAsset';

const SAMPLE_TIMESTAMP = '2026-01-01T00:00:00.000Z';

export const SAMPLE_MEDIA_ASSETS: MediaAsset[] = [
  { id: 'media_welcome', fileName: 'welcome-catering.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/welcome-catering.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_hero', fileName: 'hero-feast.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/hero-feast.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_idli', fileName: 'idli.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/idli.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_pongal', fileName: 'pongal.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/pongal.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_vadai', fileName: 'vadai.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/vadai.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_poori', fileName: 'poori.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/poori.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_rice', fileName: 'rice.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/rice.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_sambar', fileName: 'sambar.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/sambar.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_rasam', fileName: 'rasam.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/rasam.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_aviyal', fileName: 'aviyal.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/aviyal.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_poriyal', fileName: 'poriyal.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/poriyal.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_kesari', fileName: 'kesari.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/kesari.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_payasam', fileName: 'payasam.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/payasam.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
  { id: 'media_coffee', fileName: 'filter-coffee.jpg', mimeType: 'image/jpeg', sourceType: 'seeded_path', url: './images/food/filter-coffee.jpg', createdAt: SAMPLE_TIMESTAMP, updatedAt: SAMPLE_TIMESTAMP },
];

export const SAMPLE_FOOD_CATEGORIES: FoodCategory[] = [
  {
    id: 'cat_sample_breakfast',
    nameTa: 'காலை உணவு',
    descriptionTa: 'இட்லி, தோசை, சாம்பார், சட்னி வகைகள் & மசால் வடை',
    coverImageId: 'media_idli',
    sortOrder: 1,
    isActive: true,
    isSample: true,
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
  },
  {
    id: 'cat_sample_lunch',
    nameTa: 'மதிய உணவு',
    descriptionTa: 'சாத வகைகள், சாம்பார், காரக் குழம்பு, ரசம், வடை & பொரியல்',
    coverImageId: 'media_rice',
    sortOrder: 2,
    isActive: true,
    isSample: true,
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
  },
  {
    id: 'cat_sample_snacks',
    nameTa: 'மாலை சிற்றுண்டி',
    descriptionTa: 'பஜ்ஜி, சமோசா, வடை, சிப்ஸ் & டிகிரி காபி / டீ',
    coverImageId: 'media_coffee',
    sortOrder: 3,
    isActive: true,
    isSample: true,
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
  },
  {
    id: 'cat_sample_dinner',
    nameTa: 'இரவு உணவு',
    descriptionTa: 'இட்லி, தோசை, சப்பாத்தி, நான், பன்னீர் & வடை வகைகள்',
    coverImageId: 'media_poori',
    sortOrder: 4,
    isActive: true,
    isSample: true,
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
  },
];

function createSampleItem(
  id: string,
  categoryId: string,
  dishRole: FoodItem['dishRole'],
  nameTa: string,
  descriptionTa: string,
  imageAssetId: string,
  imageRef: string,
  sortOrder: number
): FoodItem {
  return {
    id,
    categoryId,
    dishRole,
    nameTa,
    descriptionTa,
    imageAssetId,
    imageRef,
    sortOrder,
    isAvailable: true,
    isSample: true,
    createdAt: SAMPLE_TIMESTAMP,
    updatedAt: SAMPLE_TIMESTAMP,
  };
}

export const SAMPLE_FOOD_ITEMS: FoodItem[] = [
  // ==================== 1. காலை உணவு (Morning Breakfast) ====================
  createSampleItem('item_sample_idli', 'cat_sample_breakfast', 'main', 'மல்லிகை இட்லி', 'ஆவி பறக்கும் மென்மையான இட்லி', 'media_idli', './images/food/idli.jpg', 1),
  createSampleItem('item_sample_dosa', 'cat_sample_breakfast', 'main', 'மொறுமொறு தோசை', 'நெய் ரோஸ்ட் / கல் தோசை', 'media_pongal', './images/food/pongal.jpg', 2),
  createSampleItem('item_sample_pongal', 'cat_sample_breakfast', 'main', 'நெய் வெண் பொங்கல்', 'மிளகு, சீரகம், முந்திரி தாளித்த வெண் பொங்கல்', 'media_pongal', './images/food/pongal.jpg', 3),
  createSampleItem('item_sample_poori', 'cat_sample_breakfast', 'main', 'பூரி மசாலா', 'உப்பிய பூரி & உருளைக்கிழங்கு மசாலா', 'media_poori', './images/food/poori.jpg', 4),

  createSampleItem('item_sample_bf_sambar', 'cat_sample_breakfast', 'curry', 'டிபன் சாம்பார்', 'பாசிப்பருப்பு & காய்கறி டிபன் சாம்பார்', 'media_sambar', './images/food/sambar.jpg', 5),
  createSampleItem('item_sample_coconut_chutney', 'cat_sample_breakfast', 'curry', 'தேங்காய் சட்னி', 'பச்சை மிளகாய், பொட்டுக்கடலை தேங்காய் சட்னி', 'media_idli', './images/food/idli.jpg', 6),
  createSampleItem('item_sample_coriander_chutney', 'cat_sample_breakfast', 'curry', 'கொத்தமல்லி சட்னி', 'புதிய கொத்தமல்லி இலை தாளித்த சட்னி', 'media_poriyal', './images/food/poriyal.jpg', 7),
  createSampleItem('item_sample_tomato_chutney', 'cat_sample_breakfast', 'curry', 'தக்காளி சட்னி', 'வெங்காயம், தக்காளி வதக்கிய காரச் சட்னி', 'media_rasam', './images/food/rasam.jpg', 8),
  createSampleItem('item_sample_mint_chutney', 'cat_sample_breakfast', 'curry', 'புதினா சட்னி', 'மணமணக்கும் புதினா & தேங்காய் சட்னி', 'media_aviyal', './images/food/aviyal.jpg', 9),

  createSampleItem('item_sample_bf_masal_vada', 'cat_sample_breakfast', 'side', 'மசால் வடை', 'கடலைப்பருப்பு & சோம்பு மொறுமொறு மசால் வடை', 'media_vadai', './images/food/vadai.jpg', 10),
  createSampleItem('item_sample_bf_medu_vada', 'cat_sample_breakfast', 'side', 'உளுந்து மெதுவடை', 'மொறுமொறு உளுந்து வடை', 'media_vadai', './images/food/vadai.jpg', 11),
  createSampleItem('item_sample_kesari', 'cat_sample_breakfast', 'sweet', 'ரவா கேசரி', 'குங்குமப்பூ, முந்திரி, திராட்சை நெய் கேசரி', 'media_kesari', './images/food/kesari.jpg', 12),
  createSampleItem('item_sample_bf_badam_milk', 'cat_sample_breakfast', 'sweet', 'பாதாம் பால்', 'குங்குமப்பூ & பாதாம் சேர்த்த சூடான பால்', 'media_payasam', './images/food/payasam.jpg', 13),
  createSampleItem('item_sample_bf_coffee', 'cat_sample_breakfast', 'sweet', 'கும்பகோணம் டிகிரி காபி', 'நுரை ததும்பும் பில்டர் காபி', 'media_coffee', './images/food/filter-coffee.jpg', 14),
  createSampleItem('item_sample_bf_tea', 'cat_sample_breakfast', 'sweet', 'மசாலா டீ', 'ஏலக்காய், இஞ்சி சேர்த்த மசாலா டீ', 'media_coffee', './images/food/filter-coffee.jpg', 15),

  // ==================== 2. மதிய உணவு (Afternoon Lunch) ====================
  createSampleItem('item_sample_white_rice', 'cat_sample_lunch', 'main', 'வெள்ளை சாதம்', 'சூடான பொன்னி அரிசி வெள்ளை சாதம்', 'media_rice', './images/food/rice.jpg', 13),
  createSampleItem('item_sample_veg_rice', 'cat_sample_lunch', 'main', 'வெஜிடபிள் சாதம்', 'காய்கறிகள் & மசாலா சேர்த்த வெஜிடபிள் சாதம்', 'media_rice', './images/food/rice.jpg', 14),
  createSampleItem('item_sample_lemon_rice', 'cat_sample_lunch', 'main', 'எலுமிச்சை சாதம்', 'வேர்க்கடலை, கடுகு தாளித்த எலுமிச்சை சாதம்', 'media_pongal', './images/food/pongal.jpg', 15),
  createSampleItem('item_sample_coconut_rice', 'cat_sample_lunch', 'main', 'தேங்காய் சாதம்', 'துருவிய தேங்காய் & முந்திரி தாளித்த சாதம்', 'media_rice', './images/food/rice.jpg', 16),

  createSampleItem('item_sample_lunch_sambar', 'cat_sample_lunch', 'curry', 'சாம்பார்', 'முருங்கைக்காய், கத்திரிக்காய் கல்யாண சாம்பார்', 'media_sambar', './images/food/sambar.jpg', 17),
  createSampleItem('item_sample_lunch_kara_kuzhambu', 'cat_sample_lunch', 'curry', 'காரக் குழம்பு', 'பூண்டு, சின்ன வெங்காயம், வத்தக்குழம்பு', 'media_sambar', './images/food/sambar.jpg', 18),
  createSampleItem('item_sample_lunch_rasam', 'cat_sample_lunch', 'curry', 'ரசம்', 'மிளகு, சீரகம், தக்காளி மணக்கும் ரசம்', 'media_rasam', './images/food/rasam.jpg', 19),
  createSampleItem('item_sample_lunch_more', 'cat_sample_lunch', 'curry', 'மோர்', 'கறிவேப்பிலை, இஞ்சி தாளித்த குளிர்ந்த மோர்', 'media_payasam', './images/food/payasam.jpg', 20),

  createSampleItem('item_sample_lunch_medu_vada', 'cat_sample_lunch', 'side', 'மெதுவடை', 'விருந்து உளுந்து மெதுவடை', 'media_vadai', './images/food/vadai.jpg', 21),
  createSampleItem('item_sample_lunch_appalam', 'cat_sample_lunch', 'side', 'அப்பளம்', 'மொறுமொறு பொரித்த அப்பளம்', 'media_poori', './images/food/poori.jpg', 22),
  createSampleItem('item_sample_lunch_potato_poriyal', 'cat_sample_lunch', 'side', 'உருளைக்கிழங்கு பொரியல்', 'காரம் & கறிவேப்பிலை சேர்த்த உருளைக்கிழங்கு வறுவல்', 'media_poriyal', './images/food/poriyal.jpg', 23),
  createSampleItem('item_sample_lunch_beans_poriyal', 'cat_sample_lunch', 'side', 'பீன்ஸ் கேரட் பொரியல்', 'தேங்காய் துருவல் சேர்த்த பீன்ஸ் கேரட் பொரியல்', 'media_poriyal', './images/food/poriyal.jpg', 24),
  createSampleItem('item_sample_payasam', 'cat_sample_lunch', 'sweet', 'பால் பாயசம்', 'முந்திரி, ஏலக்காய் மணக்கும் பால் பாயசம்', 'media_payasam', './images/food/payasam.jpg', 25),
  createSampleItem('item_sample_lunch_jamun', 'cat_sample_lunch', 'sweet', 'குலாப் ஜாமுன்', 'சூடான சர்க்கரைப் பாகு குலாப் ஜாமுன்', 'media_kesari', './images/food/kesari.jpg', 26),
  createSampleItem('item_sample_lunch_laddu', 'cat_sample_lunch', 'sweet', 'நெய் லட்டு', 'முந்திரி, திராட்சை சேர்த்த பூந்தி லட்டு', 'media_kesari', './images/food/kesari.jpg', 27),
  createSampleItem('item_sample_lunch_sharbat', 'cat_sample_lunch', 'sweet', 'நன்னாரி சர்பத்', 'எலுமிச்சை & நன்னாரி குளிர்பானம்', 'media_coffee', './images/food/filter-coffee.jpg', 28),

  // ==================== 3. மாலை சிற்றுண்டி (Evening Snacks) ====================
  createSampleItem('item_sample_snack_bajji', 'cat_sample_snacks', 'main', 'வாழைக்காய் & வெங்காய பஜ்ஜி', 'சுடச்சுட மொறுமொறு பஜ்ஜி & போண்டா', 'media_vadai', './images/food/vadai.jpg', 26),
  createSampleItem('item_sample_snack_samosa', 'cat_sample_snacks', 'main', 'மொறுமொறு சமோசா', 'உருளைக்கிழங்கு, பட்டாணி மசாலா சமோசா', 'media_poori', './images/food/poori.jpg', 27),
  createSampleItem('item_sample_snack_chutney', 'cat_sample_snacks', 'curry', 'தேங்காய் & காரச் சட்னி', 'பஜ்ஜி, போண்டாவிற்கான சட்னி வகைகள்', 'media_sambar', './images/food/sambar.jpg', 28),
  createSampleItem('item_sample_snack_masal_vada', 'cat_sample_snacks', 'side', 'மசால் வடை', 'சூடான பருப்பு மசால் வடை', 'media_vadai', './images/food/vadai.jpg', 29),
  createSampleItem('item_sample_snack_chips', 'cat_sample_snacks', 'side', 'உருளைக்கிழங்கு சிப்ஸ்', 'மொறுமொறு உருளைக்கிழங்கு சிப்ஸ்', 'media_poriyal', './images/food/poriyal.jpg', 30),
  createSampleItem('item_sample_coffee', 'cat_sample_snacks', 'sweet', 'டிகிரி காபி & டீ', 'கும்பகோணம் டிகிரி காபி & மசாலா டீ', 'media_coffee', './images/food/filter-coffee.jpg', 31),

  // ==================== 4. இரவு உணவு (Night Dinner) ====================
  createSampleItem('item_sample_dinner_idli', 'cat_sample_dinner', 'main', 'இட்லி', 'இரவு டிபன் மென்மையான இட்லி', 'media_idli', './images/food/idli.jpg', 32),
  createSampleItem('item_sample_dinner_dosa', 'cat_sample_dinner', 'main', 'தோசை', 'மொறுமொறு நெய் / மசாலா தோசை', 'media_pongal', './images/food/pongal.jpg', 33),
  createSampleItem('item_sample_dinner_chapati', 'cat_sample_dinner', 'main', 'சப்பாத்தி', 'மென்மையான கோதுமை சப்பாத்தி', 'media_poori', './images/food/poori.jpg', 34),
  createSampleItem('item_sample_dinner_naan', 'cat_sample_dinner', 'main', 'நான் (Naan)', 'பட்டர் நான் / பூண்டு நான்', 'media_poori', './images/food/poori.jpg', 35),
  createSampleItem('item_sample_dinner_rice', 'cat_sample_dinner', 'main', 'சாதம்', 'சூடான இரவு சாதம்', 'media_rice', './images/food/rice.jpg', 36),

  createSampleItem('item_sample_dinner_sambar', 'cat_sample_dinner', 'curry', 'சாம்பார்', 'சூடான டிபன் & சாத சாம்பார்', 'media_sambar', './images/food/sambar.jpg', 37),
  createSampleItem('item_sample_dinner_kara_kuzhambu', 'cat_sample_dinner', 'curry', 'காரக் குழம்பு', 'சுவையான இரவு காரக் குழம்பு', 'media_sambar', './images/food/sambar.jpg', 38),
  createSampleItem('item_sample_dinner_coconut_chutney', 'cat_sample_dinner', 'curry', 'தேங்காய் சட்னி', 'இட்லி, தோசைக்கு தேங்காய் சட்னி', 'media_idli', './images/food/idli.jpg', 39),
  createSampleItem('item_sample_dinner_kara_chutney', 'cat_sample_dinner', 'curry', 'காரச் சட்னி', 'பூண்டு, மிளகாய், தக்காளி காரச் சட்னி', 'media_rasam', './images/food/rasam.jpg', 40),
  createSampleItem('item_sample_dinner_paneer_masala', 'cat_sample_dinner', 'curry', 'பன்னீர் பட்டர் மசாலா', 'சப்பாத்தி & நான்-க்கு கிரீமி பன்னீர் கிரேவி', 'media_aviyal', './images/food/aviyal.jpg', 41),

  createSampleItem('item_sample_dinner_vada', 'cat_sample_dinner', 'side', 'மசால் வடை / பருப்பு வடை', 'மொறுமொறு மசால் & பருப்பு வடை', 'media_vadai', './images/food/vadai.jpg', 42),
  createSampleItem('item_sample_dinner_paneer_tikka', 'cat_sample_dinner', 'side', 'பன்னீர் டிக்கா', 'தந்தூரி மசாலா பன்னீர் டிக்கா', 'media_aviyal', './images/food/aviyal.jpg', 43),
  createSampleItem('item_sample_dinner_chips', 'cat_sample_dinner', 'side', 'உருளைக்கிழங்கு சிப்ஸ்', 'மொறுமொறு உருளைக்கிழங்கு சிப்ஸ்', 'media_poriyal', './images/food/poriyal.jpg', 44),
  createSampleItem('item_sample_dinner_poriyal', 'cat_sample_dinner', 'side', 'பொரியல்', 'காய்கறி & தேங்காய் துருவல் பொரியல்', 'media_poriyal', './images/food/poriyal.jpg', 45),
  createSampleItem('item_sample_dinner_halwa', 'cat_sample_dinner', 'sweet', 'அசோகா அல்வா', 'நெய் மணக்கும் திருவையாறு அசோகா அல்வா', 'media_kesari', './images/food/kesari.jpg', 46),
  createSampleItem('item_sample_dinner_kheer', 'cat_sample_dinner', 'sweet', 'பாதாம் கீர்', 'குங்குமப்பூ & பாதாம் பால் பாயசம்', 'media_payasam', './images/food/payasam.jpg', 47),
  createSampleItem('item_sample_dinner_jamun', 'cat_sample_dinner', 'sweet', 'குலாப் ஜாமுன்', 'மென்மையான இரவு இனிப்பு குலாப் ஜாமுன்', 'media_kesari', './images/food/kesari.jpg', 48),
  createSampleItem('item_sample_dinner_milk', 'cat_sample_dinner', 'sweet', 'மசாலா பால்', 'ஏலக்காய், முந்திரி, குங்குமப்பூ சூடான பால்', 'media_payasam', './images/food/payasam.jpg', 49),
];
