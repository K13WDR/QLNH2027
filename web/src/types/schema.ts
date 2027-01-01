export type SheetName =
  | '行程資訊'
  | '車輛'
  | '人員'
  | '團體裝備'
  | '個人裝備目錄'
  | '個人裝備填寫'
  | '分帳明細'
  | '留言板'
  | '行程記錄'
  | '餐食規劃'
  | '訂餐租借'
  | '還款紀錄';

export type WritableSheetName = Exclude<SheetName, '個人裝備目錄'>;

export type CarColorTag = '藍' | '綠' | '橘' | '紫' | '粉' | '青';

export type SplitMethod = '全體均分' | '指定分攤';

export type SafetyCheckInStatus = '尚未出發' | '行程中' | '已平安下山';

export interface TripInfo {
  行程ID: string;
  行程名稱: string;
  出發日期: string;
  結束日期: string;
  天數: number;
  總集合地點: string;
  緊急聯絡人: string;
  備註: string;
  預計下山時間?: string; // 台灣時間 YYYY-MM-DDTHH:mm
  留守寬限分鐘?: number; // 逾時寬限分鐘（預設 60）
  平安報備狀態?: SafetyCheckInStatus | string;
  平安報備時間?: string; // ISO
  平安報備者ID?: string; // 記錄是誰按下平安下山或改回行程中
  留守逾時已通知?: boolean;
  山區地點?: string; // 對應 CWA 台灣山區選單名稱
  山區緯度?: number;
  山區經度?: number;
  總集合地圖連結?: string; // 選填：Google Maps 網址
  訂餐綁定睡袋?: boolean; // 勾選後：要訂餐就要訂睡袋
  領隊ID?: string; // 指定領隊（關鍵全隊設定與刪除僅領隊可操作）
  個資清除天數?: number; // 行程結束後自動清除敏感個資天數（預設 30，0 為停用）
  個資已清除?: boolean;
}

export const CHARTER_DRIVER_ID = '__CHARTER__';

export interface Vehicle {
  車輛ID: string;
  車輛名稱: string;
  色系標籤: CarColorTag | string;
  集合出發地點: string;
  主駕駛ID: string;
  副駕駛ID: string;
  座位上限: number;
  油錢過路停車總計: number;
  備註: string;
  集合地圖連結?: string; // 選填：Google Maps 網址
  車資代付者ID?: string; // 當主駕駛為「包車司機」時，指定由哪位隊員代付包車費
}

export type BloodType = '' | 'A' | 'B' | 'O' | 'AB' | '未知';

export interface Member {
  人員ID: string;
  姓名: string;
  出發地: string;
  搭乘車輛ID: string;
  角色備註: string;
  手機: string;
  緊急聯絡人: string;
  緊急聯絡人關係: string;
  緊急連絡人手機: string;
  銀行代碼?: string;
  匯款帳號?: string;
  /** 緊急應變醫療資料（血型、藥物過敏、慢性病史；選填且須經當事人同意分享，畫面預設遮蔽） */
  血型同意分享?: boolean;
  血型?: BloodType | string;
  藥物過敏?: string;
  慢性病史?: string;
  性別?: string;
  年紀?: string;
  綽號?: string;
  /** 由後端依「個人PIN雜湊」計算之唯讀旗標（雜湊值絕不下發至前端） */
  已設PIN?: boolean;
}

export interface GroupGear {
  公裝ID: string;
  分類: string;
  裝備項目: string;
  雪季必備: boolean;
  需求數量: number;
  規格備註: string;
  裝備負責人ID: string;
  攜帶車輛ID: string;
  攜帶狀態: string;
  已帶出: boolean;
  已帶回: boolean;
  單件重量g?: number;
}

export interface PersonalGearCatalogItem {
  目錄ID: string;
  分類: string;
  裝備項目: string;
  雪季必備: boolean;
  預設規格備註: string;
}

export interface PersonalGearEntry {
  紀錄ID: string;
  人員ID: string;
  目錄ID: string;
  主裝備: string;
  備用裝備: string;
  已打包確認: boolean;
  備註: string;
  主裝備重量g?: number;
  備用裝備重量g?: number;
  不攜帶?: boolean;
  /** 隊員自主新增之個人裝備（不屬於唯讀 60 項官方建議清單） */
  自訂裝備名稱?: string;
  自訂分類?: string;
}

export interface Expense {
  帳目ID: string;
  日期: string;
  代付者ID: string;
  項目名稱: string;
  費用類別: string;
  金額: number;
  分攤方式: SplitMethod;
  指定分攤人員ID清單: string; // 以 " , " 分隔，例如 "M01 , M02"
  備註: string;
  收據照片?: string;
}

export type BoardCategory = '公告' | '集合交通' | '裝備討論' | '即時回報' | '一般';

export interface BoardMessage {
  留言ID: string;
  時間: string; // ISO 8601 時間字串
  發布者ID: string;
  類別: BoardCategory | string;
  內容: string;
  置頂: boolean;
  圖片?: string; // 壓縮後 Data URL（離線可用）或外部圖片網址
}

export type TripLogType = '行程記錄' | '參考文章' | '離線地圖';

export interface TripLogItem {
  記錄ID: string;
  類型: TripLogType | string;
  天數或標籤: string;
  標題: string;
  內容說明: string;
  連結網址: string;
  建立者ID: string;
  更新時間: string;
}

export type MealMode = '團體自煮' | '山莊訂餐' | '個人自理' | '外食餐廳';

export interface MealPlanItem {
  餐食ID: string;
  天數: string;
  餐別: string;
  用餐方式: MealMode | string;
  餐點內容: string;
  食材清單: string;
  採買攜帶人ID: string;
  攜帶車輛ID: string;
  預估重量g: number;
  已準備: boolean;
  備註: string;
}

export interface MemberOrderItem {
  人員ID: string;
  是否訂餐: boolean;
  訂餐餐別備註: string;
  飲食習慣: string;
  是否租睡袋: boolean;
  租借晚數與備註: string;
  訂餐金額?: number;
  訂餐付款人ID?: string;
  租睡袋金額?: number;
  租睡袋付款人ID?: string;
}

export type RepaymentStatus = '待收款確認' | '已確認';

export interface RepaymentRecord {
  還款ID: string;
  付款人ID: string;
  收款人ID: string;
  金額: number;
  時間: string;
  確認狀態: RepaymentStatus | string;
  備註: string;
}

export const LAZY_MEDIA_SENTINEL = '__LAZY_MEDIA__';

export interface AllSheetsData {
  行程資訊: TripInfo[];
  車輛: Vehicle[];
  人員: Member[];
  團體裝備: GroupGear[];
  個人裝備目錄: PersonalGearCatalogItem[];
  個人裝備填寫: PersonalGearEntry[];
  分帳明細: Expense[];
  留言板: BoardMessage[];
  行程記錄: TripLogItem[];
  餐食規劃: MealPlanItem[];
  訂餐租借: MemberOrderItem[];
  還款紀錄: RepaymentRecord[];
}

export type SyncAction = 'upsert' | 'patch' | 'delete';

export interface SyncOperation {
  opId: string;
  sheet: WritableSheetName;
  op: SyncAction;
  keyValue: string;
  data?: Record<string, unknown>;
  createdAt: number;
  lastError?: string;
  errorCode?: string;
  failedAt?: number;
}

export const PRIMARY_KEYS: Record<SheetName, string> = {
  行程資訊: '行程ID',
  車輛: '車輛ID',
  人員: '人員ID',
  團體裝備: '公裝ID',
  個人裝備目錄: '目錄ID',
  個人裝備填寫: '紀錄ID',
  分帳明細: '帳目ID',
  留言板: '留言ID',
  行程記錄: '記錄ID',
  餐食規劃: '餐食ID',
  訂餐租借: '人員ID',
  還款紀錄: '還款ID',
};

export const ALL_SHEET_NAMES: SheetName[] = [
  '行程資訊',
  '車輛',
  '人員',
  '團體裝備',
  '個人裝備目錄',
  '個人裝備填寫',
  '分帳明細',
  '留言板',
  '行程記錄',
  '餐食規劃',
  '訂餐租借',
  '還款紀錄',
];

export type TabKey = 'trip' | 'personal' | 'group' | 'meals' | 'split' | 'logs' | 'board';
