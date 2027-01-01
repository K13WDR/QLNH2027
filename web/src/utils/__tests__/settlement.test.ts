import { describe, expect, it } from 'vitest';
import {
  CHARTER_DRIVER_ID,
  type Expense,
  type Member,
  type MemberOrderItem,
  type RepaymentRecord,
  type Vehicle,
} from '../../types/schema';
import { calculateSettlement, formatSplitMemberIds, parseSplitMemberIds } from '../settlement';

const sampleMembers: Member[] = [
  {
    人員ID: 'M01',
    姓名: '阿岳',
    出發地: '台北',
    搭乘車輛ID: 'C01',
    角色備註: '領隊',
    手機: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
  },
  {
    人員ID: 'M02',
    姓名: '小雪',
    出發地: '新北',
    搭乘車輛ID: 'C01',
    角色備註: '大廚',
    手機: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
  },
  {
    人員ID: 'M03',
    姓名: '大川',
    出發地: '台中',
    搭乘車輛ID: 'C02',
    角色備註: '押隊',
    手機: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
  },
];

const sampleVehicles: Vehicle[] = [
  {
    車輛ID: 'C01',
    車輛名稱: '1車・藍鯨',
    色系標籤: '藍',
    集合出發地點: '板橋',
    主駕駛ID: 'M01',
    副駕駛ID: 'M02',
    座位上限: 4,
    油錢過路停車總計: 2000,
    備註: '',
  },
  {
    車輛ID: 'C02',
    車輛名稱: '2車・森綠',
    色系標籤: '綠',
    集合出發地點: '台中',
    主駕駛ID: 'M03',
    副駕駛ID: '',
    座位上限: 4,
    油錢過路停車總計: 900,
    備註: '',
  },
];

describe('settlement calculations', () => {
  it('parses and formats split member IDs cleanly', () => {
    expect(parseSplitMemberIds('M01 , M02, M03')).toEqual(['M01', 'M02', 'M03']);
    expect(formatSplitMemberIds(['M01', 'M02'])).toBe('M01 , M02');
  });

  it('integrates general expenses, car fares, and meal/sleeping-bag orders with zero net checksum', () => {
    const expenses: Expense[] = [
      {
        帳目ID: 'E01',
        日期: '2027-01-22',
        代付者ID: 'M01',
        項目名稱: '團體食材',
        費用類別: '伙食',
        金額: 1000, // 3 人均分會有 1 元餘數，驗證最大餘數法確保總和為 0
        分攤方式: '全體均分',
        指定分攤人員ID清單: '',
        備註: '',
      },
      {
        帳目ID: 'E02',
        日期: '2027-01-22',
        代付者ID: 'M02',
        項目名稱: '前晚民宿',
        費用類別: '住宿',
        金額: 1200,
        分攤方式: '指定分攤',
        指定分攤人員ID清單: 'M01 , M02',
        備註: '',
      },
    ];

    const orders: MemberOrderItem[] = [
      {
        人員ID: 'M02',
        是否訂餐: true,
        訂餐餐別備註: '',
        飲食習慣: '葷食',
        是否租睡袋: true,
        租借晚數與備註: '',
        訂餐金額: 700,
        訂餐付款人ID: 'M01',
        租睡袋金額: 400,
        租睡袋付款人ID: 'M01',
      },
    ];

    const result = calculateSettlement(sampleMembers, sampleVehicles, expenses, [], orders);

    expect(result.totalExpenseAmount).toBe(2200);
    expect(result.totalCarFareAmount).toBe(2900);
    expect(result.totalOrderAmount).toBe(1100);
    expect(result.grandTotal).toBe(6200);
    expect(result.netChecksum).toBe(0);

    // 驗證轉帳建議套用後，全員剩餘淨額完全歸零
    const balance = new Map(result.memberSummaries.map((r) => [r.memberId, r.net]));
    for (const t of result.transfers) {
      balance.set(t.fromMemberId, (balance.get(t.fromMemberId) || 0) + t.amount);
      balance.set(t.toMemberId, (balance.get(t.toMemberId) || 0) - t.amount);
    }
    for (const v of balance.values()) {
      expect(v).toBe(0);
    }
  });

  it('applies synced repayment records to reduce remaining transfers', () => {
    const expenses: Expense[] = [
      {
        帳目ID: 'E01',
        日期: '2027-01-22',
        代付者ID: 'M01',
        項目名稱: '共同保險',
        費用類別: '保險',
        金額: 900,
        分攤方式: '全體均分',
        指定分攤人員ID清單: '',
        備註: '',
      },
    ];
    const repayments: RepaymentRecord[] = [
      {
        還款ID: 'REP01',
        付款人ID: 'M02',
        收款人ID: 'M01',
        金額: 300,
        時間: '2027-01-26T10:00:00Z',
        確認狀態: '已確認',
        備註: '',
      },
    ];

    const result = calculateSettlement(sampleMembers, [], expenses, repayments, []);
    expect(result.totalRepaidAmount).toBe(300);
    expect(result.netChecksum).toBe(0);
    const remainingSum = result.memberSummaries.reduce((sum, r) => sum + r.net, 0);
    expect(remainingSum).toBe(0);
    // M02 已還清 300，剩 M03 需付 M01 300
    expect(result.transfers).toHaveLength(1);
    expect(result.transfers[0]).toMatchObject({
      fromMemberId: 'M03',
      toMemberId: 'M01',
      amount: 300,
    });
  });

  it('splits charter driver vehicle fare using specified 車資代付者ID', () => {
    const charterVehicles: Vehicle[] = [
      {
        車輛ID: 'C01',
        車輛名稱: '包車九人座',
        色系標籤: '藍',
        集合出發地點: '台北車站',
        主駕駛ID: CHARTER_DRIVER_ID,
        副駕駛ID: '',
        車資代付者ID: 'M02',
        座位上限: 8,
        油錢過路停車總計: 6000,
        備註: '',
      },
    ];
    // M01 & M02 搭 C01，由 M02 代付 6000 → 每人應攤 3000 → M01 應轉給 M02 3000
    const result = calculateSettlement(sampleMembers, charterVehicles, [], [], []);
    expect(result.totalCarFareAmount).toBe(6000);
    expect(result.netChecksum).toBe(0);
    expect(result.transfers).toHaveLength(1);
    expect(result.transfers[0]).toMatchObject({
      fromMemberId: 'M01',
      toMemberId: 'M02',
      amount: 3000,
    });
  });
});
