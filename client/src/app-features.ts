/* Pure, unit-tested helpers for the 2027-01-01 feature batch
 * (Lam): Hong Kong traditional display of simplified playlist
 * titles/artists, Google Drive shared-link lesson audio, lesson
 * note deduplication within a book, teacher/region vocabulary
 * merging, grammar/culture tab filtering, account-role rules and
 * the music no-autoplay guard. No DOM, no network: legacy.ts and
 * the tests import the same code.
 *
 * The simplified -> traditional character pairs below are derived
 * at build time from the installed cc-cedict package (CC-CEDICT,
 * already bundled for the offline dictionary): for each simplified
 * character, the majority traditional counterpart across its
 * dictionary entries, kept only when it is unambiguous enough
 * (>= 3 entries, >= 60% share) and when the simplified character
 * is not itself a common traditional character (identity entries
 * >= 8 and >= 35% of differing entries are excluded, so names like
 * 周柏豪, 余文樂, 范卓賢, 鄧岳章 and words like 分手, 回家, 看了
 * are never corrupted). Phrase overrides handle the merged
 * characters (皇后 stays 皇后, 里面 -> 裡面, 手表 -> 手錶...).
 * Provenance is recorded in DATA-PLAN.md. */

const SIMP_PAIRS =
  "㤽懤䴓鳾䴕鴷䴘鷈䴙鷿万萬与與专專业業丛叢东東丝絲丢丟两兩严嚴丧喪个個丰豐临臨为為丽麗举舉么麼义義乌烏乐樂乔喬习習乡鄉书書买買乱亂争爭亏虧云雲亘亙亚亞产產亩畝亲親亵褻亿億仅僅仆僕从從仓倉仪儀们們价價众眾优優会會伞傘伟偉传傳伤傷伥倀伦倫伪偽伫佇" +
  "体體佣傭侄姪侠俠侣侶侥僥侦偵侧側侨僑侩儈侪儕侬儂俣俁俨儼俩倆俪儷俭儉债債倾傾偬傯偻僂偿償傥儻傧儐储儲傩儺儿兒兑兌兖兗党黨兰蘭关關兴興兹茲养養兽獸内內冈岡册冊写寫军軍农農冢塚冯馮决決况況冻凍净淨凄淒准準凉涼减減凑湊凛凜几幾凤鳳凫鳧凭憑凯凱击擊" +
  "凿鑿刍芻划劃刘劉则則刚剛创創删刪别別刹剎剂劑剐剮剑劍剥剝剧劇劝勸办辦务務动動励勵劲勁劳勞势勢勋勳匀勻匮匱区區医醫华華协協单單卖賣卢盧卤鹵卧臥卫衛却卻卺巹厂廠厅廳历歷厉厲压壓厌厭厕廁厢廂厦廈厨廚厩廄厮廝县縣参參叆靉双雙发發变變叙敘叠疊叶葉号號" +
  "叹嘆叽嘰后後吓嚇吕呂吗嗎吣唚吨噸听聽启啟吴吳呐吶呒嘸呓囈呕嘔呗唄员員呛嗆呜嗚咏詠咝噝咨諮响響哑啞哒噠哔嗶哕噦哗嘩哙噲哝噥哟喲唝嗊唠嘮唤喚啧嘖啬嗇啰囉啴嘽啸嘯喂餵喷噴喽嘍嗫囁嗳噯嘘噓嘱囑噜嚕嚣囂团團园園囱囪围圍囵圇国國图圖圆圓圣聖场場坏壞块塊" +
  "坚堅坛壇坝壩坞塢坟墳坠墜垄壟垒壘垦墾垩堊垫墊堑塹堕墮墙牆壮壯声聲壳殼壶壺处處备備复復够夠头頭夹夾夺奪奂奐奋奮奖獎奥奧妆妝妇婦妈媽姗姍姹奼娄婁娅婭娇嬌娈孌娱娛娲媧娴嫻婴嬰婵嬋婶嬸嫔嬪嬷嬤孙孫学學孪孿宁寧宝寶实實宠寵审審宪憲宫宮宽寬宾賓寝寢对對" +
  "寻尋导導寿壽将將尔爾尘塵尝嘗尧堯尸屍尽盡层層屃屭屉屜届屆属屬屡屢屿嶼岁歲岂豈岗崗岘峴岚嵐岛島岭嶺岿巋峄嶧峡峽峥崢峦巒崂嶗崃崍崭嶄嵘嶸巅巔巩鞏币幣帅帥师師帐帳帘簾帜幟带帶帧幀帮幫帼幗幂冪干乾并並幺么广廣庄莊庆慶庐廬庑廡库庫应應庙廟庞龐废廢开開" +
  "异異弃棄弑弒张張弥彌弯彎弹彈强強归歸当當录錄彦彥彻徹径徑忆憶忏懺忧憂忾愾怀懷态態怂慫怅悵怆愴怜憐总總怼懟恋戀恒恆恳懇恶惡恸慟恹懨恺愷恻惻恼惱悦悅悬懸悭慳悯憫惊驚惧懼惨慘惩懲惫憊惬愜惭慚惮憚惯慣愠慍愤憤愿願慑懾懑懣懒懶戆戇戋戔戏戲戗戧战戰户戶" +
  "扑撲执執扩擴扪捫扫掃扬揚扰擾抚撫抛拋抟摶抠摳抡掄抢搶护護报報担擔拟擬拢攏拣揀拥擁拦攔拧擰拨撥择擇挂掛挚摯挛攣挝撾挞撻挟挾挠撓挡擋挣掙挤擠挥揮捞撈损損捡撿换換捣搗据據掳擄掴摑掷擲掸撣掺摻掼摜揽攬揾搵搀攙搁擱搂摟搅攪携攜摄攝摆擺摇搖摈擯摊攤撑撐" +
  "撵攆撷擷撸擼擞擻攒攢敌敵敛斂数數斋齋斩斬断斷无無旧舊时時旷曠昙曇昵暱昼晝显顯晋晉晒曬晓曉晔曄晕暈晖暉暂暫暧曖术術机機杀殺杂雜权權杆桿杠槓条條来來杨楊杰傑极極构構枞樅枢樞枣棗枥櫪枪槍枫楓枭梟柜櫃柠檸栀梔栅柵标標栈棧栉櫛栋棟栎櫟栏欄树樹栖棲样樣" +
  "栾欒桠椏桡橈桢楨档檔桤榿桥橋桦樺桧檜桨槳桩樁梦夢梿槤检檢棂櫺椭橢楼樓榄欖榈櫚榉櫸槛檻槟檳横橫樱櫻橱櫥橼櫞檐簷欢歡欧歐歼殲殇殤残殘殒殞殓殮殚殫殡殯殴毆毁毀毂轂毕畢毙斃毡氈气氣氢氫汇匯汉漢汤湯汹洶沟溝没沒沤漚沥瀝沦淪沧滄沪滬泪淚泷瀧泸瀘泻瀉泼潑" +
  "泽澤泾涇洁潔洒灑洼窪浃浹浅淺浆漿浇澆浈湞浉溮浊濁测測济濟浏瀏浑渾浒滸浓濃浔潯涂塗涌湧涛濤涝澇涞淶涟漣涡渦涣渙涤滌润潤涧澗涨漲涩澀淀澱渊淵渌淥渍漬渎瀆渐漸渑澠渔漁渗滲温溫游遊湾灣湿濕溃潰溅濺溆漵溇漊滚滾滞滯满滿滤濾滥濫滦灤滨濱滩灘漓灕潇瀟潍濰" +
  "潜潛澜瀾濒瀕灭滅灯燈灵靈灾災灿燦炉爐炖燉点點炼煉炽熾烁爍烂爛烃烴烛燭烟煙烦煩烧燒烩燴烫燙烬燼热熱焕煥焘燾爱愛爷爺牍牘牵牽牺犧犊犢状狀犸獁犹猶狈狽狞獰独獨狭狹狮獅狱獄狲猻猎獵猕獼猪豬猫貓献獻獭獺玑璣玛瑪玮瑋环環现現玺璽珐琺珑瓏珲琿琅瑯琐瑣琼瓊" +
  "瑶瑤瓮甕瓯甌电電画畫畅暢畴疇疗療疟瘧疡瘍疮瘡疯瘋疱皰痈癰痉痙痒癢痨癆痪瘓痫癇痹痺瘅癉瘆瘮瘪癟瘫癱瘾癮癞癩癣癬癫癲皑皚皱皺盏盞盐鹽监監盖蓋盗盜盘盤眦眥眯瞇着著睁睜睐睞睑瞼睾睪瞒瞞瞩矚矫矯矶磯矾礬矿礦砀碭码碼砖磚砚硯砺礪砾礫础礎硕碩硙磑硚礄确確" +
  "硷礆碍礙碛磧碜磣碱鹼礼禮祯禎祷禱祸禍禀稟禄祿禅禪离離秃禿秆稈种種积積称稱秽穢税稅稣穌稳穩穷窮窃竊窍竅窑窯窜竄窝窩窥窺窦竇竖豎竞競笃篤笋筍笔筆笺箋笼籠筑築筚篳筛篩筜簹筝箏筹籌筼篔签簽简簡箧篋箩籮箪簞箫簫篓簍篮籃篱籬籁籟类類粤粵粪糞粮糧紧緊纠糾" +
  "纡紆红紅纣紂纤纖纥紇约約级級纨紈纪紀纫紉纬緯纭紜纯純纰紕纱紗纲綱纳納纴紝纵縱纶綸纷紛纸紙纹紋纺紡纽紐纾紓线線练練组組绅紳细細织織终終绉縐绊絆绌絀绍紹绎繹经經绑綁绒絨结結绕繞绘繪给給绚絢绛絳络絡绝絕绞絞统統绣繡绥綏绦絛继繼绩績绪緒续續绮綺绯緋" +
  "绰綽绳繩维維绵綿绶綬绷繃绸綢综綜绽綻绿綠缀綴缄緘缅緬缆纜缈緲缉緝缎緞缓緩缔締缕縷编編缘緣缙縉缚縛缛縟缜縝缝縫缟縞缠纏缢縊缤繽缥縹缨纓缩縮缪繆缬纈缭繚缮繕缯繒缰韁缳繯缴繳罂罌网網罗羅罚罰罢罷罴羆羁羈羟羥羡羨翘翹耸聳耻恥聂聶聋聾职職联聯聩聵聪聰" +
  "肃肅肠腸肤膚肴餚肾腎肿腫胀脹胁脅胆膽胜勝胧朧胪臚胫脛胶膠脉脈脍膾脐臍脑腦脓膿脚腳脱脫脸臉腊臘腌醃腘膕腭齶腻膩腽膃腾騰膑臏舆輿舰艦舱艙艰艱艳艷艺藝节節芗薌芜蕪芦蘆苇葦苋莧苌萇苍蒼苎苧苏蘇苧薴苹蘋茎莖茏蘢茔塋茕煢茧繭荆荊荐薦荚莢荜蓽荞蕎荟薈荠薺" +
  "荡蕩荣榮荤葷荥滎荧熒荨蕁荫蔭荬蕒药藥莅蒞莱萊莲蓮莳蒔莴萵莶薟获獲莹瑩莺鶯莼蓴萝蘿萤螢营營萦縈萧蕭萨薩葱蔥蒋蔣蓝藍蓟薊蓥鎣蓦驀蔑衊蔷薔蔺藺蔼藹蕲蘄蕴蘊薮藪藓蘚虏虜虑慮虚虛虫蟲虱蝨虽雖虾蝦蚀蝕蚁蟻蚂螞蚕蠶蚝蠔蛊蠱蛎蠣蛮蠻蛰蟄蛲蟯蛳螄蛴蠐蜕蛻蜗蝸" +
  "蜡蠟蝇蠅蝈蟈蝉蟬蝎蠍蝼螻蝾蠑螨蟎衅釁衔銜补補衬襯衮袞袄襖袅裊袜襪袭襲装裝裆襠裢褳裤褲见見观觀规規觅覓视視览覽觉覺觐覲觑覷触觸誉譽誊謄计計订訂讣訃认認讥譏讨討让讓讪訕讫訖训訓议議讯訊记記讲講讳諱讴謳讶訝讷訥许許讹訛论論讼訟讽諷设設访訪诀訣证證" +
  "诂詁诃訶评評诅詛识識诈詐诉訴诊診诋詆诌謅词詞诏詔译譯试試诗詩诘詰诚誠诛誅话話诞誕诟詬诠詮诡詭询詢诣詣诤諍该該详詳诧詫诨諢诫誡诬誣语語误誤诱誘诲誨说說诵誦诶誒请請诸諸诺諾读讀诽誹课課诿諉谀諛谁誰调調谄諂谅諒谆諄谈談谊誼谋謀谍諜谎謊谏諫谐諧谑謔" +
  "谒謁谓謂谔諤谕諭谗讒谙諳谚諺谛諦谜謎谟謨谢謝谣謠谤謗谥諡谦謙谧謐谨謹谩謾谪謫谬謬谭譚谯譙谰讕谱譜谲譎谴譴谶讖贝貝贞貞负負贡貢财財责責贤賢败敗账賬货貨质質贩販贪貪贫貧贬貶购購贮貯贯貫贰貳贱賤贲賁贴貼贵貴贷貸贸貿费費贺賀贻貽贼賊贾賈贿賄赀貲赁賃" +
  "赂賂赃贓资資赅賅赈賑赉賚赊賒赋賦赌賭赎贖赏賞赐賜赒賙赓賡赔賠赖賴赘贅赚賺赛賽赝贗赠贈赡贍赢贏赣贛赵趙赶趕趋趨趸躉跃躍跄蹌跖蹠践踐跷蹺踌躊踪蹤蹑躡蹒蹣蹰躕蹿躥躯軀车車轧軋轨軌轩軒转轉轭軛轮輪软軟轰轟轲軻轴軸轶軼轸軫轻輕轼軾载載轿轎较較辄輒辅輔" +
  "辆輛辇輦辈輩辉輝辍輟辐輻辑輯辒轀输輸辔轡辕轅辖轄辗輾辘轆辙轍辞辭辩辯辫辮边邊辽遼达達迁遷过過迈邁运運还還这這进進远遠违違连連迟遲迩邇迳逕迹跡适適选選逊遜递遞逻邏遗遺遥遙邓鄧邮郵邹鄒邺鄴邻鄰郁鬱郑鄭郓鄆郧鄖郸鄲酦醱酱醬酿釀释釋鉴鑒銮鑾针針钉釘" +
  "钊釗钌釕钎釺钐釤钓釣钗釵钙鈣钛鈦钜鉅钝鈍钞鈔钟鐘钠鈉钢鋼钥鑰钦欽钧鈞钩鉤钮鈕钯鈀钱錢钳鉗钵缽钹鈸钺鉞钻鑽钾鉀铀鈾铁鐵铃鈴铄鑠铅鉛铆鉚铉鉉铎鐸铐銬铛鐺铜銅铝鋁铠鎧铡鍘铢銖铣銑铤鋌铧鏵铨銓铩鎩铫銚铭銘铮錚铰鉸铲鏟铳銃铵銨银銀铸鑄铺鋪链鏈铿鏗销銷" +
  "锁鎖锂鋰锃鋥锄鋤锅鍋锆鋯锈鏽锉剉锋鋒锌鋅锏鐧锐銳锒鋃锔鋦错錯锚錨锡錫锢錮锣鑼锤錘锥錐锦錦锨鍁锭錠键鍵锯鋸锰錳锹鍬锻鍛镀鍍镁鎂镂鏤镇鎮镊鑷镌鐫镏鎦镐鎬镓鎵镕鎔镖鏢镜鏡镣鐐镩鑹镪鏹镫鐙镬鑊镭鐳镯鐲镰鐮镲鑔镳鑣镴鑞镶鑲长長门門闩閂闪閃闭閉问問闯闖" +
  "闰閏闱闈间間闵閔闷悶闸閘闹鬧闺閨闻聞闽閩闾閭阀閥阁閣阃閫阅閱阆閬阇闍阈閾阉閹阋鬩阎閻阏閼阐闡阑闌阒闃阔闊阖闔阙闕队隊阳陽阴陰阵陣阶階际際陆陸陇隴陈陳陉陘陕陝陧隉陨隕险險随隨隐隱隶隸隽雋难難雏雛雳靂雾霧霁霽霭靄靓靚静靜鞑韃韦韋韧韌韩韓韪韙韬韜" +
  "韵韻页頁顶頂顷頃项項顺順须須顼頊顽頑顾顧顿頓颁頒颂頌预預颅顱领領颇頗颈頸颉頡颊頰颌頜颍潁颏頦颐頤频頻颓頹颔頷颖穎颗顆题題颚顎颛顓颜顏额額颞顳颠顛颢顥颤顫颦顰颧顴风風飐颭飒颯飕颼飘飄飙飆飞飛飨饗餍饜饥飢饪飪饬飭饭飯饮飲饯餞饰飾饱飽饲飼饳飿饴飴" +
  "饵餌饶饒饷餉饹餎饺餃饼餅饽餑饿餓馀餘馁餒馄餛馅餡馆館馇餷馈饋馉餶馊餿馋饞馍饃馏餾馐饈馒饅馔饌馕饢马馬驭馭驮馱驯馴驰馳驱驅驳駁驴驢驶駛驷駟驹駒驺騶驻駐驼駝驽駑驾駕驿驛骁驍骂罵骄驕骅驊骆駱骇駭骈駢骊驪骋騁验驗骏駿骑騎骒騍骗騙骘騭骚騷骛騖骜驁骡騾" +
  "骤驟骥驥骧驤髅髏髋髖鬓鬢魇魘魉魎鱼魚鱿魷鲁魯鲅鮁鲈鱸鲍鮑鲏鮍鲔鮪鲛鮫鲜鮮鲠鯁鲡鱺鲢鰱鲣鰹鲤鯉鲨鯊鲫鯽鲭鯖鲮鯪鲱鯡鲲鯤鲳鯧鲷鯛鲸鯨鲻鯔鲼鱝鲽鰈鳃鰓鳄鱷鳅鰍鳈鰁鳌鰲鳍鰭鳏鰥鳐鰩鳑鰟鳔鰾鳕鱈鳖鱉鳗鰻鳝鱔鳞鱗鳟鱒鳢鱧鸟鳥鸠鳩鸡雞鸢鳶鸣鳴鸥鷗鸦鴉鸨鴇" +
  "鸩鴆鸪鴣鸫鶇鸬鸕鸭鴨鸮鴞鸯鴦鸰鴒鸱鴟鸲鴝鸳鴛鸵鴕鸺鵂鸻鴴鸽鴿鸾鸞鸿鴻鹀鵐鹁鵓鹂鸝鹃鵑鹄鵠鹅鵝鹇鷳鹈鵜鹉鵡鹊鵲鹌鵪鹍鵾鹎鵯鹏鵬鹑鶉鹕鶘鹘鶻鹚鶿鹛鶥鹜鶩鹞鷂鹟鶲鹠鶹鹡鶺鹣鶼鹤鶴鹦鸚鹧鷓鹨鷚鹩鷯鹪鷦鹫鷲鹬鷸鹭鷺鹮䴉鹰鷹鹱鸌鹲鸏鹳鸛麦麥麸麩黄黃黩黷" +
  "鼹鼴齐齊齿齒龄齡龇齜龈齦龊齪龋齲龌齷龙龍龚龔龛龕龟龜�𨫝�";
const SIMP_MAP = new Map<string, string>();
for (let i = 0; i + 1 < SIMP_PAIRS.length; i += 2) {
  SIMP_MAP.set(SIMP_PAIRS[i] as string, SIMP_PAIRS[i + 1] as string);
}

/* Phrase overrides applied before the character map: simplified
 * phrases whose merged character must resolve one way, and
 * traditional phrases that must not change at all. */
const PHRASE_OVERRIDES: [string, string][] = [
  ["皇后", "皇后"], ["天后", "天后"], ["太后", "太后"],
  ["后宫", "後宮"], ["后妃", "後妃"],
  ["里面", "裡面"], ["这里", "這裡"], ["那里", "那裡"],
  ["哪里", "哪裡"], ["心里", "心裡"], ["家里", "家裡"],
  ["手里", "手裡"], ["眼里", "眼裡"],
  ["关系", "關係"], ["联系", "聯繫"], ["系统", "系統"],
  ["手表", "手錶"], ["头发", "頭髮"], ["发现", "發現"],
  ["干杯", "乾杯"], ["干净", "乾淨"], ["干活", "幹活"],
  ["面条", "麵條"], ["面包", "麵包"],
  ["一只", "一隻"], ["两只", "兩隻"], ["几只", "幾隻"],
  ["关于", "關於"], ["对于", "對於"], ["于是", "於是"],
  ["由于", "由於"], ["终于", "終於"], ["至于", "至於"],
  ["属于", "屬於"], ["善于", "善於"], ["敢于", "敢於"],
  ["剩余", "剩餘"], ["多余", "多餘"], ["业余", "業餘"],
  ["余下", "餘下"],
  ["皇后", "皇后"],
];

/** Simplified Chinese -> Hong Kong traditional, for display of
 * playlist titles/artists (Lam, 2027-01-01). Already-traditional
 * text, Cantonese characters and names pass through unchanged. */
export function toHongKongTraditional(text: string): string {
  let out = String(text ?? "");
  if (!out) return out;
  const held: string[] = [];
  for (const [from, to] of PHRASE_OVERRIDES) {
    if (!out.includes(from)) continue;
    const marker = "\uE000" + held.length + "\uE001";
    held.push(to);
    out = out.split(from).join(marker);
  }
  out = [...out].map((ch) => SIMP_MAP.get(ch) ?? ch).join("");
  held.forEach((to, i) => {
    out = out.split("\uE000" + i + "\uE001").join(to);
  });
  return out;
}

/* ---------------- Google Drive lesson audio ----------------
 * Lam, 2027-01-01: original lesson audios come from Google Drive
 * shared links (drive.google.com/file/d/<id>/view?usp=drivesdk),
 * not direct .mp3 URLs. The form accepts those links (and the
 * open?id= / uc?id= variants); playback uses the direct-download
 * form, which serves the audio bytes for files shared as
 * "anyone with the link". A non-public file simply fails to load
 * in the <audio> element and the generated voice stays available. */
export function googleDriveFileId(url: string): string {
  const raw = String(url ?? "").trim();
  if (!raw) return "";
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return "";
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== "drive.google.com" && host !== "drive.usercontent.google.com")
    return "";
  const pathMatch = parsed.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
  if (pathMatch) return pathMatch[1] as string;
  const id = parsed.searchParams.get("id") ?? "";
  return /^[A-Za-z0-9_-]{10,}$/.test(id) ? id : "";
}

export function isGoogleDriveUrl(url: string): boolean {
  return googleDriveFileId(url) !== "";
}

/** Direct playable URL for a Drive shared link; any other URL
 * (direct .mp3, blob URL, built-in asset) is returned unchanged. */
export function playableAudioUrl(url: string): string {
  const raw = String(url ?? "").trim();
  const id = googleDriveFileId(raw);
  if (!id) return raw;
  return "https://drive.google.com/uc?export=download&id=" + id;
}

/** Short label for the editor ("Google Drive · <id…>") instead of
 * a nonsense filename derived from a /view link. */
export function audioUrlLabel(url: string): string {
  const raw = String(url ?? "").trim();
  const id = googleDriveFileId(raw);
  if (id) return "Google Drive · " + id.slice(0, 8) + "…";
  return raw.split(/[?#]/)[0]?.split("/").pop() ?? "";
}

/* ---------------- Lesson note deduplication ----------------
 * Lam, 2027-01-01: a note already present on one lesson must not
 * appear again on another lesson of the same book. Identity is
 * book + normalized note content (title + text); the first lesson
 * of the book that carries it keeps it. */
export function normalizeNoteContent(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

export function noteDedupeKey(book: number, title: string, text: string): string {
  return book + "|" + normalizeNoteContent((title ?? "") + " " + (text ?? ""));
}

/** Given, per lesson (in course order), the notes that lesson would
 * show, return per lesson the indexes of the notes to keep: the
 * first occurrence inside each book wins, later duplicates in the
 * same book are dropped, the same note in another book is kept. */
export function firstNoteOccurrences(
  lessons: { book: number; notes: { title: string; text: string }[] }[],
): number[][] {
  const seen = new Set<string>();
  return lessons.map((lesson) => {
    const keep: number[] = [];
    lesson.notes.forEach((note, i) => {
      const key = noteDedupeKey(lesson.book, note.title, note.text);
      if (!normalizeNoteContent(note.title + " " + note.text)) return;
      if (seen.has(key)) return;
      seen.add(key);
      keep.push(i);
    });
    return keep;
  });
}

/* ---------------- Teacher / region vocabulary merge ----------------
 * Lam, 2027-01-01: Teacher's-additions vocabulary joins the
 * Vocabulary tab when the Hong Kong traditional form is not
 * already there, with the "Typical of Hong Kong" / "Typical of
 * Guangdong" theme when relevant. Region vocabulary (and its
 * counterpart) joins the same way. */
export const TYPICAL_HK_CAT = "TYPICAL_HK";
export const TYPICAL_GUANGDONG_CAT = "TYPICAL_GUANGDONG";

export function regionThemeCats(region: string): string[] {
  if (region === "hk") return [TYPICAL_HK_CAT];
  if (region === "canton") return [TYPICAL_GUANGDONG_CAT];
  if (region === "both") return [TYPICAL_HK_CAT, TYPICAL_GUANGDONG_CAT];
  return [];
}

/** Deduplication identity of a vocabulary word: its Hong Kong
 * traditional characters, spacing/punctuation removed. */
export function vocabIdentity(chars: string): string {
  return toHongKongTraditional(String(chars ?? ""))
    .replace(/[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—/…{}#]+/g, "")
    .toLowerCase();
}

export interface VocabMergeCandidate {
  chars: string;
  jyut: string;
  meaning: string;
  cats: string[];
  lessons: number[];
}

/** Plan the merge: candidates whose identity is not already in
 * `existingIdentities` (and not repeated among themselves) are
 * new entries; the rest only contribute their categories and
 * lesson links to the existing entry with that identity. */
export function planVocabMerge(
  existingIdentities: Iterable<string>,
  candidates: VocabMergeCandidate[],
): {
  added: VocabMergeCandidate[];
  enrich: { identity: string; cats: string[]; lessons: number[] }[];
} {
  const known = new Set<string>();
  for (const id of existingIdentities) if (id) known.add(id);
  const added: VocabMergeCandidate[] = [];
  const enrichById = new Map<string, { identity: string; cats: string[]; lessons: number[] }>();
  for (const cand of candidates) {
    const identity = vocabIdentity(cand.chars);
    if (!identity) continue;
    if (!known.has(identity)) {
      known.add(identity);
      added.push({
        chars: toHongKongTraditional(cand.chars),
        jyut: cand.jyut,
        meaning: cand.meaning,
        cats: [...new Set(cand.cats)],
        lessons: [...new Set(cand.lessons)],
      });
      continue;
    }
    let slot = enrichById.get(identity);
    if (!slot) {
      slot = { identity, cats: [], lessons: [] };
      enrichById.set(identity, slot);
    }
    for (const c of cand.cats) if (!slot.cats.includes(c)) slot.cats.push(c);
    for (const l of cand.lessons) if (!slot.lessons.includes(l)) slot.lessons.push(l);
  }
  return { added, enrich: [...enrichById.values()] };
}

/* ---------------- Grammar / Culture tabs ---------------- */
export interface StudyNoteItem {
  id: string;
  title: string;
  text: string;
  /** Extra searchable text: lesson title, book, jyutping, theme… */
  searchText: string;
  lesson: number; // -1 when not tied to one lesson
  book: number; // -1 when not tied to one book
  cefr: string; // "" when not applicable (culture)
  theme: string; // region/theme code, "" when none
  subTheme: string;
  order: number;
}

export function normalizeSearchText(text: string): string {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[¹²³⁴⁵⁶]/g, (c) => String("¹²³⁴⁵⁶".indexOf(c) + 1));
}

/** Full-text match: every typed word must appear (accent- and
 * case-insensitive; simplified characters also match their Hong
 * Kong traditional form). */
export function studyNoteMatches(item: StudyNoteItem, query: string): boolean {
  const words = normalizeSearchText(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const haystack = normalizeSearchText(
    item.title + " " + item.text + " " + item.searchText,
  );
  const haystackTrad = normalizeSearchText(
    toHongKongTraditional(item.title + " " + item.text + " " + item.searchText),
  );
  return words.every((w) => {
    const trad = normalizeSearchText(toHongKongTraditional(w));
    return haystack.includes(w) || haystackTrad.includes(trad);
  });
}

export type StudyNoteSort = "lesson" | "order" | "cefr-asc" | "cefr-desc" | "title" | "theme";

const CEFR_ORDER = ["A1", "A2", "B1", "B2", "C1", "C2"];

export function filterStudyNotes(
  items: StudyNoteItem[],
  opts: {
    query?: string;
    cefr?: string;
    book?: number;
    theme?: string;
    subTheme?: string;
    sort?: StudyNoteSort;
  },
): StudyNoteItem[] {
  const out = items.filter((item) => {
    if (opts.cefr && item.cefr !== opts.cefr) return false;
    if (opts.book !== undefined && opts.book >= 0 && item.book !== opts.book)
      return false;
    if (opts.theme && item.theme !== opts.theme) return false;
    if (opts.subTheme && item.subTheme !== opts.subTheme) return false;
    return studyNoteMatches(item, opts.query ?? "");
  });
  const byTitle = (a: StudyNoteItem, b: StudyNoteItem) =>
    a.title.localeCompare(b.title) || a.order - b.order;
  switch (opts.sort ?? "lesson") {
    case "cefr-asc":
      out.sort(
        (a, b) =>
          CEFR_ORDER.indexOf(a.cefr) - CEFR_ORDER.indexOf(b.cefr) ||
          a.order - b.order,
      );
      break;
    case "cefr-desc":
      out.sort(
        (a, b) =>
          CEFR_ORDER.indexOf(b.cefr) - CEFR_ORDER.indexOf(a.cefr) ||
          a.order - b.order,
      );
      break;
    case "title":
      out.sort(byTitle);
      break;
    case "theme":
      out.sort(
        (a, b) =>
          a.theme.localeCompare(b.theme) ||
          a.subTheme.localeCompare(b.subTheme) ||
          a.order - b.order,
      );
      break;
    default:
      out.sort((a, b) => a.order - b.order);
  }
  return out;
}

/* ---------------- Account roles ----------------
 * Lam, 2027-01-01: a super-admin can designate a user as
 * super-admin or admin; a plain admin can neither delete an
 * account nor promote anyone. The preconfigured "admin" account
 * keeps permanent rights. The server enforces the same rules
 * (server/src/actions.ts); this mirror drives the UI and tests. */
export type AccountRole = "learner" | "admin" | "superadmin";

export function roleOf(user: {
  id: string;
  isAdmin: boolean;
  isSuperAdmin: boolean;
}): AccountRole {
  if (user.id === "admin" || user.isSuperAdmin) return "superadmin";
  return user.isAdmin ? "admin" : "learner";
}

export function canManageRoles(actorRole: AccountRole): boolean {
  return actorRole === "superadmin";
}

export function canDeleteAccount(
  actorRole: AccountRole,
  target: { id: string },
  actorId: string,
): boolean {
  return (
    actorRole === "superadmin" && target.id !== "admin" && target.id !== actorId
  );
}

export function canSetRole(
  actorRole: AccountRole,
  actorId: string,
  target: { id: string },
  nextRole: AccountRole,
): boolean {
  if (actorRole !== "superadmin") return false;
  if (target.id === "admin") return false; // permanent rights
  /* A promoted super-admin cannot demote themselves into lockout;
   * the preconfigured admin can change anyone else. */
  if (target.id === actorId && nextRole !== "superadmin") return false;
  return true;
}

/* ---------------- One-time code: manual fallback ----------------
 * Lam, 2027-01-01: "peut être actionné manuellement en cas
 * d'échec d'envoi automatisé". The manual issuance is an explicit
 * admin / super-admin action, available ONLY on a reset request
 * whose automatic email failed (provider refusal, no provider
 * configured, or no email address on the account) — plus legacy
 * pending requests with no automatic attempt on record. When the
 * automatic email succeeded (status "emailed" / emailStatus
 * "sent") or was throttled because a code was already sent, there
 * is no manual action and the code is never shown in Admin. The
 * server enforces the same rule (server/src/actions.ts,
 * manualResetCodeAvailable); this mirror drives the button. */
export function manualResetCodeAvailable(request: {
  status: string;
  emailStatus: string;
}): boolean {
  if (request.status === "emailed" || request.emailStatus === "sent")
    return false; // automatic send succeeded: no manual action
  if (request.emailStatus === "throttled") return false;
  if (
    request.emailStatus === "failed" ||
    request.emailStatus === "not_configured" ||
    request.emailStatus === "no_email"
  )
    return request.status === "pending" || request.status === "issued";
  /* No automatic attempt on record (request predates automation,
     or a manually issued code): the manual path is the only one. */
  return (
    request.emailStatus === "" &&
    (request.status === "pending" || request.status === "issued")
  );
}

/* ---------------- Music: never auto-start ----------------
 * Lam, 2027-01-01: opening Music (or the app) must not launch the
 * playlist. Playback may only begin from an explicit user action
 * in this session (Play, track choice, prev/next, lock-screen
 * play, or YouTube's own controls in the fallback player the user
 * opened). */
export function shouldPauseSpontaneousPlay(state: {
  explicitStart: boolean;
  wantPlaying: boolean;
  pendingPlay: boolean;
}): boolean {
  return !state.explicitStart && !state.wantPlaying && !state.pendingPlay;
}

/** Background-playback resume decision: retry only when the user
 * asked for music and the system paused it; never after a user
 * pause, and never before an explicit start. */
export function shouldResumeInBackground(state: {
  explicitStart: boolean;
  wantPlaying: boolean;
  playerState: number; // YT: -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
}): boolean {
  if (!state.explicitStart || !state.wantPlaying) return false;
  return state.playerState === 2 || state.playerState === 5 || state.playerState === -1;
}

/* ---------------- Music: YouTube player load retries ----------------
 * Lam, 2027-01-02: on the deployed Cloudflare copy the playlist
 * showed "The player could not load in this browser" — the CSP
 * allowed the youtube-nocookie frame but not the
 * https://www.youtube.com/iframe_api script (nor the
 * www-widgetapi.js it injects, same host), so the API was
 * CSP-blocked before it could start. The CSP now allows that
 * script host (Worker + _headers, pinned by test), and loading
 * retries a few times with backoff: the failure message is a
 * true last resort, never the first outcome of a slow or
 * briefly blocked load. */
export const YOUTUBE_API_MAX_ATTEMPTS = 3;
export const YOUTUBE_PLAYER_MAX_ATTEMPTS = 3;

/** Backoff before the next load attempt (attempt is 1-based:
 *  the attempt that just failed). */
export function youtubeLoadRetryDelayMs(attempt: number): number {
  if (attempt <= 1) return 700;
  if (attempt === 2) return 1800;
  return 3500;
}

export function shouldRetryYouTubeLoad(
  attempt: number,
  maxAttempts: number = YOUTUBE_API_MAX_ATTEMPTS,
): boolean {
  return attempt >= 1 && attempt < maxAttempts;
}

/* ---------------- Font size (A− / A+) ----------------
 * Lam, 2027-01-01: smaller/larger text buttons beside the theme
 * icon. Bounded steps (90 %–125 %) applied through the
 * --font-scale CSS variable, so every relative font size scales
 * together and layouts reflow instead of deforming. The menu bar
 * itself keeps fixed sizes (theme.css) so it never overflows. */
export const FONT_SCALE_STEPS = [0.9, 0.95, 1, 1.05, 1.1, 1.15, 1.2, 1.25];

/** Nearest allowed step; anything unreadable falls back to 100 %. */
export function clampFontScale(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return 1;
  let best = FONT_SCALE_STEPS[0] as number;
  for (const step of FONT_SCALE_STEPS) {
    if (Math.abs(step - n) < Math.abs(best - n)) best = step;
  }
  return best;
}

/** One step down (-1) or up (+1), clamped at both ends. */
export function stepFontScale(current: unknown, dir: -1 | 1): number {
  const idx = FONT_SCALE_STEPS.indexOf(clampFontScale(current));
  const next = Math.min(
    FONT_SCALE_STEPS.length - 1,
    Math.max(0, idx + dir),
  );
  return FONT_SCALE_STEPS[next] as number;
}

/* ---------------- Compact menu bar ----------------
 * Phone nav is a single row (icon over label); each tab's share of
 * the width follows its label length, so long labels (Vocabulary /
 * Vocabulaire) get room and short ones (Music / Jeux) give it up —
 * no label is truncated at phone widths in EN/FR/中文. */
export function navLabelFlex(label: string): number {
  const len = [...String(label ?? "")].length;
  return Math.max(3, Math.min(12, len));
}

/* ---------------- Culture cards ----------------
 * Lam, 2027-01-01: Culture cards never display the lesson title.
 * Lesson-derived notes show no heading (their title IS the lesson
 * title); region/admin notes keep their own title. The lesson
 * reference (book · volume · lesson number) and the open-lesson
 * button stay, and search still matches the lesson title through
 * searchText. Grammar cards are unchanged. */
export function studyCardHeading(
  item: Pick<StudyNoteItem, "title" | "theme">,
  kind: "grammar" | "culture",
): string {
  if (kind === "culture" && item.theme === "lesson") return "";
  return item.title;
}
