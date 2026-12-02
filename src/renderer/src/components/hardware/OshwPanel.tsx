import { useState } from 'react'
import type { EpicStage } from '@shared/epic'
import {
  oshwAttributionCard,
  oshwBomCsv,
  oshwCostCsv,
  oshwEngineeringNotes,
  oshwLicenseTemplate,
  oshwPublishChecklist
} from '../../lib/hardware/oshw'
import { downloadText } from './helpers'

export function OshwPanel({ stage }: { stage: EpicStage }) {
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const tutorial = stage.hardware
  const oshw = tutorial?.oshw
  if (!tutorial || !oshw) return null
  const checklist = oshwPublishChecklist(stage)
  const base = `hw/${stage.id}`

  function toggle(index: number) {
    setChecked((current) => {
      const next = new Set(current)
      if (next.has(index)) next.delete(index)
      else next.add(index)
      return next
    })
  }

  return (
    <div className="hw-oshw-panel">
      <div className="hw-callout info">
        <strong>开源造物 · 仅本地导出</strong>
        <p>这里不登录立创EDA / OSHWHub，不自动下单或公开发布。工程文件须由孩子和家长实际完成后另行保存，模板不会冒充 Gerber、打样或验收结果。</p>
      </div>
      <div className="hw-oshw-meta">
        <span>工具：立创EDA（家长账号）</span>
        <span>交付：{oshw.deliverable}</span>
        <span>许可证：{oshw.license}</span>
      </div>
      <div className="hw-oshw-files">
        <strong>本关工程文件清单</strong>
        {oshw.files.length ? <ul>{oshw.files.map((file) => <li key={file}>{file}</li>)}</ul> : <p>请把自己完成的原理图、PCB 或复刻说明列入工程包。</p>}
      </div>
      <div className="hw-export-grid">
        <button type="button" className="btn ghost" onClick={() => downloadText(`${base}/BOM.csv`, oshwBomCsv(tutorial), 'text/csv;charset=utf-8')}>导出 BOM CSV</button>
        <button type="button" className="btn ghost" onClick={() => downloadText(`${base}/成本表.csv`, oshwCostCsv(tutorial), 'text/csv;charset=utf-8')}>导出成本 CSV</button>
        <button type="button" className="btn ghost" onClick={() => downloadText(`${base}/工程说明.md`, oshwEngineeringNotes(stage), 'text/markdown;charset=utf-8')}>下载工程说明</button>
        <button type="button" className="btn ghost" onClick={() => downloadText(`${base}/许可证模板.md`, oshwLicenseTemplate(stage), 'text/markdown;charset=utf-8')}>下载许可证模板</button>
        <button type="button" className="btn ghost" onClick={() => downloadText(`${base}/署名卡.md`, oshwAttributionCard(stage), 'text/markdown;charset=utf-8')}>下载署名卡</button>
        <button type="button" className="btn ghost" onClick={() => downloadText(`${base}/发布检查单.txt`, checklist.map((item, index) => `${index + 1}. [ ] ${item}`).join('\n'))}>下载 10 项检查单</button>
      </div>
      <fieldset className="hw-publish-checklist">
        <legend>发布前家长逐项审核 · {checked.size} / 10</legend>
        {checklist.map((item, index) => (
          <label key={item}>
            <input type="checkbox" checked={checked.has(index)} onChange={() => toggle(index)} />
            <span>{index + 1}. {item}</span>
          </label>
        ))}
      </fieldset>
      <p className="hw-parent-review">{checked.size === 10 ? '十项已核对。是否公开发布仍由家长在外部平台决定，本应用不会发布。' : '检查单用于本地审核，不会勾选后自动发布，也不代表实机验收已通过。'}</p>
    </div>
  )
}
