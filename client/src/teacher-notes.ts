// Teacher additions, written for this app lesson by lesson: extra
// vocabulary, one grammar focus and one cultural note per lesson,
// filling gaps the original lessons leave (many have no notes at
// all). They are rendered in their own clearly labelled section and
// never alter Lam's original dialogue, vocabulary or notes. The
// English text goes through the same translation system as the rest
// of the course content, so it displays in the interface language.
// Rule (Lam, 2026-12-30): whenever the grammar or culture text
// mentions Chinese characters, their jyutping pronunciation (with
// superscript tones) follows immediately in parentheses — every
// mention, including repeats and example sentences.
export interface TeacherNote {
  vocab: [string, string, string][]; // characters, jyutping, meaning
  grammar: string;
  culture: string;
}

export const TEACHER_NOTES: Record<number, TeacherNote> = {
  0: { vocab: [["點稱呼", "dim² cing¹ fu¹", "how should I address you?"], ["名片", "ming⁴ pin²", "name card"], ["幸會", "hang⁶ wui⁶", "pleased to meet you (polite)"]],
    grammar: "貴姓 (gwai³ sing³) is the polite way to ask a surname — 貴 (gwai³) means “honourable”. Answer with 我姓… (ngo⁵ sing³…, “my surname is…”); 叫 (giu³) is for the full name or what people call you: 我叫阿玲 (ngo⁵ giu³ aa³ ling⁴).",
    culture: "Chinese names put the surname first. Addressing someone as surname + 先生 (sin¹ saang¹, Mr), 小姐 (siu² ze², Miss) or 太太 (taai³ taai², Mrs) is polite; using a first name alone can feel too familiar with elders or new acquaintances." },
  1: { vocab: [["朝早", "ziu¹ zou²", "morning (colloquial)"], ["瞓醒", "fan³ seng²", "to wake up"], ["精神", "zing¹ san⁴", "energetic, in good spirits"]],
    grammar: "您 (nei⁵) is the respectful “you”, used with elders, teachers and customers; 你 (nei⁵) is the everyday form. In spoken Cantonese 早晨 (zou² san⁴) is the natural morning greeting.",
    culture: "Greetings often show care rather than just saying hello: 食咗飯未呀？ (sik⁶ zo² faan⁶ mei⁶ aa³? “have you eaten yet?”) is a warm way to greet someone around mealtimes." },
  2: { vocab: [["戲飛", "hei³ fei¹", "cinema ticket"], ["場次", "coeng⁴ ci³", "showtime, screening"], ["字幕", "zi⁶ mok⁶", "subtitles"]],
    grammar: "鍾意 (zung¹ ji³) is followed directly by a verb: 我鍾意睇電影 (ngo⁵ zung¹ ji³ tai² din⁶ jing²). 想 (soeng²) is “would like to” for a specific plan; 要 (jiu³) is stronger, “want / need to”.",
    culture: "Hong Kong cinema is famous across Asia. Local films are in Cantonese, and most screenings carry both Chinese and English subtitles — great listening practice." },
  3: { vocab: [["平", "peng⁴", "cheap"], ["貴", "gwai³", "expensive"], ["找錢", "zaau² cin⁴", "to give change"]],
    grammar: "幾多錢？ (gei² do¹ cin⁴?) asks “how much?” for any price. Note the classifier 枝 (zi¹) for pen-like objects: 一枝筆 (jat¹ zi¹ bat¹). Every noun takes its own classifier in Cantonese.",
    culture: "Prices in shops and malls are fixed, but at street markets a friendly 平啲啦 (peng⁴ di¹ laa¹, “a bit cheaper, please”) is normal — bargaining is part of the fun there." },
  4: { vocab: [["兄弟姊妹", "hing¹ dai⁶ zi² mui⁶", "siblings"], ["親戚", "can¹ cik¹", "relatives"], ["獨生女", "duk⁶ sang¹ neoi⁵", "only daughter"]],
    grammar: "個 (go³) is the general classifier for people: 五個人 (ng⁵ go³ jan⁴). 位 (wai⁶) is the polite version, as in 一位客人 (jat¹ wai⁶ haak³ jan⁴, one guest/customer).",
    culture: "Cantonese family words are precise: elder and younger brothers and sisters each have their own term (哥哥 go⁴ go¹, 弟弟 dai⁶ dai², 姐姐 ze⁴ ze¹, 妹妹 mui⁴ mui²), and relatives are named by side of the family." },
  5: { vocab: [["鏡頭", "geng³ tau⁴", "camera lens"], ["影相", "jing² soeng²", "to take a photo"], ["保養", "bou² joeng⁵", "warranty"]],
    grammar: "部 (bou⁶) is the classifier for machines like cameras and phones: 一部相機 (jat¹ bou⁶ soeng² gei¹). Adjectives come before the noun: 一部新相機 (jat¹ bou⁶ san¹ soeng² gei¹), “a new camera”.",
    culture: "Hong Kong is a famous place to buy electronics. Check whether a product is 行貨 (hong⁴ fo³, official local stock with warranty) or 水貨 (seoi² fo³, parallel import, cheaper but often no local warranty)." },
  6: { vocab: [["發音", "faat³ jam¹", "pronunciation"], ["流利", "lau⁴ lei⁶", "fluent"], ["練習", "lin⁶ zaap⁶", "to practise"]],
    grammar: "Verb + 得 (dak¹) + adjective describes how well something is done: 你讀得好好聽 (nei⁵ duk⁶ dak¹ hou² hou² teng¹), “you read (it) very pleasantly”. The 得 (dak¹) links the verb to its result.",
    culture: "Cantonese has six main tones, so 好聽 (hou² teng¹, pleasant to hear) often praises clear tones. Language-exchange partners in Hong Kong commonly swap Cantonese for French or English over coffee." },
  7: { vocab: [["遙控", "jiu⁴ hung³", "remote control"], ["頻道", "pan⁴ dou⁶", "TV channel"], ["螢幕", "jing⁴ mok⁶", "screen"]],
    grammar: "嘅 (ge³) links a possessor or description to a noun: 我哋新買嘅電視機 (ngo⁵ dei⁶ san¹ maai⁵ ge³ din⁶ si⁶ gei¹), “the TV we newly bought”. It works like “'s” and also like “that/which”.",
    culture: "Television dramas from Hong Kong shaped Cantonese pop culture for decades — many learners first meet everyday Cantonese through TVB series and Cantopop songs." },
  8: { vocab: [["校園", "haau⁶ jyun⁴", "campus"], ["課室", "fo³ sat¹", "classroom"], ["圖書館", "tou⁴ syu¹ gun²", "library"]],
    grammar: "喺 (hai²) means “to be at” a place: 學校喺邊度？ (hok⁶ haau⁶ hai² bin¹ dou⁶?) “Where is the school?” Answer with 喺 (hai²) + place, e.g. 喺山上面 (hai² saan¹ soeng⁶ min⁶, on the hill).",
    culture: "Hong Kong schools are often tall buildings in dense neighbourhoods; many students travel by MTR, bus or school bus (校車 haau⁶ ce¹) from quite far away." },
  9: { vocab: [["機票", "gei¹ piu³", "plane ticket"], ["酒店", "zau² dim³", "hotel"], ["手信", "sau² seon³", "souvenir (gift from a trip)"]],
    grammar: "去咗 (heoi³ zo²) says you went (a completed trip), while 去過 (heoi³ gwo³) talks about experience: 你去過日本未？ (nei⁵ heoi³ gwo³ jat⁶ bun² mei⁶?) “Have you ever been to Japan?”",
    culture: "Bringing back 手信 (sau² seon³) — small edible gifts for family and colleagues — is a beloved custom after travelling, especially from Japan." },
  10: { vocab: [["小息", "siu² sik¹", "short break (at school)"], ["放學", "fong³ hok⁶", "to finish school for the day"], ["遲到", "ci⁴ dou³", "to be late"]],
    grammar: "幾點鐘？ (gei² dim² zung¹?) asks the time. 落堂 (lok⁶ tong⁴) is the end of a class; 放學 (fong³ hok⁶) is the end of the whole school day.",
    culture: "Hong Kong school days are long and homework-heavy; after-school tutoring (補習 bou² zaap⁶) is a big part of many students' lives." },
  11: { vocab: [["簽證", "cim¹ zing³", "visa"], ["寄宿", "gei³ suk¹", "homestay, boarding"], ["掛住", "gwaa³ zyu⁶", "to miss (someone)"]],
    grammar: "八個幾月 (baat³ go³ gei² jyut⁶) means “eight months and a bit”: 幾 (gei²) after a number adds an approximate extra. Similarly 十幾蚊 (sap⁶ gei² man¹) is “ten-something dollars”.",
    culture: "Studying abroad is common for Hong Kong students; families often keep in touch with daily video calls — and send parcels of home food." },
  12: { vocab: [["發燒", "faat³ siu¹", "to have a fever"], ["咳", "kat¹", "to cough"], ["藥房", "joek⁶ fong⁴", "pharmacy"]],
    grammar: "病咗 (beng⁶ zo²) uses 咗 (zo²) to mark a change of state: “(I) have become ill”. Compare 我病 (ngo⁵ beng⁶, I am ill, a state) with 我病咗 (ngo⁵ beng⁶ zo², I fell ill).",
    culture: "For minor illness people usually see a neighbourhood doctor (睇醫生 tai² ji¹ saang¹) and receive medicine on the spot, plus a 病假紙 (beng⁶ gaa³ zi², sick-leave note) for work or school." },
  13: { vocab: [["路口", "lou⁶ hau²", "junction, crossing"], ["轉彎", "zyun³ waan¹", "to turn (a corner)"], ["直行", "zik⁶ haang⁴", "to go straight"]],
    grammar: "點行？ (dim² haang⁴?) asks “how do I get there?” Direction words come before the verb: 向左轉 (hoeng³ zo² zyun³, turn left), 向右轉 (hoeng³ jau⁶ zyun³, turn right).",
    culture: "In the MTR, exits are lettered (A, B, C…) and choosing the right exit matters — locals give directions by exit letter as much as by street name." },
  14: { vocab: [["招牌菜", "ziu¹ paai⁴ coi³", "signature dish"], ["埋單", "maai⁴ daan¹", "the bill, please"], ["唔該", "m⁴ goi¹", "please / thank you (for a service)"]],
    grammar: "款 (fun²) is the classifier for dishes and styles: 幾款餸 (gei² fun² sung³), “a few dishes”. 請…介紹…俾我哋 (ceng² … gaai³ siu⁶ … bei² ngo⁵ dei⁶) shows 俾 (bei²) marking the receiver: “introduce … to us”.",
    culture: "At a Cantonese restaurant, tea is poured for others before yourself, and tapping two fingers on the table silently says thank you when someone refills your cup." },
  15: { vocab: [["留言", "lau⁴ jin⁴", "to leave a message"], ["覆電話", "fuk¹ din⁶ waa²", "to return a phone call"], ["唔方便", "m⁴ fong¹ bin⁶", "inconvenient, not a good time"]],
    grammar: "之後 (zi¹ hau⁶) means “after”: 佢番嚟之後 (keoi⁵ faan¹ lai⁴ zi¹ hau⁶), “after she comes back”. 打俾我電話 (daa² bei² ngo⁵ din⁶ waa²) puts the receiver after 俾 (bei²): “phone me”.",
    culture: "Answering the phone with 喂 (wai²) is normal and friendly in Cantonese — it is not rude like a bare “hello?” can sound in English." },
  16: { vocab: [["聲調", "sing¹ diu⁶", "tone (of a syllable)"], ["母語", "mou⁵ jyu⁵", "mother tongue"], ["口音", "hau² jam¹", "accent"]],
    grammar: "同…一樣 (tung⁴ … jat¹ joeng⁶) makes comparisons of equality: 中文同法文一樣好聽 (zung¹ man⁴ tung⁴ faat³ man⁴ jat¹ joeng⁶ hou² teng¹), “Chinese sounds as good as French”. Add 咁 (gam³) before the adjective for emphasis.",
    culture: "Written Chinese in Hong Kong is mostly standard written Chinese, while speech is Cantonese — so a text read aloud character by character sounds quite different from conversation." },
  17: { vocab: [["搬屋", "bun¹ uk¹", "to move house"], ["鄰居", "leon⁴ geoi¹", "neighbour"], ["入伙", "jap⁶ fo²", "housewarming"]],
    grammar: "搬嚟 (bun¹ lai⁴) uses 嚟 (lai⁴) as a directional complement: the movement comes towards the speaker. The opposite is 搬走 (bun¹ zau², move away).",
    culture: "An 入伙飯 (jap⁶ fo² faan⁶, housewarming meal) welcomes friends to a new home; guests often bring fruit or a small gift, and red is a lucky colour for the occasion." },
  18: { vocab: [["牆", "coeng⁴", "wall"], ["釘", "deng¹", "nail"], ["水平", "seoi² ping⁴", "level, horizontal"]],
    grammar: "幅 (fuk¹) is the classifier for paintings and pictures: 一幅畫 (jat¹ fuk¹ waa²). 掛喺邊？ (gwaa³ hai² bin¹?) asks where to hang something — 喺 (hai²) marks the location where it ends up.",
    culture: "Where art and furniture are placed is often guided by 風水 (fung¹ seoi²) ideas about balance and flow, even in very modern flats." },
  19: { vocab: [["樓下", "lau⁴ haa⁶", "downstairs"], ["等緊", "dang² gan²", "waiting (right now)"], ["催", "ceoi¹", "to hurry someone up"]],
    grammar: "緊 (gan²) after a verb is the progressive: 等緊 (dang² gan²) means “in the middle of waiting”. Compare 咗 (zo², completed) and 過 (gwo³, experience).",
    culture: "Meeting “downstairs” is a Hong Kong classic: with high-rise living, friends gather at the building entrance or the nearest MTR exit." },
  20: { vocab: [["花名", "faa¹ ming⁴", "nickname"], ["英文名", "jing¹ man⁴ ming⁴", "English name"], ["點讀", "dim² duk⁶", "how is it pronounced?"]],
    grammar: "呀 (aa³) at the end of a question softens it and sounds friendly: 你叫乜嘢名呀？ (nei⁵ giu³ mat¹ je⁵ meng² aa³?) Without it, the same question can sound abrupt.",
    culture: "Many Hong Kong people use an English first name alongside their Chinese name, at school and at work — you may be introduced with both." },
  21: { vocab: [["興趣", "hing³ ceoi³", "interest, hobby"], ["得閒", "dak¹ haan⁴", "to have free time"], ["週末", "zau¹ mut⁶", "weekend"]],
    grammar: "鍾意做乜嘢呀？ (zung¹ ji³ zou⁶ mat¹ je⁵ aa³?) — “What do you like doing?” Answer with 我鍾意 (ngo⁵ zung¹ ji³) + activity. 對…有興趣 (deoi³ … jau⁵ hing³ ceoi³) means “to be interested in…”.",
    culture: "Hiking, yum cha with family, and shopping are classic Hong Kong weekend pleasures; Sunday is the big family day." },
  22: { vocab: [["展覽", "zin² laam⁵", "exhibition"], ["門票", "mun⁴ piu³", "admission ticket"], ["藝術家", "ngai⁶ seot⁶ gaa¹", "artist"]],
    grammar: "可以 (ho² ji⁵) means “can / may”: 我哋可以去邊度睇畫展呀？ (ngo⁵ dei⁶ ho² ji⁵ heoi³ bin¹ dou⁶ tai² waa² zin² aa³?) It asks about possibility or permission, softer than a direct plan.",
    culture: "Hong Kong's museums are inexpensive, and some offer free admission on certain days; the West Kowloon Cultural District is the newest arts hub." },
  23: { vocab: [["星期", "sing¹ kei⁴", "week; day of the week"], ["月尾", "jyut⁶ mei⁵", "end of the month"], ["紀念日", "gei² nim⁶ jat⁶", "anniversary"]],
    grammar: "Dates go from large to small: year, month, day — 今日係幾月幾號呀？ (gam¹ jat⁶ hai⁶ gei² jyut⁶ gei² hou⁶ aa³?) “What month and day is it today?” 號 (hou⁶) is used for the day of the month in speech.",
    culture: "Alongside the solar calendar, the lunar calendar still sets festivals like Chinese New Year and Mid-Autumn; many calendars print both." },
  24: { vocab: [["開場", "hoi¹ coeng⁴", "the show starts"], ["散場", "saan³ coeng⁴", "the show ends, audience leaves"], ["預訂", "jyu⁶ deng⁶", "to book in advance"]],
    grammar: "幾點去睇戲？ (gei² dim² heoi³ tai² hei³?) puts the time before the verb: Cantonese time expressions come early in the sentence, unlike English.",
    culture: "Cinema tickets in Hong Kong are often booked by seat on an app; arriving for trailers is optional, but assigned seats are the norm." },
  25: { vocab: [["型號", "jing⁴ hou⁶", "model (of a product)"], ["合約", "hap⁶ joek³", "contract"], ["充電", "cung¹ din⁶", "to charge (a battery)"]],
    grammar: "部 (bou⁶) is also the classifier for phones: 一部電話 (jat¹ bou⁶ din⁶ waa²). 幾多錢呀？ (gei² do¹ cin⁴ aa³?) with 呀 (aa³) keeps the price question friendly.",
    culture: "Phone shops cluster in malls like Sin Tat Plaza in Mong Kok, famous for new and second-hand phones and accessories." },
  26: { vocab: [["禮物", "lai⁵ mat⁶", "gift"], ["心意", "sam¹ ji³", "thoughtfulness behind a gift"], ["包裝", "baau¹ zong¹", "packaging, wrapping"]],
    grammar: "送乜嘢畀朋友？ (sung³ mat¹ je⁵ bei² pang⁴ jau⁵?) — 畀 (bei²) introduces the receiver. The pattern is 送 (sung³) + thing + 畀 (bei²) + person.",
    culture: "Avoid giving clocks (鐘 zung¹ sounds like the word for “end” at funerals) or sharp objects; gifts in pairs and red wrapping are considered lucky." },
  27: { vocab: [["號碼", "hou⁶ maa⁵", "number"], ["區號", "keoi¹ hou⁶", "area code"], ["記低", "gei³ dai¹", "to note down"]],
    grammar: "Phone numbers are read digit by digit: 幾多號？ (gei² do¹ hou⁶?) asks for the number. Two is read 二 (ji⁶) in numbers, even though “two things” is 兩個 (loeng⁵ go³).",
    culture: "Hong Kong numbers have eight digits and no area code inside the city; mobile numbers usually start with 5, 6 or 9." },
  28: { vocab: [["蝦餃", "haa¹ gaau²", "shrimp dumpling"], ["燒賣", "siu¹ maai²", "pork and shrimp dumpling"], ["普洱", "pou² lei²", "pu'er tea"]],
    grammar: "籠 (lung⁴) is the classifier for a steamer basket of dim sum: 一籠蝦餃 (jat¹ lung⁴ haa¹ gaau²). 件 (gin⁶) counts individual pieces.",
    culture: "飲茶 (jam² caa⁴, yum cha, literally “drink tea”) is a social ritual: dim sum is shared, tea is refilled by lifting the pot lid, and elders are served first." },
  29: { vocab: [["利是", "lai⁶ si⁶", "red packet (lucky money)"], ["拜年", "baai³ nin⁴", "New Year visits and greetings"], ["年糕", "nin⁴ gou¹", "New Year rice cake"]],
    grammar: "中國新年你做乜嘢呀？ (zung¹ gwok³ san¹ nin⁴ nei⁵ zou⁶ mat¹ je⁵ aa³?) asks about plans. Add 會 (wui⁵) for “will”: 我會去拜年 (ngo⁵ wui⁵ heoi³ baai³ nin⁴), “I will go New Year visiting”.",
    culture: "Married people give 利是 (lai⁶ si⁶) to children and unmarried juniors; greetings like 恭喜發財 (gung¹ hei² faat³ coi⁴, wishing you prosperity) are exchanged everywhere." },
  30: { vocab: [["街市", "gaai¹ si⁵", "street market"], ["小食", "siu² sik⁶", "snacks, street food"], ["人山人海", "jan⁴ saan¹ jan⁴ hoi²", "huge crowds (idiom)"]],
    grammar: "去旺角玩一日 (heoi³ wong⁶ gok³ waan² jat¹ jat⁶): the duration 一日 (jat¹ jat⁶, one day) comes after the verb phrase. Time spent follows the action in Cantonese.",
    culture: "Mong Kok is one of the densest shopping areas on earth — Ladies' Market, Sneaker Street and endless snack stalls in a few blocks." },
  31: { vocab: [["海旁", "hoi² pong⁴", "waterfront, seaside promenade"], ["星光大道", "sing¹ gwong¹ daai⁶ dou⁶", "Avenue of Stars"], ["碼頭", "maa⁵ tau⁴", "pier"]],
    grammar: "有嘢睇嘅地方 (jau⁵ je⁵ tai² ge³ dei⁶ fong¹) means “a place where there is something to see”: 嘅 (ge³) turns the clause before it into a description of the noun after it.",
    culture: "The Star Ferry across Victoria Harbour, running since 1888, is still the most scenic few dollars you can spend in Hong Kong." },
  32: { vocab: [["面試", "min⁶ si³", "job interview"], ["履歷", "lei⁵ lik⁶", "CV, résumé"], ["人工", "jan⁴ gung¹", "salary (colloquial)"]],
    grammar: "見工 (gin³ gung¹) literally “see work” means to attend a job interview. 經驗 (ging¹ jim⁶) is experience: 有冇經驗？ (jau⁵ mou⁵ ging¹ jim⁶?)",
    culture: "Central is Hong Kong's business and finance heart; interview dress is formal, and bilingual Cantonese–English ability is highly valued." },
  33: { vocab: [["機動遊戲", "gei¹ dung⁶ jau⁴ hei³", "amusement rides"], ["排隊", "paai⁴ deoi²", "to queue"], ["刺激", "ci³ gik¹", "thrilling, exciting"]],
    grammar: "去遊樂場玩 (heoi³ jau⁴ lok⁶ coeng⁴ waan²) uses two verbs in a row: go + play, where the second verb gives the purpose of the first.",
    culture: "Ocean Park, opened in 1977, mixes rides with animal exhibits; its cable car over the sea is an attraction in itself." },
  34: { vocab: [["山頂", "saan¹ deng²", "the Peak, hilltop"], ["行山", "haang⁴ saan¹", "to hike"], ["風景", "fung¹ ging²", "scenery"]],
    grammar: "去山頂行山 (heoi³ saan¹ deng² haang⁴ saan¹) again chains purpose: go to the Peak in order to hike. 坐車去 (co⁵ ce¹ heoi³, go by vehicle) vs 行路去 (haang⁴ lou⁶ heoi³, go on foot).",
    culture: "Hong Kong is 70% countryside: hiking (行山 haang⁴ saan¹) is a national pastime, and the Peak's circular trail gives harbour views with little climbing." },
  35: { vocab: [["紅館", "hung⁴ gun²", "Hong Kong Coliseum"], ["歌迷", "go¹ mai⁴", "music fans"], ["安哥", "on¹ go¹", "encore (from English)"]],
    grammar: "睇演唱會 (tai² jin² coeng³ wui²): 睇 (tai²) covers watching shows, films and matches. 聽演唱會 (teng¹ jin² coeng³ wui²) emphasises listening; both are heard.",
    culture: "The Coliseum in Hung Hom is the legendary home of Cantopop concerts; playing 紅館 (hung⁴ gun²) is a milestone in a singer's career." },
  36: { vocab: [["過關", "gwo³ gwaan¹", "to cross the border"], ["高鐵", "gou¹ tit³", "high-speed rail"], ["食嘢", "sik⁶ je⁵", "to eat (colloquial)"]],
    grammar: "食嘢 (sik⁶ je⁵) is the colloquial “eat something”; 食飯 (sik⁶ faan⁶) specifically means having a meal (rice). 嘢 (je⁵) is the everyday word for “thing/stuff”.",
    culture: "Day trips to Shenzhen for food and shopping are popular; bring your travel document for the border and expect mobile payment everywhere." },
  37: { vocab: [["船期", "syun⁴ kei⁴", "ferry schedule"], ["海鮮", "hoi² sin¹", "seafood"], ["平安包", "ping⁴ on¹ baau¹", "peace bun (Cheung Chau specialty)"]],
    grammar: "坐船去長洲 (co⁵ syun⁴ heoi³ coeng⁴ zau¹): 坐 (co⁵) + vehicle + 去 (heoi³) + place is the pattern for travelling by transport — 坐船 (co⁵ syun⁴), 坐巴士 (co⁵ baa¹ si²), 坐地鐵 (co⁵ dei⁶ tit³).",
    culture: "Cheung Chau has no cars, famous seafood, and the Bun Festival (太平清醮 taai³ ping⁴ cing¹ ziu³) with its bun-scrambling towers." },
  38: { vocab: [["葡撻", "pou⁴ taat³", "Portuguese egg tart"], ["大三巴", "daai⁶ saam¹ baa¹", "Ruins of St. Paul's"], ["賭場", "dou² coeng⁴", "casino"]],
    grammar: "去澳門旅行 (heoi³ ou³ mun² leoi⁵ hang⁴): 旅行 (leoi⁵ hang⁴) is travel as an activity; 旅遊 (leoi⁵ jau⁴) is tourism, often in compounds like 旅遊區 (leoi⁵ jau⁴ keoi¹).",
    culture: "Macau blends Cantonese and Portuguese heritage — street signs are bilingual, and the egg tart is a must-try alongside the historic centre." },
  39: { vocab: [["粵劇", "jyut⁶ kek⁶", "Cantonese opera"], ["飲茶", "jam² caa⁴", "yum cha (dim sum tea meal)"], ["街坊", "gaai¹ fong¹", "neighbourhood folks"]],
    grammar: "傾 (king¹) means to chat or discuss informally: 傾廣東文化 (king¹ gwong² dung¹ man⁴ faa³), “chatting about Cantonese culture”. Formal discussion is 討論 (tou² leon⁶).",
    culture: "Cantonese opera is UNESCO-listed intangible heritage; together with yum cha and dai pai dong food stalls it anchors local identity." },
  40: { vocab: [["活化", "wut⁶ faa³", "revitalisation"], ["保育", "bou² juk⁶", "conservation, preservation"], ["唐樓", "tong⁴ lau⁴", "tong lau (old tenement building)"]],
    grammar: "計劃 (gai³ waak⁶) is a plan or project; formal discussion uses words like 討論 (tou² leon⁶), 影響 (jing² hoeng², influence) and 社區 (se⁵ keoi¹, community) — a step up from everyday speech.",
    culture: "Hong Kong debates how to renew old districts while keeping 唐樓 (tong⁴ lau⁴), markets and street life — revitalisation versus demolition is a recurring public argument." },
};

/* ================= Canton (Guangzhou) vs Hong Kong =================
   Lam, 2026-12-31: in the teacher's notes, distinguish vocabulary
   that is typical of Canton (Guangzhou) from vocabulary typical of
   Hong Kong whenever such a distinction exists, and allow cultural
   notes for each region. "Typical of" is deliberately not "only
   used in": Cantonese is one language across the Pearl River Delta,
   many words are understood everywhere, and usage overlaps (media,
   migration, family ties). Each entry therefore says where a word
   is most at home and gives the counterpart heard in the other
   city when there is one. English text goes through the same
   content-translation system as the rest of the teacher notes;
   characters are always followed by jyutping in parentheses. */
export type RegionCode = "canton" | "hk" | "both";

export interface RegionVocab {
  chars: string;
  jyut: string;
  meaning: string;
  region: RegionCode;
  /** Counterpart more typical of the other city, when one exists. */
  counterpart?: [string, string, string]; // chars, jyutping, region label key
  note: string;
}

export const REGION_VOCAB: RegionVocab[] = [
  { chars: "茶餐廳", jyut: "caa⁴ caan¹ teng¹", meaning: "cha chaan teng (Hong Kong-style café)", region: "hk", note: "A Hong Kong institution: fast, cheap East-meets-West meals — milk tea, pineapple buns, instant noodles. Guangzhou has cafés too, but not this exact format." },
  { chars: "早茶", jyut: "zou² caa⁴", meaning: "morning tea (yum cha breakfast)", region: "canton", counterpart: ["飲茶", "jam² caa⁴", "hk"], note: "In Guangzhou people go for 早茶 (zou² caa⁴) and say 一盅兩件 (jat¹ zung¹ loeng⁵ gin⁶, “one pot, two pieces”); in Hong Kong the same ritual is usually just 飲茶 (jam² caa⁴), at any hour." },
  { chars: "涼茶", jyut: "loeng⁴ caa⁴", meaning: "herbal tea (cooling medicinal tea)", region: "canton", note: "Guangzhou is the home of 涼茶 (loeng⁴ caa⁴) shops: bitter herbal brews against heat and humidity, chosen by how your body feels — 上火 (soeng⁵ fo², “heat rising”) or 濕熱 (sap¹ jit⁶, damp-heat)." },
  { chars: "老火湯", jyut: "lou⁵ fo² tong¹", meaning: "slow-simmered soup", region: "canton", counterpart: ["靚湯", "leng³ tong¹", "hk"], note: "Guangzhou families simmer 老火湯 (lou⁵ fo² tong¹) for hours; Hong Kong menus more often praise a 靚湯 (leng³ tong¹, a fine soup) or 例湯 (lai⁶ tong¹, the soup of the day)." },
  { chars: "的士", jyut: "dik¹ si²", meaning: "taxi", region: "hk", counterpart: ["出租車", "ceot¹ zou¹ ce¹", "canton"], note: "的士 (dik¹ si²) is the everyday Hong Kong word (from English “taxi”); in Guangzhou you will also hear 出租車 (ceot¹ zou¹ ce¹), the standard written word, and 打車 (daa² ce¹) for hailing one by app." },
  { chars: "巴士", jyut: "baa¹ si²", meaning: "bus", region: "hk", counterpart: ["公交車", "gung¹ gaau¹ ce¹", "canton"], note: "巴士 (baa¹ si², from “bus”) is Hong Kong usage; Guangzhou signs and announcements say 公交車 (gung¹ gaau¹ ce¹) or 公共汽車 (gung¹ gung⁶ hei³ ce¹)." },
  { chars: "小巴", jyut: "siu² baa¹", meaning: "minibus", region: "hk", note: "Hong Kong's minibuses: green ones run fixed routes, red ones (紅van, hung⁴ wen¹) are flexible and famously fast — you shout your stop to the driver." },
  { chars: "電車", jyut: "din⁶ ce¹", meaning: "tram", region: "hk", note: "The double-decker trams of Hong Kong Island, nicknamed 叮叮 (ding¹ ding¹) after their bell. Guangzhou's modern tram (有軌電車, jau⁵ gwai² din⁶ ce¹) is a different, newer system." },
  { chars: "八達通", jyut: "baat³ daat⁶ tung¹", meaning: "Octopus card", region: "hk", counterpart: ["羊城通", "joeng⁴ sing⁴ tung¹", "canton"], note: "Hong Kong pays for transport, shops and vending machines with 八達通 (baat³ daat⁶ tung¹); Guangzhou's equivalent card is 羊城通 (joeng⁴ sing⁴ tung¹), now mostly replaced by phone payment." },
  { chars: "雪櫃", jyut: "syut³ gwai⁶", meaning: "refrigerator", region: "hk", counterpart: ["冰箱", "bing¹ soeng¹", "canton"], note: "A classic pair: Hong Kong says 雪櫃 (syut³ gwai⁶, “snow cupboard”), Guangzhou 冰箱 (bing¹ soeng¹, “ice box”). Both are understood in both cities." },
  { chars: "冷氣", jyut: "laang⁵ hei³", meaning: "air conditioning", region: "hk", counterpart: ["空調", "hung¹ tiu⁴", "canton"], note: "開冷氣 (hoi¹ laang⁵ hei³, switch on the air-con) in Hong Kong; 開空調 (hoi¹ hung¹ tiu⁴) in Guangzhou." },
  { chars: "士多", jyut: "si⁶ do¹", meaning: "small neighbourhood store", region: "hk", counterpart: ["小賣部", "siu² maai⁶ bou⁶", "canton"], note: "士多 (si⁶ do¹, from “store”) is the Hong Kong corner shop; Guangzhou says 小賣部 (siu² maai⁶ bou⁶) or 便利店 (bin⁶ lei⁶ dim³, convenience store)." },
  { chars: "士多啤梨", jyut: "si⁶ do¹ be¹ lei²", meaning: "strawberry", region: "hk", counterpart: ["草莓", "cou² mui⁴", "canton"], note: "Hong Kong fruit names often come from English: 士多啤梨 (si⁶ do¹ be¹ lei², strawberry), 車厘子 (ce¹ lei⁴ zi², cherries), 提子 (tai⁴ zi², grapes). Guangzhou uses 草莓 (cou² mui⁴), 櫻桃 (jing¹ tou⁴) and 葡萄 (pou⁴ tou⁴)." },
  { chars: "奶茶", jyut: "naai⁵ caa⁴", meaning: "Hong Kong milk tea", region: "hk", note: "Silk-stocking milk tea (絲襪奶茶, si¹ mat⁶ naai⁵ caa⁴) is Hong Kong's signature; 鴛鴦 (jyun¹ joeng¹) mixes it half-and-half with coffee." },
  { chars: "菠蘿包", jyut: "bo¹ lo⁴ baau¹", meaning: "pineapple bun", region: "hk", note: "No pineapple inside — the crackled crust looks like one. With a slab of butter it becomes 菠蘿油 (bo¹ lo⁴ jau⁴), a cha chaan teng classic." },
  { chars: "雞蛋仔", jyut: "gai¹ daan² zai²", meaning: "egg waffle (bubble waffle)", region: "hk", note: "Hong Kong street snack, crisp outside and soft inside; 魚蛋 (jyu⁴ daan², curry fish balls) is its usual partner at the stall." },
  { chars: "腸粉", jyut: "coeng² fan²", meaning: "rice noodle rolls", region: "canton", note: "Born in Guangzhou: silky steamed rice sheets rolled around fillings, with soy sauce. Hong Kong serves them too, often as a dim sum item or street snack with sauces." },
  { chars: "艇仔粥", jyut: "teng⁵ zai² zuk¹", meaning: "sampan congee", region: "canton", note: "A Guangzhou river classic — congee with fish, peanuts and crisp bits, once sold from small boats (艇仔, teng⁵ zai²) on the Pearl River." },
  { chars: "及第粥", jyut: "kap⁶ dai⁶ zuk¹", meaning: "scholar congee (pork offal congee)", region: "canton", note: "Named for the imperial-exam scholar (及第, kap⁶ dai⁶) whose mother-in-law's congee supposedly helped him pass — a Guangzhou breakfast legend." },
  { chars: "雲吞麵", jyut: "wan⁴ tan¹ min⁶", meaning: "wonton noodles", region: "both", note: "Shared heritage: Guangzhou's 西關 (sai¹ gwaan¹) noodle houses and Hong Kong's bamboo-pole noodles (竹昇麵, zuk¹ sing¹ min⁶) each claim the finest 雲吞 (wan⁴ tan¹)." },
  { chars: "車仔麵", jyut: "ce¹ zai² min⁶", meaning: "cart noodles", region: "hk", note: "Hong Kong comfort food: pick your noodles, toppings and sauce, a descendant of street-cart stalls." },
  { chars: "返工", jyut: "faan¹ gung¹", meaning: "to go to work", region: "hk", counterpart: ["上班", "soeng⁵ baan¹", "canton"], note: "返工 (faan¹ gung¹) and 放工 (fong³ gung¹, finish work) are Hong Kong everyday words; Guangzhou more often says 上班 (soeng⁵ baan¹) and 下班 (haa⁶ baan¹). 出糧 (ceot¹ loeng⁴) is payday in Hong Kong." },
  { chars: "人工", jyut: "jan⁴ gung¹", meaning: "salary (colloquial)", region: "hk", counterpart: ["工資", "gung¹ zi¹", "canton"], note: "幾多人工？ (gei² do¹ jan⁴ gung¹?, “what's the salary?”) is Hong Kong colloquial; 工資 (gung¹ zi¹) is the neutral word heard more in Guangzhou." },
  { chars: "銀包", jyut: "ngan⁴ baau¹", meaning: "wallet", region: "hk", counterpart: ["錢包", "cin⁴ baau¹", "canton"], note: "銀包 (ngan⁴ baau¹, “silver bag”) in Hong Kong, 錢包 (cin⁴ baau¹, “money bag”) in Guangzhou. 散紙 (saan² zi²) is small change in Hong Kong." },
  { chars: "書包", jyut: "syu¹ baau¹", meaning: "schoolbag", region: "canton", counterpart: ["背囊", "bui³ nong⁴", "hk"], note: "Guangzhou students carry a 書包 (syu¹ baau¹); Hong Kong says 背囊 (bui³ nong⁴) for a backpack in general." },
  { chars: "聽日", jyut: "ting¹ jat⁶", meaning: "tomorrow", region: "hk", counterpart: ["明日", "ming⁴ jat⁶", "canton"], note: "Hong Kong says 聽日 (ting¹ jat⁶) and 尋日 (cam⁴ jat⁶, yesterday); Guangzhou more often 明日 (ming⁴ jat⁶) and 昨日 (zok⁶ jat⁶). 今日 (gam¹ jat⁶, today) is shared." },
  { chars: "朝早", jyut: "ziu¹ zou²", meaning: "morning (colloquial)", region: "hk", counterpart: ["上晝", "soeng⁶ zau³", "canton"], note: "朝早 (ziu¹ zou²) and 晏晝 (aan³ zau³, afternoon) are Hong Kong colloquial; Guangzhou says 上晝 (soeng⁶ zau³) and 下晝 (haa⁶ zau³)." },
  { chars: "而家", jyut: "ji⁴ gaa¹", meaning: "now", region: "hk", counterpart: ["依家", "ji¹ gaa¹", "canton"], note: "Same word, different first syllable: 而家 (ji⁴ gaa¹) in Hong Kong, 依家 (ji¹ gaa¹) often in Guangzhou. A small shibboleth locals notice." },
  { chars: "傾偈", jyut: "king¹ gai²", meaning: "to chat", region: "hk", counterpart: ["傾計", "king¹ gai³", "canton"], note: "Hong Kong writes 傾偈 (king¹ gai²); Guangzhou often 傾計 (king¹ gai³). 吹水 (ceoi¹ seoi², shooting the breeze) is shared slang." },
  { chars: "搞掂", jyut: "gaau² dim⁶", meaning: "done, sorted out", region: "both", note: "Shared colloquial Cantonese: 搞掂 (gaau² dim⁶) means “sorted!”. Hong Kong adds 正 (zeng³, great) and 冇得頂 (mou⁵ dak¹ deng², unbeatable)." },
  { chars: "巴閉", jyut: "baa¹ bai³", meaning: "showy, arrogant (slang)", region: "hk", note: "Hong Kong slang for someone acting big; 寸 (cyun³) is cocky, 扮嘢 (baan⁶ je⁵) is putting on airs." },
  { chars: "打風", jyut: "daa² fung¹", meaning: "typhoon (colloquial)", region: "hk", counterpart: ["颱風", "toi⁴ fung¹", "canton"], note: "Hong Kong watches the typhoon signals (風球, fung¹ kau⁴) and says 打風 (daa² fung¹); Guangzhou news says 颱風 (toi⁴ fung¹) and worries about 回南天 (wui⁴ naam⁴ tin¹), the dripping humid spell." },
  { chars: "回南天", jyut: "wui⁴ naam⁴ tin¹", meaning: "humid spell when walls sweat", region: "canton", note: "A Guangzhou spring ordeal: warm wet air meets cold walls and everything drips. Hong Kong knows the same weather as 潮濕 (ciu⁴ sap¹, humid)." },
  { chars: "騎樓", jyut: "ke⁴ lau⁴", meaning: "arcade building (shophouse with covered walkway)", region: "canton", counterpart: ["唐樓", "tong⁴ lau⁴", "hk"], note: "Guangzhou's 騎樓 (ke⁴ lau⁴) arcades shelter shoppers from rain and sun; Hong Kong's old tenements are 唐樓 (tong⁴ lau⁴), and its public housing estates are 屋邨 (uk¹ cyun¹)." },
  { chars: "屋邨", jyut: "uk¹ cyun¹", meaning: "public housing estate", region: "hk", note: "Nearly half of Hong Kong lives in 屋邨 (uk¹ cyun¹) estates, each with its own markets, cooked-food stalls and community life." },
  { chars: "大排檔", jyut: "daai⁶ paai⁴ dong³", meaning: "open-air cooked-food stall", region: "hk", note: "Wok hei (鑊氣, wok⁶ hei³) under the open sky — a Hong Kong institution, now mostly in cooked-food centres. Guangzhou's late-night equivalent is 大排檔 too, or a 燒烤 (siu¹ haau¹, barbecue) stall." },
  { chars: "花市", jyut: "faa¹ si⁵", meaning: "flower market (New Year)", region: "canton", note: "Guangzhou, the City of Flowers, holds its famous 迎春花市 (jing⁴ ceon¹ faa¹ si⁵) before Lunar New Year; Hong Kong has 年宵市場 (nin⁴ siu¹ si⁵ coeng⁴, New Year fair) in Victoria Park and elsewhere." },
  { chars: "粵劇", jyut: "jyut⁶ kek⁶", meaning: "Cantonese opera", region: "both", note: "Shared UNESCO heritage: Guangzhou's 粵劇 (jyut⁶ kek⁶) troupes and Hong Kong's Xiqu Centre (戲曲中心, hei³ kuk¹ zung¹ sam¹) keep the same art alive on both sides of the border." },
  { chars: "龍舟", jyut: "lung⁴ zau¹", meaning: "dragon boat", region: "both", note: "Raced in both cities at 端午節 (dyun¹ ng⁵ zit³); Guangzhou villages keep centuries-old boats, Hong Kong races fill Stanley and Aberdeen harbours." },
  { chars: "醒獅", jyut: "sing² si¹", meaning: "lion dance", region: "canton", note: "The Foshan–Guangzhou 醒獅 (sing² si¹) tradition: the lion “wakes”, picks the greens (採青, coi² ceng¹) and brings luck to new businesses in both cities." },
  { chars: "紅館", jyut: "hung⁴ gun²", meaning: "Hong Kong Coliseum", region: "hk", note: "The red-brick arena in Hung Hom where Cantopop legends are made; playing 紅館 (hung⁴ gun²) is a career milestone." },
  { chars: "廣州塔", jyut: "gwong² zau¹ taap³", meaning: "Canton Tower", region: "canton", note: "Guangzhou's twisting tower, nicknamed 小蠻腰 (siu² maan⁴ jiu¹, “slim waist”), lights up the Pearl River (珠江, zyu¹ gong¹) at night." },
  { chars: "天星小輪", jyut: "tin¹ sing¹ siu² leon⁴", meaning: "Star Ferry", region: "hk", note: "Crossing Victoria Harbour since 1888 for a few dollars — Hong Kong's most beloved commute." },
  { chars: "西關", jyut: "sai¹ gwaan¹", meaning: "Saikwan (old Guangzhou quarter)", region: "canton", note: "Old Guangzhou's wealthy western quarter: mansions, ancestral halls, and the city's most famous noodle and congee houses." },
  { chars: "長洲", jyut: "coeng⁴ zau¹", meaning: "Cheung Chau island", region: "hk", note: "Car-free island of seafood and the Bun Festival (太平清醮, taai³ ping⁴ cing¹ ziu³), where climbers scramble up bun towers." },
  { chars: "得閒飲茶", jyut: "dak¹ haan⁴ jam² caa⁴", meaning: "“when you're free, let's yum cha”", region: "both", note: "The classic Cantonese invitation — and sometimes a polite brush-off. In Guangzhou it pairs with 早茶 (zou² caa⁴); in Hong Kong, with the tea house downstairs." },
];

export interface RegionCulture {
  region: RegionCode;
  title: string;
  text: string;
}

/* Built-in cultural notes for each region, rotated through the
   lesson teacher additions. The administrator can add more from
   Admin → Packages & notes; those are stored on the server and
   shown alongside these. */
export const REGION_CULTURE: RegionCulture[] = [
  { region: "canton", title: "One pot, two pieces", text: "Guangzhou yum cha is 早茶 (zou² caa⁴): retirees arrive at dawn, read the paper over 一盅兩件 (jat¹ zung¹ loeng⁵ gin⁶, one pot of tea and two dim sum), and stay for hours. The teahouse is the city's living room." },
  { region: "hk", title: "The cha chaan teng", text: "Hong Kong's 茶餐廳 (caa⁴ caan¹ teng¹) serves a full meal in ten minutes: milk tea (奶茶, naai⁵ caa⁴), a pineapple bun (菠蘿包, bo¹ lo⁴ baau¹), instant noodles with luncheon meat. Fast, cheap, unmistakably Hong Kong." },
  { region: "canton", title: "Soup is medicine", text: "In Guangzhou a meal without 老火湯 (lou⁵ fo² tong¹, slow soup) feels unfinished. Cooks choose ingredients by season and by body: cooling in summer, warming in winter, always for balance." },
  { region: "hk", title: "Ding ding", text: "Hong Kong Island's trams (電車, din⁶ ce¹) have run since 1904. Locals call them 叮叮 (ding¹ ding¹); the top deck front seat is the cheapest sightseeing tour in the city." },
  { region: "canton", title: "Cooling tea for a hot city", text: "涼茶 (loeng⁴ caa⁴) shops are Guangzhou pharmacies you can drink: tell the keeper you feel 上火 (soeng⁵ fo², overheated) or 濕熱 (sap¹ jit⁶, damp-heat) and they will pour something bitter and effective." },
  { region: "hk", title: "Typhoon signals", text: "When 打風 (daa² fung¹, a typhoon) approaches, Hong Kong watches the signal numbers (風球, fung¹ kau⁴): at signal 8, schools and offices close and the city hunkers down with instant noodles." },
  { region: "canton", title: "Arcades against the rain", text: "Guangzhou's 騎樓 (ke⁴ lau⁴) streets put the pavement under the buildings, so shoppers stay dry in the subtropical downpours. The old town's rhythm of life happens in that shade." },
  { region: "hk", title: "Estate life", text: "Hong Kong's public housing estates (屋邨, uk¹ cyun¹) are small cities: wet markets (街市, gaai¹ si⁵), cooked-food stalls, temples and playgrounds, all a lift ride from home." },
  { region: "canton", title: "City of Flowers", text: "Before Lunar New Year, Guangzhou holds the 迎春花市 (jing⁴ ceon¹ faa¹ si⁵, Spring Flower Fair): streets of peach blossom, kumquat trees and narcissus, bought for luck in the year ahead." },
  { region: "hk", title: "Bun mountains", text: "On Cheung Chau (長洲, coeng⁴ zau¹), the Bun Festival (太平清醮, taai³ ping⁴ cing¹ ziu³) ends with climbers racing up towers of peace buns (平安包, ping⁴ on¹ baau¹) at midnight." },
  { region: "canton", title: "The lion wakes", text: "Foshan and Guangzhou 醒獅 (sing² si¹, lion dance) troupes open shops and weddings: the lion wakes, dances, and plucks the greens (採青, coi² ceng¹) — luck, delivered with drums." },
  { region: "hk", title: "Cantopop's red arena", text: "Playing the 紅館 (hung⁴ gun², Hong Kong Coliseum) consecrates a Cantopop singer. Fans bring light sticks, and the whole arena sings the choruses back." },
  { region: "canton", title: "Walls that sweat", text: "回南天 (wui⁴ naam⁴ tin¹) is Guangzhou's dripping season: warm wet air condenses on cold tiles, floors turn to ice rinks, and everyone waits for the north wind to dry the city." },
  { region: "hk", title: "Fish balls and egg waffles", text: "Hong Kong street snacks are a curriculum of their own: curry fish balls (咖喱魚蛋, gaa³ lei¹ jyu⁴ daan²), egg waffles (雞蛋仔, gai¹ daan² zai²), stinky tofu for the brave." },
  { region: "canton", title: "Old Saikwan", text: "西關 (sai¹ gwaan¹), old Guangzhou's western quarter, keeps its mansions, ancestral halls and century-old noodle houses — where 雲吞麵 (wan⁴ tan¹ min⁶) reached perfection." },
  { region: "hk", title: "A ferry since 1888", text: "The 天星小輪 (tin¹ sing¹ siu² leon⁴, Star Ferry) still crosses Victoria Harbour for a few dollars, green-and-white boats unchanged while the skyline transforms around them." },
  { region: "both", title: "One language, two cities", text: "Guangzhou and Hong Kong speak the same Cantonese with local flavours: 雪櫃 (syut³ gwai⁶) vs 冰箱 (bing¹ soeng¹) for fridge, 聽日 (ting¹ jat⁶) vs 明日 (ming⁴ jat⁶) for tomorrow. Understanding both makes you at home in either." },
  { region: "both", title: "Opera across the border", text: "粵劇 (jyut⁶ kek⁶, Cantonese opera) belongs to both cities: troupes, training schools and audiences cross the border, and UNESCO lists it as shared heritage." },
];

export function regionVocabFor(chars: string): RegionVocab | null {
  const clean = String(chars || "").trim();
  if (!clean) return null;
  return REGION_VOCAB.find((v) => v.chars === clean) || null;
}

/* ================= Lesson-linked regional notes =================
   Lam, 2026-12-31: "Les notes Canton/HK ne sont pas en lien avec
   les leçons, je souhaite quelque chose de plus pertinent."
   The previous deterministic rotation (lessonIndex × 6 through
   the table) showed e.g. ferry notes in a phone-number lesson.
   Now each built-in lesson is linked to the regional words and
   cultural notes that actually belong to its topic (dim sum →
   早茶/腸粉, concert in Hung Hom → 紅館, urban revitalisation →
   騎樓/屋邨…), and any regional word that literally appears in
   the lesson (dialogue, vocabulary, teacher additions) is shown
   first. A lesson with no link and no match shows no built-in
   regional note at all rather than an irrelevant one; the
   administrator's own notes (attached to the lesson, or global)
   are unaffected. */
export interface LessonRegionLink {
  /** English theme phrase explaining the link, translated like
   * the other teacher-note text. */
  theme: string;
  words: string[];
  culture: string[]; // REGION_CULTURE titles
}

export const LESSON_REGION_LINKS: Record<number, LessonRegionLink> = {
  0: { theme: "meeting people and inviting them out", words: ["得閒飲茶", "傾偈"], culture: ["One language, two cities"] },
  1: { theme: "the morning: greetings, morning tea and milk tea", words: ["早茶", "朝早", "奶茶"], culture: ["One pot, two pieces", "The cha chaan teng"] },
  2: { theme: "going out in the city to watch a film", words: ["電車", "小巴"], culture: ["Ding ding"] },
  3: { theme: "shopping and paying", words: ["士多", "銀包", "八達通"], culture: ["Arcades against the rain"] },
  4: { theme: "family and home", words: ["屋邨", "老火湯", "書包"], culture: ["Estate life", "Soup is medicine"] },
  5: { theme: "shopping for electronics", words: ["士多", "八達通", "銀包"], culture: ["Arcades against the rain"] },
  6: { theme: "how Cantonese sounds in each city", words: ["而家", "聽日", "傾偈"], culture: ["One language, two cities"] },
  7: { theme: "home appliances and housing", words: ["冷氣", "雪櫃", "屋邨"], culture: ["Estate life"] },
  8: { theme: "school and getting there", words: ["書包", "巴士", "小巴"], culture: ["Ding ding"] },
  9: { theme: "travelling and transport", words: ["的士", "巴士"], culture: ["A ferry since 1888"] },
  10: { theme: "the school day and times of day", words: ["朝早", "聽日", "書包"], culture: ["One pot, two pieces"] },
  11: { theme: "being away and keeping in touch", words: ["聽日", "而家", "得閒飲茶"], culture: ["One language, two cities"] },
  12: { theme: "being ill: herbal tea and restorative soup", words: ["涼茶", "老火湯"], culture: ["Cooling tea for a hot city", "Soup is medicine"] },
  13: { theme: "getting around the city", words: ["的士", "巴士", "電車", "八達通"], culture: ["Ding ding", "A ferry since 1888"] },
  14: { theme: "ordering dishes in a restaurant", words: ["茶餐廳", "腸粉", "老火湯", "大排檔"], culture: ["The cha chaan teng", "Soup is medicine"] },
  15: { theme: "phoning and chatting", words: ["傾偈", "而家"], culture: ["One language, two cities"] },
  16: { theme: "comparing languages and local usage", words: ["而家", "聽日", "雪櫃"], culture: ["One language, two cities"] },
  17: { theme: "moving house and the neighbourhood", words: ["屋邨", "騎樓", "士多"], culture: ["Estate life", "Arcades against the rain"] },
  18: { theme: "the home and where things go", words: ["屋邨", "騎樓", "冷氣"], culture: ["Arcades against the rain", "Estate life"] },
  19: { theme: "meeting downstairs and city transport", words: ["屋邨", "電車", "小巴"], culture: ["Estate life", "Ding ding"] },
  20: { theme: "names, chatting and invitations", words: ["傾偈", "得閒飲茶"], culture: ["One language, two cities"] },
  21: { theme: "leisure: opera, concerts and dragon boats", words: ["粵劇", "紅館", "龍舟"], culture: ["Opera across the border", "Cantopop's red arena"] },
  22: { theme: "art and heritage", words: ["粵劇", "西關", "騎樓"], culture: ["Opera across the border", "Old Saikwan"] },
  23: { theme: "dates, festivals and the flower fair", words: ["花市", "聽日", "朝早"], culture: ["City of Flowers"] },
  24: { theme: "going to the cinema", words: ["電車", "小巴"], culture: ["Ding ding"] },
  25: { theme: "buying a phone and paying", words: ["士多", "銀包", "八達通"], culture: ["Arcades against the rain"] },
  26: { theme: "gifts and lucky purchases", words: ["花市", "士多啤梨", "銀包"], culture: ["City of Flowers"] },
  27: { theme: "phone numbers and chatting", words: ["傾偈", "八達通"], culture: ["One language, two cities"] },
  28: { theme: "dim sum, the shared ritual of both cities", words: ["早茶", "腸粉", "雲吞麵", "茶餐廳"], culture: ["One pot, two pieces", "The cha chaan teng"] },
  29: { theme: "Chinese New Year in Canton and Hong Kong", words: ["花市", "醒獅"], culture: ["City of Flowers", "The lion wakes"] },
  30: { theme: "a day of street food and shopping in Mong Kok", words: ["雞蛋仔", "車仔麵", "士多", "小巴"], culture: ["Fish balls and egg waffles", "The cha chaan teng"] },
  31: { theme: "sightseeing by the harbour", words: ["天星小輪", "電車", "紅館"], culture: ["A ferry since 1888", "Ding ding"] },
  32: { theme: "work and salary words", words: ["返工", "人工", "的士"], culture: ["The cha chaan teng"] },
  33: { theme: "a day out: snacks and transport", words: ["雞蛋仔", "小巴", "龍舟"], culture: ["Fish balls and egg waffles"] },
  34: { theme: "the Peak, trams and subtropical weather", words: ["電車", "打風", "回南天"], culture: ["Ding ding", "Walls that sweat"] },
  35: { theme: "a concert at the Hong Kong Coliseum", words: ["紅館", "粵劇"], culture: ["Cantopop's red arena", "Opera across the border"] },
  36: { theme: "a food trip across the border", words: ["腸粉", "艇仔粥", "及第粥", "涼茶"], culture: ["Soup is medicine", "Cooling tea for a hot city"] },
  37: { theme: "the ferry to Cheung Chau and its festival", words: ["長洲", "天星小輪", "打風"], culture: ["Bun mountains", "A ferry since 1888"] },
  38: { theme: "travelling to Macau", words: ["的士", "巴士"], culture: ["A ferry since 1888"] },
  39: { theme: "Cantonese culture itself", words: ["粵劇", "早茶", "茶餐廳", "醒獅"], culture: ["Opera across the border", "One pot, two pieces"] },
  40: { theme: "renewing old districts in both cities", words: ["騎樓", "屋邨", "西關", "大排檔"], culture: ["Arcades against the rain", "Estate life"] },
};

export interface LessonRegionNotes {
  theme: string;
  titleMatched: boolean;
  /** Regional words literally present in the lesson text. */
  matched: RegionVocab[];
  words: RegionVocab[];
  culture: RegionCulture[];
}

/* Title-driven relevance (Lam, 2026-12-31: "Pertinence avec le
 * titre de la leçon"). The lesson title itself — Chinese or
 * English — selects the regional words and cultural notes, so a
 * renamed or administrator-added lesson titled 去紅館睇演唱會 or
 * "What dim sum…" gets the right notes even without a curated
 * index link. The selection stays invisible: no explanatory
 * relevance line is shown in the UI (Lam, 2027-01-01). */
export interface TitleRegionRule {
  pattern: RegExp;
  theme: string;
  words: string[];
  culture: string[];
}
export const TITLE_REGION_RULES: TitleRegionRule[] = [
  { pattern: /點心|飲茶|dim sum|yum cha/i, theme: "dim sum, the shared ritual of both cities", words: ["早茶", "腸粉", "雲吞麵", "茶餐廳", "得閒飲茶"], culture: ["One pot, two pieces", "The cha chaan teng"] },
  { pattern: /演唱會|紅館|concert|coliseum|cantopop/i, theme: "a concert at the Hong Kong Coliseum", words: ["紅館", "粵劇"], culture: ["Cantopop's red arena", "Opera across the border"] },
  { pattern: /旺角|mong ?kok/i, theme: "a day of street food and shopping in Mong Kok", words: ["雞蛋仔", "車仔麵", "士多", "小巴"], culture: ["Fish balls and egg waffles", "The cha chaan teng"] },
  { pattern: /尖沙咀|tsim sha tsui|harbour|維港/i, theme: "sightseeing by the harbour", words: ["天星小輪", "電車", "紅館"], culture: ["A ferry since 1888", "Ding ding"] },
  { pattern: /長洲|cheung chau|坐船|ferry/i, theme: "the ferry to Cheung Chau and its festival", words: ["長洲", "天星小輪", "打風"], culture: ["Bun mountains", "A ferry since 1888"] },
  { pattern: /澳門|macau|macao/i, theme: "travelling to Macau", words: ["的士", "巴士", "天星小輪"], culture: ["A ferry since 1888"] },
  { pattern: /廣東文化|cantonese culture/i, theme: "Cantonese culture itself", words: ["粵劇", "早茶", "茶餐廳", "醒獅"], culture: ["Opera across the border", "One pot, two pieces"] },
  { pattern: /城市活化|活化|revitali[sz]ation|urban renewal/i, theme: "renewing old districts in both cities", words: ["騎樓", "屋邨", "西關", "大排檔"], culture: ["Arcades against the rain", "Estate life"] },
  { pattern: /新年|chinese new year|lunar new year/i, theme: "Chinese New Year in Canton and Hong Kong", words: ["花市", "醒獅"], culture: ["City of Flowers", "The lion wakes"] },
  { pattern: /深圳|食嘢|food trip|shenzhen/i, theme: "a food trip across the border", words: ["腸粉", "艇仔粥", "及第粥", "涼茶"], culture: ["Soup is medicine", "Cooling tea for a hot city"] },
  { pattern: /山頂|行山|peak|hiking/i, theme: "the Peak, trams and subtropical weather", words: ["電車", "打風", "回南天"], culture: ["Ding ding", "Walls that sweat"] },
  { pattern: /遊樂場|amusement/i, theme: "a day out: snacks and transport", words: ["雞蛋仔", "小巴", "龍舟"], culture: ["Fish balls and egg waffles"] },
  { pattern: /中環|見工|job interview|central/i, theme: "work and salary words", words: ["返工", "人工", "的士"], culture: ["The cha chaan teng"] },
  { pattern: /電影|睇戲|movie|cinema|film/i, theme: "going to the cinema", words: ["電車", "小巴"], culture: ["Ding ding"] },
  { pattern: /電話|phone/i, theme: "phone numbers and chatting", words: ["傾偈", "八達通"], culture: ["One language, two cities"] },
  { pattern: /送.*朋友|禮物|present|gift/i, theme: "gifts and lucky purchases", words: ["花市", "士多啤梨", "銀包"], culture: ["City of Flowers"] },
  { pattern: /幾月幾號|date|生日|birthday/i, theme: "dates, festivals and the flower fair", words: ["花市", "聽日", "朝早"], culture: ["City of Flowers"] },
  { pattern: /餸|餐廳|restaurant|dishes/i, theme: "ordering dishes, Canton and Hong Kong style", words: ["茶餐廳", "奶茶", "菠蘿包", "雲吞麵"], culture: ["The cha chaan teng", "One pot, two pieces"] },
  { pattern: /病|醫生|sick|doctor/i, theme: "feeling ill: soup and cooling tea", words: ["涼茶", "及第粥"], culture: ["Cooling tea for a hot city", "Soup is medicine"] },
  { pattern: /搬|鄰居|neighbour|neighborhood|neighbourhood/i, theme: "moving house and neighbourhood life", words: ["屋邨", "士多", "騎樓"], culture: ["Estate life", "Arcades against the rain"] },
  { pattern: /早晨|good morning/i, theme: "morning words in both cities", words: ["朝早", "早茶", "聽日"], culture: ["One pot, two pieces"] },
  { pattern: /學校|school|落堂|class/i, theme: "school words in both cities", words: ["書包", "小巴", "八達通"], culture: ["Estate life"] },
  { pattern: /買|幾多錢|how much|shopping|相機|camera/i, theme: "shopping words in both cities", words: ["銀包", "士多", "八達通"], culture: ["One language, two cities"] },
  { pattern: /法文|中文|chinese sounds|language/i, theme: "one language, two cities", words: ["傾偈", "而家", "聽日"], culture: ["One language, two cities"] },
  { pattern: /電視|television|tv/i, theme: "television and Cantopop culture", words: ["紅館", "粵劇"], culture: ["Cantopop's red arena"] },
  { pattern: /畫|painting|art exhibition|畫展/i, theme: "old streets and arcades", words: ["騎樓", "西關"], culture: ["Arcades against the rain", "Old Saikwan"] },
  { pattern: /日本|外國|abroad|japan|旅行|travel/i, theme: "travelling from Hong Kong", words: ["天星小輪", "八達通", "的士"], culture: ["A ferry since 1888"] },
];

/** Regional notes relevant to one lesson, selected by its title
 * first (Lam: pertinence avec le titre de la leçon), then by
 * regional words literally in the lesson corpus, then by the
 * curated index link. Returns empty lists (no rotation filler)
 * when nothing is relevant. */
export function regionNotesForLesson(
  lessonIndex: number,
  corpus: string,
  titleZh = "",
  titleEn = "",
): LessonRegionNotes {
  const titleText = `${titleZh} ${titleEn}`.trim();
  const titleRule = titleText
    ? TITLE_REGION_RULES.find((rule) => rule.pattern.test(titleText)) || null
    : null;
  const titleWords = REGION_VOCAB.filter(
    (v) => titleText.includes(v.chars)
      || (v.counterpart ? titleText.includes(v.counterpart[0]) : false),
  );
  const text = String(corpus || "");
  const matched = REGION_VOCAB.filter(
    (v) =>
      text.includes(v.chars) ||
      (v.counterpart ? text.includes(v.counterpart[0]) : false),
  );
  const link = LESSON_REGION_LINKS[lessonIndex];
  const byChars = new Map(REGION_VOCAB.map((v) => [v.chars, v]));
  const seen = new Set<string>();
  const words: RegionVocab[] = [];
  for (const v of [
    ...titleWords,
    ...(titleRule ? titleRule.words.map((c) => byChars.get(c)).filter(Boolean) as RegionVocab[] : []),
    ...matched,
    ...(link ? link.words.map((c) => byChars.get(c)).filter(Boolean) as RegionVocab[] : []),
  ]) {
    if (seen.has(v.chars)) continue;
    seen.add(v.chars);
    words.push(v);
    if (words.length >= 4) break;
  }
  const cultureByTitle = new Map(REGION_CULTURE.map((c) => [c.title, c]));
  const culture = ((titleRule ? titleRule.culture : null) || (link ? link.culture : []))
    .map((title) => cultureByTitle.get(title))
    .filter(Boolean) as RegionCulture[];
  // A cultural note whose own vocabulary appears in the lesson is
  // relevant even without a curated link.
  if (!culture.length && matched.length) {
    for (const c of REGION_CULTURE) {
      if (matched.some((v) => c.text.includes(v.chars))) {
        culture.push(c);
        if (culture.length >= 2) break;
      }
    }
  }
  const theme = titleRule ? titleRule.theme : link ? link.theme : "";
  return {
    theme,
    titleMatched: Boolean(titleRule || titleWords.length),
    matched: matched.filter((v) => words.includes(v)),
    words,
    culture: culture.slice(0, 2),
  };
}
