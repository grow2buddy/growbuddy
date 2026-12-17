import type { StudyKnowledgeCard } from '@shared/study'
import type { KnowledgeHeat } from '@shared/study-knowledge'
import { subjectEmoji } from '../lib/study'

const LEVEL_LABEL: Record<'solid' | 'ok' | 'weak', string> = {
  solid: '扎实',
  ok: '基本掌握',
  weak: '待巩固'
}

export interface ReviewTarget {
  subject: string
  name: string
  card?: StudyKnowledgeCard
}

/**
 * 知识点热力图：同一知识点的不同写法已经合并，格子颜色就是掌握度。
 * 点一个格子直接进复习，省掉在学科卡里翻半天。
 */
export default function StudyKnowledgeHeatmap({
  heat,
  onReview
}: {
  heat: KnowledgeHeat
  onReview: (target: ReviewTarget) => void
}) {
  if (heat.counts.total === 0) return null
  return (
    <section className="study-heat" aria-label="知识点掌握热力">
      <header className="study-heat-head">
        <div>
          <strong>知识点热力</strong>
          <span>
            共 {heat.counts.total} 个 · 扎实 {heat.counts.solid} / 基本掌握 {heat.counts.ok} / 待巩固{' '}
            {heat.counts.weak}
          </span>
        </div>
        {heat.mergedVariants > 0 && (
          <span className="study-heat-merged">已合并 {heat.mergedVariants} 处同义写法</span>
        )}
      </header>

      <div className="study-heat-legend" aria-hidden="true">
        <span className="level-solid">扎实</span>
        <span className="level-ok">基本掌握</span>
        <span className="level-weak">待巩固</span>
      </div>

      {heat.subjects.map((subject) => (
        <div key={subject.subject} className="study-heat-group">
          <div className="study-heat-group-head">
            <span className="study-heat-subject">
              {subjectEmoji(subject.subject)} {subject.subject}
            </span>
            <span>
              {subject.counts.total} 个
              {subject.average !== null ? ` · 平均 ${Math.round(subject.average * 100)}%` : ''}
            </span>
          </div>
          <div className="study-heat-grid">
            {subject.groups.map((group) => (
              <button
                key={group.key}
                type="button"
                className={`study-heat-cell level-${group.level}${group.dueCount > 0 ? ' is-due' : ''}`}
                onClick={() =>
                  onReview({
                    subject: group.subject,
                    name: group.anchor.name,
                    card: group.anchor
                  })
                }
                title={`${group.name} · ${LEVEL_LABEL[group.level]} ${
                  Math.round(group.mastery * 100)
                }%${group.variants > 1 ? ` · 合并了 ${group.variants} 种写法` : ''}`}
              >
                <span className="study-heat-cell-head">
                <span className="study-heat-name">{group.name}</span>
                <span className="study-heat-percent">{Math.round(group.mastery * 100)}%</span>
              </span>
              <span className="study-heat-meter" aria-hidden="true">
                <i style={{ width: `${Math.max(6, Math.round(group.mastery * 100))}%` }} />
              </span>
              <span className="study-heat-meta">
                {group.dueCount > 0 ? `待复习 ${group.dueCount}` : `${group.reps} 次复习`}
              </span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </section>
  )
}
