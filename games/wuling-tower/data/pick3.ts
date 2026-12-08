/**
 * 三选一构筑：从上阵英雄的技能池里生成 3 张不重复的卡。
 * 卡绑定「某英雄的某技能」，显示稀有度（基础 / 天赋）、等级 n»n+1、增益与代价。
 */
import { type HeroDef, type SkillDef } from './heroes';

/** 天赋技能在候选里的加权（约 6 技 1 天赋 × 3 权重 ≈ 30% 单卡概率） */
const TALENT_WEIGHT = 3;

export interface PickCard {
  readonly hero: HeroDef;
  readonly skill: SkillDef;
  /** 当前等级 → 下一级 */
  readonly from: number;
  readonly to: number;
  readonly talent: boolean;
}

interface PickContext {
  /** 上阵英雄及其技能等级表 */
  readonly entries: { hero: HeroDef; levels: Map<SkillDef, number> }[];
}

function levelOf(levels: Map<SkillDef, number>, skill: SkillDef): number {
  return levels.get(skill) ?? 0;
}

function isAvailable(levels: Map<SkillDef, number>, skill: SkillDef): boolean {
  return levelOf(levels, skill) < skill.max;
}

/** 生成 3 张不重复卡片；天赋技能（质变）天然是天赋卡，出现权重更高 */
export function rollCards(ctx: PickContext): PickCard[] {
  const candidates: PickCard[] = [];
  for (const { hero, levels } of ctx.entries) {
    for (const skill of hero.skills) {
      if (!isAvailable(levels, skill)) continue;
      const from = levelOf(levels, skill);
      candidates.push({
        hero,
        skill,
        from,
        to: from + 1,
        talent: skill.talent === true,
      });
    }
  }
  if (candidates.length === 0) return [];

  // 天赋卡提前入池：把「候选中的天赋技能」按概率重新洗一次权重
  const picked: PickCard[] = [];
  const used = new Set<SkillDef>();
  while (picked.length < 3 && used.size < candidates.length) {
    const remaining = candidates.filter((card) => !used.has(card.skill));
    // 加权：天赋技能出现概率更高（对标「先看到天赋」的体验）
    const weights = remaining.map((card) => (card.talent ? TALENT_WEIGHT : 1));
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    let roll = Math.random() * total;
    let chosen = remaining[remaining.length - 1];
    for (let i = 0; i < remaining.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) {
        chosen = remaining[i];
        break;
      }
    }
    used.add(chosen.skill);
    picked.push(chosen);
  }
  return picked;
}

/** 「自动」代选策略：先天赋、后当前等级最高 */
export function autoPick(cards: readonly PickCard[]): PickCard | null {
  if (cards.length === 0) return null;
  const sorted = [...cards].sort((a, b) => {
    if (a.talent !== b.talent) return a.talent ? -1 : 1;
    return b.from - a.from;
  });
  return sorted[0];
}

/** 卡片副标题：技能等级变化（0 级表示新技能） */
export function cardLevelText(card: PickCard): string {
  return card.from === 0 ? '新技能' : `${card.from}»${card.from + 1}★`;
}
