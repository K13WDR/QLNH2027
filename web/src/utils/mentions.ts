import type { Member, Vehicle } from '../types/schema';

export const MENTION_ALL_TOKEN = '@所有人';

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function getMemberMentionTokens(member: Member): string[] {
  const tokens: string[] = [];
  const name = (member.姓名 || '').trim();
  const nick = (member.綽號 || '').trim();
  if (name) tokens.push(`@${name}`);
  if (nick && nick !== name) tokens.push(`@${nick}`);
  return tokens;
}

function getVehicleShortBase(vehicle: Vehicle): string {
  const full = (vehicle.車輛名稱 || '').trim();
  return full.split(/[（(]/)[0].trim();
}

export function getVehiclePrimaryMentionToken(vehicle: Vehicle, vehicles: Vehicle[]): string {
  const full = (vehicle.車輛名稱 || '').trim();
  const base = getVehicleShortBase(vehicle);
  if (base) {
    const baseCount = vehicles.filter((v) => getVehicleShortBase(v) === base).length;
    if (baseCount === 1) return `@${base}`;
  }
  if (full) return `@${full}`;
  const color = (vehicle.色系標籤 || '').trim();
  return color ? `@${color}車` : `@${vehicle.車輛ID}`;
}

export function getVehicleMentionTokens(vehicle: Vehicle, vehicles: Vehicle[]): string[] {
  const tokens = new Set<string>();
  const full = (vehicle.車輛名稱 || '').trim();
  const base = getVehicleShortBase(vehicle);
  const color = (vehicle.色系標籤 || '').trim();

  if (full) tokens.add(`@${full}`);
  if (base) {
    const baseCount = vehicles.filter((v) => getVehicleShortBase(v) === base).length;
    if (baseCount === 1) tokens.add(`@${base}`);
  }
  if (color) {
    const colorCount = vehicles.filter((v) => (v.色系標籤 || '').trim() === color).length;
    if (colorCount === 1) tokens.add(`@${color}車`);
  }
  if (tokens.size === 0 && vehicle.車輛ID) {
    tokens.add(`@${vehicle.車輛ID}`);
  }
  return Array.from(tokens);
}

export function checkMessageMentions(
  content: string,
  member: Member | undefined,
  vehicles: Vehicle[] = [],
): { mentionsAll: boolean; mentionsMe: boolean; mentionsMyCar: boolean; myCarLabel: string } {
  const text = content || '';
  const mentionsAll = text.includes(MENTION_ALL_TOKEN);
  if (!member) {
    return { mentionsAll, mentionsMe: false, mentionsMyCar: false, myCarLabel: '' };
  }

  const memberTokens = getMemberMentionTokens(member);
  const mentionsMe = memberTokens.some((tok) => text.includes(tok));

  let mentionsMyCar = false;
  let myCarLabel = '';
  if (member.搭乘車輛ID && vehicles.length > 0) {
    const myCar = vehicles.find((v) => v.車輛ID === member.搭乘車輛ID);
    if (myCar) {
      const carTokens = getVehicleMentionTokens(myCar, vehicles);
      if (carTokens.some((tok) => text.includes(tok))) {
        mentionsMyCar = true;
        myCarLabel = myCar.色系標籤 ? `${myCar.色系標籤}車` : myCar.車輛名稱;
      }
    }
  }

  return { mentionsAll, mentionsMe, mentionsMyCar, myCarLabel };
}

export interface MentionSegment {
  text: string;
  type: 'text' | 'all' | 'member' | 'vehicle';
  memberId?: string;
  vehicleId?: string;
}

export function parseMentionSegments(
  content: string,
  members: Member[],
  vehicles: Vehicle[] = [],
): MentionSegment[] {
  const text = content || '';
  if (!text) return [];

  const tokenMeta = new Map<string, { type: 'member' | 'vehicle'; id: string }>();
  const allTokens: string[] = [MENTION_ALL_TOKEN];

  for (const m of members) {
    for (const tok of getMemberMentionTokens(m)) {
      if (!tokenMeta.has(tok)) {
        tokenMeta.set(tok, { type: 'member', id: m.人員ID });
        allTokens.push(tok);
      }
    }
  }

  for (const v of vehicles) {
    for (const tok of getVehicleMentionTokens(v, vehicles)) {
      if (!tokenMeta.has(tok)) {
        tokenMeta.set(tok, { type: 'vehicle', id: v.車輛ID });
        allTokens.push(tok);
      }
    }
  }

  // 最長優先比對，避免短名字截斷長名字
  allTokens.sort((a, b) => b.length - a.length);
  const regex = new RegExp(`(${allTokens.map(escapeRegex).join('|')})`, 'g');

  const segments: MentionSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), type: 'text' });
    }
    const matched = match[0];
    if (matched === MENTION_ALL_TOKEN) {
      segments.push({ text: matched, type: 'all' });
    } else {
      const meta = tokenMeta.get(matched);
      if (meta?.type === 'vehicle') {
        segments.push({ text: matched, type: 'vehicle', vehicleId: meta.id });
      } else {
        segments.push({ text: matched, type: 'member', memberId: meta?.id });
      }
    }
    lastIndex = match.index + matched.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), type: 'text' });
  }

  return segments;
}
