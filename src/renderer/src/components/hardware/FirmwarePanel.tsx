import { useState } from 'react'
import type { HardwareTutorial } from '@shared/hardware'
import { copyText, downloadText } from './helpers'

export interface FirmwareFile {
  path: string
  content: string
}

export function FirmwarePanel({ tutorial, files, loading, error }: { tutorial: HardwareTutorial; files: FirmwareFile[]; loading: boolean; error: string }) {
  const [selectedPath, setSelectedPath] = useState(tutorial.code.entry)
  const [copied, setCopied] = useState(false)
  const selected = files.find((file) => file.path === selectedPath) ?? files.find((file) => file.path === tutorial.code.entry) ?? files[0]

  async function copy(content: string) {
    const ok = await copyText(content)
    setCopied(ok)
    window.setTimeout(() => setCopied(false), 1600)
  }

  return (
    <div className="hw-firmware">
      <div className="hw-callout info"><strong>完整固件 · 教程版本 {tutorial.version}</strong><p>逻辑入口：<code>{tutorial.code.entry}</code>。应用只复制/下载离线文件，不会自动刷机或运行；请家长用 Thonny 按“代码解释”中的步骤操作。</p></div>
      {tutorial.code.params?.length ? <div className="hw-param-list"><strong>可修改参数（先记录原值）</strong>{tutorial.code.params.map((param) => <span key={param.name}><code>{param.name}</code> = {String(param.default)}{param.unit ?? ''} · {param.label}</span>)}</div> : null}
      {loading ? <p className="empty-hint">正在读取随包离线固件…</p> : null}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {!loading && !selected && !error ? <p className="form-error">固件资源尚未注册，当前不能复制或下载；请不要把片段当作完整程序。</p> : null}
      {files.length > 1 ? <div className="hw-file-tabs" role="tablist" aria-label="固件文件">{files.map((file) => <button key={file.path} type="button" role="tab" aria-selected={selected?.path === file.path} className={selected?.path === file.path ? 'is-active' : ''} onClick={() => setSelectedPath(file.path)}>{file.path}</button>)}</div> : null}
      {selected ? (
        <>
          <div className="hw-code-toolbar"><span>{selected.path} · {selected.content.split('\n').length} 行</span><div><button type="button" className="btn ghost small" onClick={() => void copy(selected.content)}>{copied ? '已复制' : '复制完整代码'}</button><button type="button" className="btn primary small" onClick={() => downloadText(selected.path, selected.content, 'text/x-python;charset=utf-8')}>按逻辑路径下载</button></div></div>
          <pre className="hw-code" tabIndex={0} data-testid="hardware-code"><code>{selected.content}</code></pre>
          <div className="hw-download-all"><strong>本关所需文件</strong>{files.map((file) => <button key={file.path} type="button" className="btn ghost small" onClick={() => downloadText(file.path, file.content, file.path.endsWith('.py') ? 'text/x-python;charset=utf-8' : 'text/plain;charset=utf-8')}>下载 {file.path}</button>)}</div>
        </>
      ) : null}
    </div>
  )
}
