import { describe, expect, it } from 'vitest';
import type { Member, Vehicle } from '../../types/schema';
import {
  checkMessageMentions,
  getVehiclePrimaryMentionToken,
  parseMentionSegments,
} from '../mentions';

const members: Member[] = [
  {
    人員ID: 'M01',
    姓名: '阿岳（領隊）',
    綽號: '岳哥',
    出發地: '台北',
    搭乘車輛ID: 'C01',
    角色備註: '',
    手機: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
  },
  {
    人員ID: 'M02',
    姓名: '小雪',
    綽號: '雪姊',
    出發地: '新北',
    搭乘車輛ID: 'C02',
    角色備註: '',
    手機: '',
    緊急聯絡人: '',
    緊急聯絡人關係: '',
    緊急連絡人手機: '',
  },
];

const vehicles: Vehicle[] = [
  {
    車輛ID: 'C01',
    車輛名稱: '1車・藍鯨休旅（Subaru Forester）',
    色系標籤: '藍',
    集合出發地點: '板橋',
    主駕駛ID: 'M01',
    副駕駛ID: '',
    座位上限: 4,
    油錢過路停車總計: 0,
    備註: '',
  },
  {
    車輛ID: 'C02',
    車輛名稱: '2車・森綠越野（RAV4）',
    色系標籤: '綠',
    集合出發地點: '台中',
    主駕駛ID: 'M02',
    副駕駛ID: '',
    座位上限: 4,
    油錢過路停車總計: 0,
    備註: '',
  },
];

describe('mention parsing and detection', () => {
  it('generates concise unique primary token for vehicles', () => {
    expect(getVehiclePrimaryMentionToken(vehicles[0], vehicles)).toBe('@1車・藍鯨休旅');
  });

  it('detects @所有人, @姓名, @綽號, and @車輛 (short name & color tag)', () => {
    expect(checkMessageMentions('@所有人 明天 05:00 準時出發', members[0], vehicles)).toMatchObject({
      mentionsAll: true,
      mentionsMe: false,
      mentionsMyCar: false,
    });

    expect(checkMessageMentions('請 @岳哥 確認冰爪', members[0], vehicles)).toMatchObject({
      mentionsAll: false,
      mentionsMe: true,
      mentionsMyCar: false,
    });

    expect(checkMessageMentions('@1車・藍鯨休旅 改北二門集合', members[0], vehicles)).toMatchObject({
      mentionsAll: false,
      mentionsMe: false,
      mentionsMyCar: true,
      myCarLabel: '藍車',
    });

    expect(checkMessageMentions('@藍車 記得帶雪鏈', members[0], vehicles)).toMatchObject({
      mentionsMyCar: true,
    });

    expect(checkMessageMentions('@藍車 記得帶雪鏈', members[1], vehicles)).toMatchObject({
      mentionsMyCar: false,
    });
  });

  it('splits message body into text, all, vehicle, and member segments', () => {
    const segs = parseMentionSegments(
      '@所有人 注意！@1車・藍鯨休旅 由 @阿岳（領隊） 帶隊',
      members,
      vehicles,
    );
    expect(segs.filter((s) => s.type !== 'text')).toEqual([
      { text: '@所有人', type: 'all' },
      { text: '@1車・藍鯨休旅', type: 'vehicle', vehicleId: 'C01' },
      { text: '@阿岳（領隊）', type: 'member', memberId: 'M01' },
    ]);
  });
});
