import type { Member } from '../types/schema';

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

export function checkMessageMentions(
  content: string,
  member: Member | undefined,
): { mentionsAll: boolean; mentionsMe: boolean } {
  const text = content || '';
  const mentionsAll = text.includes(MENTION_ALL_TOKEN);
  if (!member) {
    return { mentionsAll, mentionsMe: false };
  }
  const tokens = getMemberMentionTokens(member);
  const mentionsMe = tokens.some((tok) => text.includes(tok));
  return { mentionsAll, mentionsMe };
}

export interface MentionSegment {
  text: string;
  type: 'text' | 'all' | 'member';
  memberId?: string;
}

export function parseMentionSegments(content: string, members: Member[]): MentionSegment[] {
  const text = content || '';
  if (!text) return [];

  const tokenToMemberId = new Map<string, string>();
  const allTokens: string[] = [MENTION_ALL_TOKEN];

  for (const m of members) {
    for (const tok of getMemberMentionTokens(m)) {
      if (!tokenToMemberId.has(tok)) {
        tokenToMemberId.set(tok, m.人員ID);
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
      segments.push({
        text: matched,
        type: 'member',
        memberId: tokenToMemberId.get(matched),
      });
    }
    lastIndex = match.index + matched.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), type: 'text' });
  }

  return segments;
}
