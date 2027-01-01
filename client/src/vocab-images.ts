// Thematic illustrations for the vocabulary explorer: one scene per
// theme with human characters acting it out (same soft pastel palette
// as the games and lesson illustrations), plus a hero for the tab. Each word
// is matched to a theme once, when the entries are built, from its
// English gloss, its characters and its grammatical category — never
// during search, so searching stays exactly as fast as before.
import vocabHeroImg from "./assets/vocab-hero.webp";
import vocabHeroSoberImg from "./assets/vocab-sober.webp";
import foodImg from "./assets/vocab/food.webp";
import familyImg from "./assets/vocab/family.webp";
import homeImg from "./assets/vocab/home.webp";
import travelImg from "./assets/vocab/travel.webp";
import schoolImg from "./assets/vocab/school.webp";
import shoppingImg from "./assets/vocab/shopping.webp";
import timeImg from "./assets/vocab/time.webp";
import natureImg from "./assets/vocab/nature.webp";
import healthImg from "./assets/vocab/health.webp";
import communicationImg from "./assets/vocab/communication.webp";
import leisureImg from "./assets/vocab/leisure.webp";
import expressionsImg from "./assets/vocab/expressions.webp";
// Precise sub-themes: when a word clearly belongs to one of these, its
// illustration shows that specific subject (animals, colours, clothes…)
// rather than the broader theme scene.
import animalsImg from "./assets/vocab/animals.webp";
import colorsImg from "./assets/vocab/colors.webp";
import clothesImg from "./assets/vocab/clothes.webp";
import bodyImg from "./assets/vocab/body.webp";
import emotionsImg from "./assets/vocab/emotions.webp";
import actionsImg from "./assets/vocab/actions.webp";
import numbersImg from "./assets/vocab/numbers.webp";
import vehiclesImg from "./assets/vocab/vehicles.webp";
import cityImg from "./assets/vocab/city.webp";
import marketImg from "./assets/vocab/market.webp";
import drinksImg from "./assets/vocab/drinks.webp";
import cookingImg from "./assets/vocab/cooking.webp";
import officeImg from "./assets/vocab/office.webp";
import mediaImg from "./assets/vocab/media.webp";
import musicImg from "./assets/vocab/music.webp";
import cinemaImg from "./assets/vocab/cinema.webp";
import sportImg from "./assets/vocab/sport.webp";
import celebrationImg from "./assets/vocab/celebration.webp";
import furnitureImg from "./assets/vocab/furniture.webp";
import directionsImg from "./assets/vocab/directions.webp";
import daynightImg from "./assets/vocab/daynight.webp";
import compareImg from "./assets/vocab/compare.webp";
import plantsImg from "./assets/vocab/plants.webp";
import doctorImg from "./assets/vocab/doctor.webp";

import foodSoberImg from "./assets/vocab-sober/food.webp";
import familySoberImg from "./assets/vocab-sober/family.webp";
import homeSoberImg from "./assets/vocab-sober/home.webp";
import travelSoberImg from "./assets/vocab-sober/travel.webp";
import schoolSoberImg from "./assets/vocab-sober/school.webp";
import shoppingSoberImg from "./assets/vocab-sober/shopping.webp";
import timeSoberImg from "./assets/vocab-sober/time.webp";
import natureSoberImg from "./assets/vocab-sober/nature.webp";
import healthSoberImg from "./assets/vocab-sober/health.webp";
import communicationSoberImg from "./assets/vocab-sober/communication.webp";
import leisureSoberImg from "./assets/vocab-sober/leisure.webp";
import expressionsSoberImg from "./assets/vocab-sober/expressions.webp";
import animalsSoberImg from "./assets/vocab-sober/animals.webp";
import colorsSoberImg from "./assets/vocab-sober/colors.webp";
import clothesSoberImg from "./assets/vocab-sober/clothes.webp";
import bodySoberImg from "./assets/vocab-sober/body.webp";
import emotionsSoberImg from "./assets/vocab-sober/emotions.webp";
import actionsSoberImg from "./assets/vocab-sober/actions.webp";
import numbersSoberImg from "./assets/vocab-sober/numbers.webp";
import vehiclesSoberImg from "./assets/vocab-sober/vehicles.webp";
import citySoberImg from "./assets/vocab-sober/city.webp";
import marketSoberImg from "./assets/vocab-sober/market.webp";
import drinksSoberImg from "./assets/vocab-sober/drinks.webp";
import cookingSoberImg from "./assets/vocab-sober/cooking.webp";
import officeSoberImg from "./assets/vocab-sober/office.webp";
import mediaSoberImg from "./assets/vocab-sober/media.webp";
import musicSoberImg from "./assets/vocab-sober/music.webp";
import cinemaSoberImg from "./assets/vocab-sober/cinema.webp";
import sportSoberImg from "./assets/vocab-sober/sport.webp";
import celebrationSoberImg from "./assets/vocab-sober/celebration.webp";
import furnitureSoberImg from "./assets/vocab-sober/furniture.webp";
import directionsSoberImg from "./assets/vocab-sober/directions.webp";
import daynightSoberImg from "./assets/vocab-sober/daynight.webp";
import compareSoberImg from "./assets/vocab-sober/compare.webp";
import plantsSoberImg from "./assets/vocab-sober/plants.webp";
import doctorSoberImg from "./assets/vocab-sober/doctor.webp";

export const VOCAB_HERO_IMAGE = vocabHeroImg;
// Sober masculine version of the vocabulary hero (slate / steel blue /
// teal flat illustration), shown when a masculine theme is active.
export const VOCAB_HERO_SOBER_IMAGE = vocabHeroSoberImg;

export const VOCAB_THEME_IMAGES: Record<string, string> = {
  food: foodImg,
  family: familyImg,
  home: homeImg,
  travel: travelImg,
  school: schoolImg,
  shopping: shoppingImg,
  time: timeImg,
  nature: natureImg,
  health: healthImg,
  communication: communicationImg,
  leisure: leisureImg,
  expressions: expressionsImg,
  animals: animalsImg,
  colors: colorsImg,
  clothes: clothesImg,
  body: bodyImg,
  emotions: emotionsImg,
  actions: actionsImg,
  numbers: numbersImg,
  vehicles: vehiclesImg,
  city: cityImg,
  market: marketImg,
  drinks: drinksImg,
  cooking: cookingImg,
  office: officeImg,
  media: mediaImg,
  music: musicImg,
  cinema: cinemaImg,
  sport: sportImg,
  celebration: celebrationImg,
  furniture: furnitureImg,
  directions: directionsImg,
  daynight: daynightImg,
  compare: compareImg,
  plants: plantsImg,
  doctor: doctorImg,
};

// English-gloss keywords per theme (matched as whole words / phrases).
const GLOSS_KEYWORDS: Record<string, string[]> = {
  food: [
    "eat", "drink", "food", "restaurant", "dim sum", "tea", "coffee",
    "rice", "noodle", "noodles", "soup", "fruit", "vegetable", "meat",
    "fish", "chicken", "pork", "beef", "egg", "bread", "cake", "bun",
    "biscuit", "sweet", "sugar", "salt", "delicious", "tasty", "hungry",
    "thirsty", "breakfast", "lunch", "dinner", "meal", "menu", "dish",
    "dishes", "waiter", "waitress", "chef", "cook", "cooking", "kitchen",
    "chopsticks", "bowl", "plate", "cup", "glass of", "bottle", "beer",
    "wine", "milk", "juice", "apple", "banana", "orange", "strawberry",
    "grape", "mango", "pineapple", "watermelon", "lemon", "tomato",
    "potato", "onion", "garlic", "pepper", "sauce", "oil", "flour",
    "dumpling", "wonton", "congee", "porridge", "seafood", "shrimp",
    "crab", "snack", "dessert", "ice cream", "chocolate", "candy",
    "market stall", "wet market", "bakery", "cafe", "café", "barbecue",
    "hot pot", "fork", "spoon", "knife", "tofu", "steamed", "fried", "roast", "boiled", "spicy", "sour",
    "bitter", "salty", "flavour", "flavor", "taste", "appetite",
  ],
  health: [
    "ill", "illness", "sick", "disease", "doctor", "hospital", "patient",
    "medicine", "pill", "pain", "hurt", "ache", "headache", "fever",
    "catch a cold", "cough", "flu", "body", "head", "face", "eye", "eyes", "ear",
    "nose", "mouth", "tooth", "teeth", "hair", "finger",
    "arm", "leg", "stomach", "blood",
    "skin", "bone", "neck", "shoulder", "knee", "health", "healthy",
    "tired", "sleep", "sleepy", "wake up", "rest", "exercise", "sport",
    "sports", "swimming",
    "temperature", "thermometer", "clinic", "nurse", "dentist", "injury",
    "wound", "allergy", "vitamin", "diet", "weight", "fat", "thin",
    "weak", "die", "dead", "death", "alive", "birth", "born",
  ],
  family: [
    "father", "mother", "dad", "mum", "mom", "parent", "parents",
    "brother", "sister", "son", "daughter", "child", "children", "baby",
    "family", "husband", "wife", "grandfather", "grandmother", "grandpa",
    "grandma", "uncle", "aunt", "cousin", "nephew", "niece", "friend",
    "friends", "boyfriend", "girlfriend", "man", "woman", "boy", "girl",
    "person", "people", "mr", "mrs", "miss", "lady", "gentleman", "old man",
    "old woman", "young", "adult", "neighbour", "neighbor", "guest",
    "visitor", "everyone", "everybody", "someone", "somebody", "nobody",
    "name", "surname", "married", "marry", "wedding", "single", "age",
    "years old", "birthday", "classmate", "roommate", "partner",
  ],
  travel: [
    "travel", "trip", "journey", "bus", "train", "tram", "ferry", "boat",
    "ship", "plane", "airplane", "airport", "taxi", "car", "bicycle",
    "bike", "motorcycle", "station", "street", "road", "bridge", "harbour",
    "harbor", "island", "beach", "sea", "ocean", "mountain", "hike",
    "hiking", "hotel", "map", "directions", "direction", "north", "south",
    "east", "west", "left", "right", "straight", "corner", "crossroads",
    "traffic", "ticket", "passport", "visa", "luggage", "suitcase",
    "tourist", "sightseeing", "hong kong", "kowloon", "macau", "china",
    "beijing", "shanghai", "shenzhen", "guangzhou", "japan", "korea",
    "france", "england", "america", "canada", "australia", "europe",
    "country", "countries", "city", "town", "village", "district",
    "address", "arrive", "leave", "depart", "return",
    "go to", "come from", "abroad", "overseas", "flight", "subway",
    "metro", "mtr", "minibus", "octopus card", "peak", "victoria",
    "cheung chau", "lantau", "new territories", "border", "customs",
  ],
  school: [
    "school", "student", "teacher", "class", "classroom", "lesson",
    "learn", "learning", "study", "studying", "book", "books", "read",
    "reading", "write", "writing", "pen", "pencil", "paper", "notebook",
    "dictionary", "word", "words", "vocabulary", "grammar", "language",
    "cantonese", "mandarin", "english", "french", "chinese", "jyutping",
    "pronunciation", "pronounce", "character", "characters", "sentence",
    "question", "answer", "exam", "test", "homework", "university",
    "college", "library", "knowledge", "education", "graduate",
    "graduation", "degree", "subject", "mathematics", "history",
    "geography", "science", "understand", "remember", "forget", "teach",
    "explain", "meaning", "means", "translate", "translation",
    "conversation", "dialogue", "practice", "exercise book", "blackboard",
    "desk", "chair", "backpack", "schoolbag", "ruler", "eraser",
  ],
  shopping: [
    "buy", "sell", "shop", "shopping", "store", "department store",
    "money", "price", "cheap", "expensive", "dollar", "dollars", "cent",
    "cents", "pay", "paid", "cost", "discount", "sale", "market",
    "supermarket", "mall", "gift", "present", "bag", "clothes", "clothing",
    "shirt", "dress", "skirt", "trousers", "pants", "shoes", "hat",
    "wristwatch", "bag", "wallet", "purse", "jewellery", "jewelry", "gold",
    "silver", "bank", "cash", "coin", "coins", "credit card", "receipt",
    "customer", "shopkeeper", "business", "company", "office", "work",
    "job", "boss", "manager", "salary", "employee", "colleague",
    "meeting", "interview", "career", "profession", "factory", "product",
    "goods", "brand", "size", "colour", "color", "red", "blue", "green",
    "yellow", "pink", "purple", "black", "white", "grey", "gray",
    "brown", "orange colour", "camera", "computer", "television", "tv",
  ],
  time: [
    "time", "clock", "hour", "hours", "minute", "minutes", "second",
    "seconds", "day", "days", "week", "weeks", "month", "months", "year",
    "years", "today", "tomorrow", "yesterday", "morning", "afternoon",
    "evening", "night", "noon", "midnight", "monday", "tuesday",
    "wednesday", "thursday", "friday", "saturday", "sunday", "weekend",
    "calendar", "date", "season", "spring", "summer", "autumn", "fall",
    "winter", "early", "late", "soon", "now", "then", "before", "after",
    "already", "still", "yet", "always", "often", "sometimes", "never",
    "every day", "daily", "recently", "just now", "a moment", "while",
    "during", "until", "since", "ago", "later", "first", "last",
    "o'clock", "half past", "quarter", "schedule", "appointment",
    "deadline", "holiday", "vacation", "festival day", "new year",
  ],
  nature: [
    "weather", "rain", "raining", "sun", "sunny", "cloud", "cloudy",
    "wind", "windy", "snow", "storm", "typhoon", "thunder", "lightning",
    "rainbow", "sky", "star", "stars", "moon", "flower", "flowers",
    "tree", "trees", "grass", "garden", "park", "forest", "river",
    "lake", "water", "fire", "earth", "animal", "animals", "dog", "cat",
    "bird", "birds", "horse", "pig", "cow", "sheep", "rabbit", "snake",
    "dragon", "tiger", "monkey", "butterfly", "bee", "ant", "spider",
    "nature", "natural", "environment", "hot weather", "cold weather",
    "warm", "cool", "wet", "dry", "season", "leaf", "leaves", "plant",
    "plants", "seed", "stone", "rock", "sand", "wood", "bamboo",
  ],
  communication: [
    "phone", "telephone", "mobile", "smartphone", "call", "calling",
    "message", "text message", "email", "letter", "mail", "post office",
    "speak", "speaking", "talk", "talking", "say", "said", "tell",
    "listen", "listening", "hear", "heard", "voice", "sound", "noise",
    "news", "newspaper", "magazine", "radio", "internet", "website",
    "online", "computer", "photo", "photograph", "picture", "video",
    "chat", "discuss", "discussion", "introduce", "introduction",
    "greet", "greeting", "hello", "goodbye", "thank", "thanks",
    "sorry", "welcome", "congratulations", "invite",
    "invitation", "announce", "announcement", "report", "information",
    "ask", "asking", "reply", "respond", "shout", "whisper", "sing",
    "song", "music", "headphones", "microphone", "address book",
  ],
  leisure: [
    "movie", "film", "to watch", "to look", "awesome", "wonderful", "cinema", "theatre", "theater", "concert", "opera",
    "music", "song", "sing", "dance", "dancing", "play", "playing",
    "game", "games", "toy", "fun", "funny", "happy", "happiness",
    "enjoy", "interesting", "boring", "exciting", "beautiful", "pretty",
    "lovely", "cute", "art", "painting", "picture", "exhibition",
    "museum", "gallery", "festival", "celebrate", "celebration", "party",
    "lion dance", "lantern", "fireworks", "amusement", "park ride",
    "ferris wheel", "roller coaster", "swimming pool", "football",
    "basketball", "badminton", "tennis", "hobby", "hobbies", "collect",
    "collection", "photography", "fishing", "camping", "picnic",
    "shopping for fun", "karaoke", "mahjong", "chess", "cards",
    "love", "favourite", "favorite", "hope", "wish", "dream",
    "feel", "feeling", "feelings", "angry", "sad", "afraid", "worried",
    "surprised", "nervous", "proud", "shy", "brave", "kind", "friendly",
  ],
  home: [
    "home", "house", "apartment", "flat", "room", "living room",
    "bedroom", "bathroom", "kitchen", "door", "window", "wall", "floor",
    "roof", "stairs", "lift", "elevator", "furniture", "sofa", "table",
    "chair", "bed", "lamp", "curtain", "carpet", "mirror", "clock on",
    "key", "keys", "lock", "open the door", "close the door", "clean",
    "cleaning", "wash", "washing", "laundry", "clothes washing",
    "neighbour", "neighbor", "landlord", "rent", "move house", "moving",
    "decorate", "decoration", "paint the", "repair", "fix", "broken",
    "air conditioning", "fan", "heater", "fridge", "refrigerator",
    "washing machine", "toilet", "shower", "bath", "towel", "soap",
    "toothbrush", "makeup", "make-up", "lipstick", "perfume", "comb",
    "umbrella", "glasses", "sunglasses", "scarf", "gloves", "coat",
    "jacket", "sweater", "pyjamas", "pajamas", "blanket", "pillow",
    "building", "estate", "housing", "village house", "balcony",
    "garden at home", "pet", "sit", "stand", "lie down", "get up",
  ],
};

// Cantonese-character keywords per theme (substring match).
const CHAR_KEYWORDS: Record<string, string[]> = {
  food: ["食", "飲", "飯", "茶", "酒", "菜", "肉", "魚", "雞", "豬", "牛", "蛋", "麵", "湯", "果", "餅", "糖", "鹽", "甜", "酸", "辣", "餐", "餸", "碗", "筷", "廚", "餓", "渴", "飽"],
  health: ["病", "醫", "痛", "頭", "眼", "耳", "鼻", "口", "牙", "髮", "腳", "身", "血", "藥", "瞓", "攰", "咳", "發燒"],
  family: ["爸爸", "媽媽", "哥哥", "姐姐", "細佬", "細妹", "仔", "女", "爺", "嫲", "公公", "婆婆", "叔", "伯", "姨", "姑", "舅", "朋友", "先生", "太太", "小姐", "家人", "親戚"],
  travel: ["車", "船", "飛機", "地方", "路", "街", "橋", "港", "島", "山", "海", "站", "票", "旅行", "酒店", "地圖", "方向", "東", "南", "西", "北", "左", "右"],
  school: ["學", "書", "讀", "寫", "筆", "課", "老師", "學生", "學校", "字", "話", "語", "文", "考試", "功課", "字典"],
  shopping: ["買", "賣", "錢", "蚊", "店", "舖", "公司", "工", "老闆", "衫", "褲", "鞋", "帽", "錶", "袋", "銀行", "平", "貴"],
  time: ["時間", "點鐘", "今日", "聽日", "尋日", "朝早", "夜晚", "晏晝", "星期", "個月", "年", "日", "鐘", "秒鐘", "朝早", "夜晚"],
  nature: ["天氣", "落雨", "太陽", "雲", "打風", "風球", "風景", "雪", "花", "樹", "草", "河", "湖", "動物", "狗", "貓", "雀", "馬", "龍"],
  communication: ["電話", "講", "聽", "話", "信", "郵", "訊息", "新聞", "報紙", "相", "影", "聲", "叫", "問", "答"],
  leisure: ["戲", "電影", "音樂", "歌", "舞", "玩", "開心", "快樂", "靚", "美", "藝術", "畫", "節", "慶祝", "愛", "鍾意", "喜歡"],
  home: ["屋", "家", "房", "門", "窗", "牆", "床", "枱", "椅", "燈", "鎖匙", "廁所", "沖涼", "衫褲", "鄰居", "租"],
};

// Precise sub-themes, checked before the broad themes: a word whose
// gloss clearly names one of these subjects gets the illustration of
// that exact subject (a dog gets the animals scene, "red" the colours
// scene, a bus the vehicles scene…).
const SUBTHEME_GLOSS: Record<string, string[]> = {
  animals: ["animal", "animals", "dog", "cat", "bird", "birds", "panda", "horse", "pig", "cow", "sheep", "rabbit", "snake", "dragon", "tiger", "monkey", "butterfly", "bee", "ant", "spider", "pet", "mouse", "elephant", "lion", "bear", "chicken as animal", "duck", "frog", "turtle"],
  colors: ["colour", "color", "colours", "colors", "red", "blue", "green", "yellow", "pink", "purple", "black", "white", "grey", "gray", "brown", "golden", "rainbow", "paint", "painting colours"],
  clothes: ["clothes", "clothing", "shirt", "dress", "skirt", "trousers", "pants", "shoes", "shoe", "hat", "coat", "jacket", "sweater", "scarf", "gloves", "pyjamas", "pajamas", "wear", "wearing", "uniform", "socks", "underwear", "handbag"],
  body: ["body", "head", "face", "eye", "eyes", "ear", "ears", "nose", "mouth", "tooth", "teeth", "hair", "hand", "hands", "finger", "fingers", "arm", "leg", "foot", "feet", "neck", "shoulder", "knee", "stomach", "back", "skin", "bone", "blood", "heart"],
  emotions: ["happy", "happiness", "sad", "angry", "afraid", "scared", "worried", "surprised", "nervous", "proud", "shy", "brave", "feel", "feeling", "feelings", "love", "hate", "excited", "bored", "boring", "cry", "crying", "laugh", "laughing", "smile", "fear", "joy"],
  actions: ["run", "running", "walk", "walking", "jump", "jumping", "sit", "stand", "stand up", "sit down", "wave", "dance", "dancing", "climb", "climbing", "push", "pull", "carry", "throw", "catch", "kick", "hit", "open", "close", "give", "take", "put", "move", "turn", "fall", "fly", "flying"],
  numbers: ["number", "numbers", "count", "counting", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "hundred", "thousand", "first", "second", "third", "half", "double", "pair", "dozen"],
  vehicles: ["bus", "train", "tram", "ferry", "boat", "ship", "plane", "airplane", "taxi", "car", "bicycle", "bike", "motorcycle", "minibus", "subway", "metro", "mtr", "vehicle", "drive", "driving", "driver"],
  city: ["street", "road", "city", "town", "building", "buildings", "museum", "library", "post office", "park", "bridge", "district", "shop", "store", "market", "supermarket", "mall", "bank", "hotel", "restaurant building", "station"],
  market: ["fruit", "vegetable", "vegetables", "apple", "banana", "orange", "strawberry", "grape", "mango", "pineapple", "watermelon", "lemon", "tomato", "potato", "onion", "garlic", "wet market", "market stall", "fresh produce"],
  drinks: ["tea", "coffee", "juice", "milk", "beer", "wine", "bubble tea", "drink", "drinking", "thirsty", "cup of tea", "glass of", "bottle of"],
  cooking: ["cook", "cooking", "kitchen", "chef", "recipe", "fry", "fried", "steamed", "boiled", "roast", "bake", "wok", "stove", "oven", "chopsticks", "knife", "cut", "boil"],
  office: ["office", "work", "job", "boss", "manager", "salary", "employee", "colleague", "meeting", "interview", "career", "profession", "company", "business", "factory", "document", "documents"],
  media: ["phone", "telephone", "mobile", "smartphone", "camera", "television", "tv", "computer", "internet", "website", "online", "photo", "photograph", "video", "email", "headphones", "radio", "newspaper", "magazine"],
  music: ["music", "song", "sing", "singing", "concert", "guitar", "piano", "violin", "microphone", "karaoke", "opera", "melody", "instrument"],
  cinema: ["movie", "film", "cinema", "theatre", "theater", "actor", "actress", "popcorn", "screen"],
  sport: ["sport", "sports", "football", "basketball", "badminton", "tennis", "swimming", "swim", "exercise", "running race", "gym", "yoga", "hiking"],
  celebration: ["festival", "celebrate", "celebration", "party", "lion dance", "lantern", "fireworks", "birthday", "wedding", "new year", "christmas", "gift", "present", "balloon", "cake with candles"],
  furniture: ["furniture", "sofa", "table", "chair", "bed", "lamp", "wardrobe", "curtain", "carpet", "mirror", "desk", "shelf", "cupboard", "fridge", "refrigerator", "washing machine", "air conditioning", "fan"],
  directions: ["direction", "directions", "north", "south", "east", "west", "left", "right", "straight", "corner", "crossroads", "map", "near", "far", "opposite", "next to", "between", "behind", "in front", "above", "below", "inside", "outside", "here", "there", "where"],
  daynight: ["morning", "afternoon", "evening", "night", "noon", "midnight", "sunrise", "sunset", "daytime", "tonight", "dawn", "dusk"],
  compare: ["big", "small", "large", "little", "tall", "short", "long", "fast", "slow", "hot", "cold", "warm", "cool", "heavy", "light", "hard", "soft", "new", "old", "young", "beautiful", "pretty", "ugly", "good", "bad", "easy", "difficult", "expensive", "cheap", "more", "most", "than", "same", "different"],
  plants: ["flower", "flowers", "tree", "trees", "grass", "garden", "leaf", "leaves", "plant", "plants", "seed", "bamboo", "forest", "rose", "tulip", "sunflower"],
  doctor: ["doctor", "hospital", "patient", "medicine", "pill", "nurse", "dentist", "clinic", "ill", "illness", "sick", "disease", "fever", "cough", "flu", "pain", "hurt", "ache", "headache", "injury", "wound", "allergy"],
};
const SUBTHEME_CHARS: Record<string, string[]> = {
  animals: ["狗", "貓", "雀", "熊貓", "馬", "豬", "牛", "羊", "兔", "蛇", "龍", "老虎", "馬騮", "蝴蝶", "蜜蜂", "螞蟻", "蜘蛛", "動物", "鴨", "青蛙", "龜"],
  colors: ["顏色", "紅色", "藍色", "綠色", "黃色", "粉紅", "紫色", "黑色", "白色", "灰色", "啡色", "彩虹"],
  clothes: ["衫", "褲", "裙", "鞋", "帽", "外套", "冷衫", "頸巾", "手套", "睡衣", "制服", "襪", "著衫"],
  body: ["身體", "頭", "面", "眼", "耳", "鼻", "口", "牙", "頭髮", "手", "手指", "腳", "頸", "膊頭", "膝頭", "肚", "背脊", "皮膚", "骨", "血", "心"],
  emotions: ["開心", "唔開心", "嬲", "驚", "擔心", "緊張", "喊", "笑", "愛", "憎", "悶", "興奮"],
  actions: ["跑", "行路", "跳", "坐", "企", "揮手", "跳舞", "爬", "推", "拉", "拎", "掉", "接", "踢", "打", "開", "閂", "俾", "攞", "搬", "轉", "跌", "飛"],
  numbers: ["數字", "數目", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "百", "千", "第一", "一半", "一對"],
  vehicles: ["巴士", "火車", "電車", "渡輪", "船", "飛機", "的士", "車", "單車", "電單車", "小巴", "地鐵", "司機"],
  city: ["街", "路", "城市", "大廈", "博物館", "圖書館", "郵局", "公園", "橋", "區", "店", "舖", "市場", "超級市場", "商場", "銀行", "酒店", "站"],
  market: ["生果", "水果", "蔬菜", "蘋果", "香蕉", "橙", "士多啤梨", "提子", "芒果", "菠蘿", "西瓜", "檸檬", "番茄", "薯仔", "洋蔥", "蒜頭", "街市"],
  drinks: ["茶", "咖啡", "果汁", "牛奶", "啤酒", "紅酒", "珍珠奶茶", "飲", "口渴"],
  cooking: ["煮", "廚房", "廚師", "食譜", "炒", "蒸", "烚", "燒", "焗", "鑊", "爐", "筷子", "刀", "切"],
  office: ["辦公室", "工作", "工", "老闆", "經理", "人工", "同事", "開會", "見工", "公司", "生意", "工廠", "文件"],
  media: ["電話", "手機", "相機", "電視", "電腦", "上網", "網站", "相", "影相", "短片", "電郵", "耳機", "收音機", "報紙", "雜誌"],
  music: ["音樂", "歌", "唱歌", "演唱會", "結他", "鋼琴", "小提琴", "咪", "卡拉OK", "樂器"],
  cinema: ["電影", "戲院", "戲", "演員", "爆谷", "螢幕"],
  sport: ["運動", "足球", "籃球", "羽毛球", "網球", "游水", "做運動", "健身", "行山"],
  celebration: ["節日", "慶祝", "派對", "舞獅", "燈籠", "煙花", "生日", "結婚", "新年", "聖誕", "禮物", "氣球"],
  furniture: ["傢俬", "梳化", "枱", "椅", "床", "燈", "衣櫃", "窗簾", "地氈", "鏡", "書枱", "雪櫃", "洗衣機", "冷氣", "風扇"],
  directions: ["方向", "東", "南", "西", "北", "左", "右", "直行", "轉角", "十字路口", "地圖", "近", "遠", "對面", "隔籬", "中間", "後面", "前面", "上面", "下面", "入面", "出面", "呢度", "嗰度", "邊度"],
  daynight: ["朝早", "晏晝", "傍晚", "夜晚", "中午", "半夜", "日出", "日落", "今晚"],
  compare: ["大", "細", "高", "矮", "長", "短", "快", "慢", "熱", "凍", "暖", "涼", "重", "輕", "硬", "軟", "新", "舊", "靚", "醜", "好", "差", "容易", "難", "貴", "平", "多", "少", "一樣", "唔同"],
  plants: ["花", "樹", "草", "花園", "樹葉", "植物", "種子", "竹", "森林", "玫瑰", "鬱金香", "向日葵"],
  doctor: ["醫生", "醫院", "病人", "藥", "護士", "牙醫", "診所", "病", "發燒", "咳", "感冒", "痛", "頭痛", "受傷", "敏感"],
};
// Order matters: the most specific subject wins ties.
const SUBTHEME_ORDER = [
  "animals", "colors", "market", "drinks", "cooking", "vehicles",
  "cinema", "music", "sport", "celebration", "doctor", "body",
  "emotions", "clothes", "furniture", "media", "office", "city",
  "directions", "plants", "daynight", "numbers", "actions", "compare",
];

// Tie-break order: the most concrete, pictureable themes win first.
const THEME_ORDER = [
  "food", "health", "family", "travel", "school", "shopping", "time",
  "nature", "communication", "leisure", "home",
];

const CATEGORY_THEMES: Record<string, string> = {
  NUMERALS: "numbers",
  TIME: "time",
  COUNTRIES: "travel",
  PLACES: "travel",
  NAMES: "family",
  "PROPER NOUNS": "family",
  "PERSONAL PRONOUNS": "family",
  PRONOUNS: "family",
};

const GRAMMAR_CATEGORIES = new Set([
  "CLASSIFIERS", "GRAMMAR", "TENSES", "NEGATION", "AFFIRMATION",
  "POSSESSIVE", "TONE CHANGE", "INTERROGATIVE FORM", "DEMONSTRATIVES",
  "NOTES", "NOTE", "COMMENT",
]);

function glossScore(gloss: string, keywords: string[]): number {
  let score = 0;
  for (const kw of keywords) {
    // Whole-word / whole-phrase match so "eat" does not fire on
    // "weather" and "art" does not fire on "part".
    const pattern = new RegExp(
      `(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z]|$)`,
    );
    if (pattern.test(gloss)) score += kw.includes(" ") ? 3 : 2;
  }
  return score;
}

export function vocabThemeFor(entry: {
  chars: string;
  trads: string[];
  cats: string[];
}): string {
  const gloss = entry.trads.join(" ; ").toLowerCase();
  let best = "";
  let bestScore = 0;
  for (const theme of THEME_ORDER) {
    let score = glossScore(gloss, GLOSS_KEYWORDS[theme] ?? []);
    for (const kw of CHAR_KEYWORDS[theme] ?? []) {
      if (entry.chars.includes(kw)) score += kw.length > 1 ? 3 : 1;
    }
    if (score > bestScore) {
      bestScore = score;
      best = theme;
    }
  }
  // Precise sub-theme first: when the word clearly names a specific
  // subject, show that subject's scene.
  let subBest = "";
  let subScore = 0;
  for (const sub of SUBTHEME_ORDER) {
    let score = glossScore(gloss, SUBTHEME_GLOSS[sub] ?? []);
    for (const kw of SUBTHEME_CHARS[sub] ?? []) {
      if (entry.chars.includes(kw)) score += kw.length > 1 ? 3 : 1;
    }
    if (score > subScore) {
      subScore = score;
      subBest = sub;
    }
  }
  const foodish = ["market", "drinks", "cooking"].includes(subBest);
  if (entry.cats.includes("CLASSIFIERS") && best !== "food" && !foodish) {
    return "expressions";
  }
  if (subScore >= 2 && subBest) {
    // "one/two/…" appear inside many glosses; only trust the numbers
    // scene for actual numerals or a stronger match.
    if (subBest !== "numbers" || entry.cats.includes("NUMERALS") || subScore >= 3) {
      return subBest;
    }
  }
  // A clear semantic match beats the grammatical category; a weak one
  // (a single stray character) does not.
  if (bestScore >= 3) return best;
  for (const cat of entry.cats) {
    const themed = CATEGORY_THEMES[cat];
    if (themed) return themed;
  }
  if (entry.cats.some((c) => GRAMMAR_CATEGORIES.has(c))) return "expressions";
  if (bestScore > 0) return best;
  if (entry.cats.includes("EXPRESSIONS")) return "expressions";
  // Abstract verbs and adjectives get the speech-bubble scene; concrete
  // nouns without a clearer theme get the study scene.
  if (entry.cats.includes("VERBS") || entry.cats.includes("ADJECTIVES")) {
    return "expressions";
  }
  return "school";
}

/* Sober masculine versions of every vocabulary theme illustration:
   the same scenes re-graded as slate / steel-blue duotones, shown
   when a masculine theme (light or dark) is active. */
export const VOCAB_THEME_IMAGES_SOBER: Record<string, string> = {
  food: foodSoberImg,
  family: familySoberImg,
  home: homeSoberImg,
  travel: travelSoberImg,
  school: schoolSoberImg,
  shopping: shoppingSoberImg,
  time: timeSoberImg,
  nature: natureSoberImg,
  health: healthSoberImg,
  communication: communicationSoberImg,
  leisure: leisureSoberImg,
  expressions: expressionsSoberImg,
  animals: animalsSoberImg,
  colors: colorsSoberImg,
  clothes: clothesSoberImg,
  body: bodySoberImg,
  emotions: emotionsSoberImg,
  actions: actionsSoberImg,
  numbers: numbersSoberImg,
  vehicles: vehiclesSoberImg,
  city: citySoberImg,
  market: marketSoberImg,
  drinks: drinksSoberImg,
  cooking: cookingSoberImg,
  office: officeSoberImg,
  media: mediaSoberImg,
  music: musicSoberImg,
  cinema: cinemaSoberImg,
  sport: sportSoberImg,
  celebration: celebrationSoberImg,
  furniture: furnitureSoberImg,
  directions: directionsSoberImg,
  daynight: daynightSoberImg,
  compare: compareSoberImg,
  plants: plantsSoberImg,
  doctor: doctorSoberImg,
};
