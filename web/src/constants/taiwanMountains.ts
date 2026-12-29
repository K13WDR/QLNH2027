export interface TaiwanMountainSpot {
  id: string;
  group: string;
  name: string;
  lat: number;
  lng: number;
  elevationM: number;
  cwaPid?: string;
}

/**
 * 參照交通部中央氣象署「登山氣象（生活氣象 > 登山）」台灣山區選單整理
 * 座標與海拔供 Open-Meteo 高山預報與離線日出日落計算使用
 */
export const TAIWAN_MOUNTAIN_SPOTS: TaiwanMountainSpot[] = [
  // 一、奇萊、合歡與能高群峰
  { id: 'cwa_d014', group: '奇萊・合歡・能高群峰', name: '奇萊主山南峰', lat: 24.0600, lng: 121.2797, elevationM: 3358, cwaPid: 'D014' },
  { id: 'nanhua', group: '奇萊・合歡・能高群峰', name: '南華山（能高北峰）', lat: 24.0394, lng: 121.2872, elevationM: 3184 },
  { id: 'tianchi', group: '奇萊・合歡・能高群峰', name: '天池山莊', lat: 24.0453, lng: 121.2784, elevationM: 2860 },
  { id: 'qilai_main', group: '奇萊・合歡・能高群峰', name: '奇萊主山', lat: 24.0861, lng: 121.3231, elevationM: 3560 },
  { id: 'qilai_north', group: '奇萊・合歡・能高群峰', name: '奇萊主山北峰', lat: 24.1178, lng: 121.3350, elevationM: 3607 },
  { id: 'hehuan_main', group: '奇萊・合歡・能高群峰', name: '合歡山主峰', lat: 24.1425, lng: 121.2714, elevationM: 3417 },
  { id: 'hehuan_east', group: '奇萊・合歡・能高群峰', name: '合歡山東峰', lat: 24.1356, lng: 121.2814, elevationM: 3421 },
  { id: 'hehuan_north', group: '奇萊・合歡・能高群峰', name: '合歡山北峰', lat: 24.1814, lng: 121.2817, elevationM: 3422 },
  { id: 'hehuan_west', group: '奇萊・合歡・能高群峰', name: '合歡山西峰', lat: 24.1797, lng: 121.2442, elevationM: 3145 },
  { id: 'shimen', group: '奇萊・合歡・能高群峰', name: '石門山', lat: 24.1519, lng: 121.2842, elevationM: 3237 },
  { id: 'pingfeng', group: '奇萊・合歡・能高群峰', name: '屏風山', lat: 24.1464, lng: 121.3458, elevationM: 3250 },
  { id: 'bilu', group: '奇萊・合歡・能高群峰', name: '畢祿山', lat: 24.2133, lng: 121.3472, elevationM: 3371 },
  { id: 'yangtou', group: '奇萊・合歡・能高群峰', name: '羊頭山', lat: 24.2050, lng: 121.4044, elevationM: 3035 },
  { id: 'nenggao', group: '奇萊・合歡・能高群峰', name: '能高山主峰', lat: 23.9917, lng: 121.2597, elevationM: 3262 },
  { id: 'nenggao_south', group: '奇萊・合歡・能高群峰', name: '能高山南峰', lat: 23.9392, lng: 121.2669, elevationM: 3349 },
  { id: 'andongjun', group: '奇萊・合歡・能高群峰', name: '安東軍山', lat: 23.8736, lng: 121.2647, elevationM: 3068 },

  // 二、玉山群峰
  { id: 'yushan_main', group: '玉山群峰', name: '玉山主峰', lat: 23.4700, lng: 120.9573, elevationM: 3952 },
  { id: 'paiyun', group: '玉山群峰', name: '排雲山莊', lat: 23.4660, lng: 120.9498, elevationM: 3402 },
  { id: 'yushan_front', group: '玉山群峰', name: '玉山前峰', lat: 23.4714, lng: 120.9169, elevationM: 3239 },
  { id: 'yushan_west', group: '玉山群峰', name: '玉山西峰', lat: 23.4631, lng: 120.9333, elevationM: 3518 },
  { id: 'yushan_north', group: '玉山群峰', name: '玉山北峰', lat: 23.4875, lng: 120.9594, elevationM: 3858 },
  { id: 'yushan_east', group: '玉山群峰', name: '玉山東峰', lat: 23.4708, lng: 120.9658, elevationM: 3869 },
  { id: 'yushan_south', group: '玉山群峰', name: '玉山南峰', lat: 23.4464, lng: 120.9589, elevationM: 3844 },
  { id: 'tataka', group: '玉山群峰', name: '塔塔加鞍部', lat: 23.4789, lng: 120.8964, elevationM: 2610 },

  // 三、雪山與大小霸群峰
  { id: 'xueshan_main', group: '雪山・大小霸・武陵四秀', name: '雪山主峰', lat: 24.3833, lng: 121.2317, elevationM: 3886 },
  { id: 'xueshan_east', group: '雪山・大小霸・武陵四秀', name: '雪山東峰', lat: 24.3894, lng: 121.2808, elevationM: 3201 },
  { id: 'xueshan_north', group: '雪山・大小霸・武陵四秀', name: '雪山北峰', lat: 24.4167, lng: 121.2356, elevationM: 3703 },
  { id: 'zhijiayang', group: '雪山・大小霸・武陵四秀', name: '志佳陽大山', lat: 24.3611, lng: 121.2519, elevationM: 3345 },
  { id: 'daba', group: '雪山・大小霸・武陵四秀', name: '大霸尖山', lat: 24.4608, lng: 121.2578, elevationM: 3492 },
  { id: 'xiaoba', group: '雪山・大小霸・武陵四秀', name: '小霸尖山', lat: 24.4567, lng: 121.2508, elevationM: 3418 },
  { id: 'pintian', group: '雪山・大小霸・武陵四秀', name: '品田山', lat: 24.4281, lng: 121.2683, elevationM: 3524 },
  { id: 'chiyou', group: '雪山・大小霸・武陵四秀', name: '池有山', lat: 24.4317, lng: 121.2847, elevationM: 3303 },
  { id: 'taoshan', group: '雪山・大小霸・武陵四秀', name: '桃山', lat: 24.4328, lng: 121.3044, elevationM: 3325 },
  { id: 'kalaye', group: '雪山・大小霸・武陵四秀', name: '喀拉業山', lat: 24.4508, lng: 121.3211, elevationM: 3133 },
  { id: 'dajian', group: '雪山・大小霸・武陵四秀', name: '大劍山', lat: 24.3397, lng: 121.2014, elevationM: 3594 },

  // 四、南湖與中央尖群峰
  { id: 'nanhu_main', group: '南湖・中央尖・北二段', name: '南湖大山', lat: 24.3611, lng: 121.4397, elevationM: 3742 },
  { id: 'nanhu_north', group: '南湖・中央尖・北二段', name: '南湖北山', lat: 24.3878, lng: 121.4342, elevationM: 3536 },
  { id: 'nanhu_east', group: '南湖・中央尖・北二段', name: '南湖大山東峰', lat: 24.3636, lng: 121.4547, elevationM: 3632 },
  { id: 'shenmazhen', group: '南湖・中央尖・北二段', name: '審馬陣山', lat: 24.3867, lng: 121.4167, elevationM: 3141 },
  { id: 'zhongyangjian', group: '南湖・中央尖・北二段', name: '中央尖山', lat: 24.3106, lng: 121.4178, elevationM: 3705 },
  { id: 'shuan', group: '南湖・中央尖・北二段', name: '閂山', lat: 24.2739, lng: 121.3458, elevationM: 3168 },
  { id: 'lingming', group: '南湖・中央尖・北二段', name: '鈴鳴山', lat: 24.2489, lng: 121.3831, elevationM: 3272 },
  { id: 'wuming', group: '南湖・中央尖・北二段', name: '無明山', lat: 24.2597, lng: 121.4044, elevationM: 3451 },

  // 五、嘉明湖、南橫與北大武
  { id: 'jiaminghu', group: '嘉明湖・南橫・北大武', name: '嘉明湖／三叉山', lat: 23.2975, lng: 121.0289, elevationM: 3496 },
  { id: 'xiangyang', group: '嘉明湖・南橫・北大武', name: '向陽山', lat: 23.2844, lng: 120.9964, elevationM: 3603 },
  { id: 'guanshan', group: '嘉明湖・南橫・北大武', name: '關山', lat: 23.2286, lng: 120.9114, elevationM: 3668 },
  { id: 'guanshanling', group: '嘉明湖・南橫・北大武', name: '關山嶺山', lat: 23.2714, lng: 120.9600, elevationM: 3176 },
  { id: 'taguan', group: '嘉明湖・南橫・北大武', name: '塔關山', lat: 23.2519, lng: 120.9422, elevationM: 3222 },
  { id: 'kuhanuoxin', group: '嘉明湖・南橫・北大武', name: '庫哈諾辛山', lat: 23.2606, lng: 120.9086, elevationM: 3115 },
  { id: 'beidawu', group: '嘉明湖・南橫・北大武', name: '北大武山', lat: 22.6272, lng: 120.7611, elevationM: 3092 },

  // 六、中央山脈核心與其他百岳
  { id: 'xiuguluan', group: '秀姑巒・中央山脈・其他百岳', name: '秀姑巒山', lat: 23.4967, lng: 121.0575, elevationM: 3825 },
  { id: 'mabolasi', group: '秀姑巒・中央山脈・其他百岳', name: '馬博拉斯山', lat: 23.5197, lng: 121.0669, elevationM: 3785 },
  { id: 'dashuiku', group: '秀姑巒・中央山脈・其他百岳', name: '大水窟山', lat: 23.4694, lng: 121.0442, elevationM: 3642 },
  { id: 'batongguan', group: '秀姑巒・中央山脈・其他百岳', name: '八通關山', lat: 23.4978, lng: 120.9964, elevationM: 3335 },
  { id: 'baigu', group: '秀姑巒・中央山脈・其他百岳', name: '白姑大山', lat: 24.1939, lng: 121.1114, elevationM: 3341 },
  { id: 'junda', group: '秀姑巒・中央山脈・其他百岳', name: '郡大山', lat: 23.5750, lng: 120.9628, elevationM: 3265 },
  { id: 'xiluan', group: '秀姑巒・中央山脈・其他百岳', name: '西巒大山', lat: 23.6942, lng: 120.9436, elevationM: 3081 },

  // 七、熱門中級山與國家森林遊樂區
  { id: 'alishan', group: '熱門中級山・森林遊樂區', name: '阿里山／大塔山', lat: 23.5256, lng: 120.8069, elevationM: 2663 },
  { id: 'taipingshan', group: '熱門中級山・森林遊樂區', name: '太平山／三星山', lat: 24.4994, lng: 121.5317, elevationM: 2352 },
  { id: 'jiali', group: '熱門中級山・森林遊樂區', name: '加里山', lat: 24.5117, lng: 121.0072, elevationM: 2220 },
  { id: 'yuanzui', group: '熱門中級山・森林遊樂區', name: '鳶嘴山', lat: 24.2414, lng: 120.9589, elevationM: 2180 },
  { id: 'baxian', group: '熱門中級山・森林遊樂區', name: '八仙山', lat: 24.1628, lng: 121.0156, elevationM: 2366 },
  { id: 'beichatian', group: '熱門中級山・森林遊樂區', name: '北插天山', lat: 24.7850, lng: 121.4547, elevationM: 1727 },
  { id: 'qixing', group: '熱門中級山・森林遊樂區', name: '七星山主峰', lat: 25.1706, lng: 121.5533, elevationM: 1120 },
];

export const DEFAULT_MOUNTAIN_SPOT = TAIWAN_MOUNTAIN_SPOTS[0]; // 奇萊主山南峰 (PID=D014)

export function findMountainSpot(name?: string): TaiwanMountainSpot {
  if (!name) return DEFAULT_MOUNTAIN_SPOT;
  const trimmed = name.trim();
  return (
    TAIWAN_MOUNTAIN_SPOTS.find((m) => m.name === trimmed) ||
    TAIWAN_MOUNTAIN_SPOTS.find((m) => trimmed.includes(m.name) || m.name.includes(trimmed)) ||
    DEFAULT_MOUNTAIN_SPOT
  );
}
