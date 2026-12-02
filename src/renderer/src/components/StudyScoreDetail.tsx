import type { StudyScore } from '@shared/study'
import { STUDY_STAGE_LABELS } from '@shared/study'
import { formatCN } from '../lib/date'
import { workImageSrc } from '../lib/image'
import { masteryLevel, scoreRate, subjectEmoji } from '../lib/study'
import type { CSSProperties } from 'react'
import Modal from './Modal'

const MASTERY_LABEL: Record<string, string> = {
  solid: '扎实',
  ok: '基本掌握',
  weak: '待巩固'
}

interface Props {
  score: StudyScore
  onEdit: () => void
  onDelete: () => void
  onPreview: (src: string, alt: string) => void
  onClose: () => void
}

export default function StudyScoreDetail({ score, onEdit, onDelete, onPreview, onClose }: Props) {
  const rate = Math.round(scoreRate(score) * 100)
  const level = masteryLevel(scoreRate(score))
  const images = score.images ?? []

  return (
    <Modal
      title="成绩详情"
      subtitle={`${score.examName} · ${score.subject}`}
      icon={subjectEmoji(score.subject)}
      variant="study"
      wide
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-ghost small" onClick={onEdit}>
            编辑
          </button>
          <button type="button" className="btn btn-ghost small danger" onClick={onDelete}>
            删除
          </button>
        </>
      }
    >
      <div className="study-detail">
        <header className="study-detail-head">
          <span className="study-subject-emoji">{subjectEmoji(score.subject)}</span>
          <div className="study-detail-head-text">
            <strong>{score.examName}</strong>
            <div className="study-detail-head-meta">
              <span className="study-meta-subject">{score.subject}</span>
              <span>{STUDY_STAGE_LABELS[score.stage]}</span>
              <span>{formatCN(score.date)}</span>
            </div>
          </div>
          <div className="study-detail-score">
            <b>{score.score}</b>
            <em>/ {score.fullScore}</em>
          </div>
        </header>

        <div className="study-detail-facts">
          <div>
            <span>得分率</span>
            <b>{rate}%</b>
          </div>
          <div>
            <span>掌握情况</span>
            <b>{MASTERY_LABEL[level]}</b>
          </div>
          <div>
            <span>班级排名</span>
            <b>
              {score.rank ? `第 ${score.rank} 名` : '没记录'}
              {score.rank && score.classSize ? ` · 共 ${score.classSize} 人` : ''}
            </b>
          </div>
          <div>
            <span>记录人</span>
            <b>{score.by === 'child' ? '孩子' : '家长'}</b>
          </div>
        </div>

        <div className="study-detail-rate">
          <span className="study-rate-ring" style={{ '--rate': `${rate}%` } as CSSProperties}>
            <b>{rate}</b>
            <em>%</em>
          </span>
          <div>
            <span className={`study-rate ${level}`}>{MASTERY_LABEL[level]}</span>
            <p className="study-detail-line">得分率越高，说明这次考试对这个学科的掌握越扎实。</p>
          </div>
        </div>

        {(score.knowledgePoints?.length ?? 0) > 0 && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">🧠</span>涉及知识点
            </h4>
            <div className="study-knowledge-tags">
              {(score.knowledgePoints ?? []).map((point) => (
                <span key={point}>{point}</span>
              ))}
            </div>
          </section>
        )}

        {score.note && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">📝</span>备注
            </h4>
            <p className="study-detail-text">{score.note}</p>
          </section>
        )}

        {images.length > 0 && (
          <section className="study-detail-section">
            <h4>
              <span aria-hidden="true">🖼️</span>成绩单照片
            </h4>
            <div className="study-detail-image-grid">
              {images.map((image, index) => (
                <button
                  type="button"
                  key={`${image.path}-${index}`}
                  className="study-detail-image"
                  onClick={() => {
                    const src = workImageSrc(image)
                    if (src) onPreview(src, '成绩单照片')
                  }}
                >
                  <img src={workImageSrc(image)} alt="成绩单照片" />
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </Modal>
  )
}
