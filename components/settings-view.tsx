'use client'

import { useState } from 'react'
import { Activity, Clock3, Download, Leaf, Moon, Sparkles, Sun, Target, Trash2, Volume2 } from 'lucide-react'
import type { CueName, LongBreakMode, SaveStudy, Settings, SoundProfile, StudyData } from '@/types/study'
import { clamp, KEY, longBreakRuleSummary, phaseDuration } from '@/lib/study-domain'
import { playCue } from '@/lib/audio-engine'
import { EditorialSelect } from '@/components/editorial-select'
import { ToggleRow } from '@/components/toggle-row'

type DurationKey = 'focus' | 'shortBreak' | 'longBreak'

const LONG_BREAK_RULES: { value: LongBreakMode; label: string }[] = [
  { value: 'cumulative', label: 'Tiempo acumulado' },
  { value: 'interval', label: 'Número de bloques' },
]
const SOUND_PROFILES: { value: SoundProfile; label: string }[] = [
  { value: 'bell', label: 'Campana de estudio' },
  { value: 'marimba', label: 'Marimba cálida' },
  { value: 'crystal', label: 'Resonancia de cristal' },
]
const SOUND_PREVIEWS: { cue: CueName; label: string }[] = [
  { cue: 'focusStart', label: 'Inicio de foco' },
  { cue: 'shortBreakStart', label: 'Descanso corto' },
  { cue: 'longBreakStart', label: 'Descanso largo' },
  { cue: 'breakEnd', label: 'Vuelta al estudio' },
]

export function SettingsView({ data, save, exportData, importData }: { data: StudyData; save: SaveStudy; exportData: () => void; importData: (file?: File) => void }) {
  const { settings } = data
  const setSetting = <K extends keyof Settings>(key: K, value: Settings[K]) => save((d) => ({ ...d, settings: { ...d.settings, [key]: value } }))
  const setDuration = (key: DurationKey, value: number) => save((d) => {
    const next: StudyData = { ...d, settings: { ...d.settings, [key]: value } }
    if (d.status !== 'idle' || d.phase !== key) return next
    return { ...next, remaining: phaseDuration(next.settings, key), blockMinutes: key === 'focus' ? value : d.blockMinutes }
  })

  return <section className="page-section settings-section"><div className="page-intro"><div><span className="eyebrow">A TU MANERA</span><h2>Un ritmo que se siente bien.</h2><p>Ajusta el espacio para que acompañe tu forma de estudiar.</p></div></div><div className="settings-grid"><div className="settings-main">
    <section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Clock3 size={17} /></span><div><h3>Ciclos de estudio</h3><p>Escribe la duración exacta o ajústala. Los cambios con un bloque en curso se aplican al siguiente.</p></div></div>
      <div className="time-fields">
        <DurationField label="Foco (min)" value={settings.focus} min={1} max={180} onCommit={(v) => setDuration('focus', v)} />
        <DurationField label="Descanso corto (min)" value={settings.shortBreak} min={1} max={60} onCommit={(v) => setDuration('shortBreak', v)} />
        <DurationField label="Descanso largo (min)" value={settings.longBreak} min={1} max={120} onCommit={(v) => setDuration('longBreak', v)} />
      </div>
      <div className="rule-block">
        <span className="rule-label">El descanso largo se activa por</span>
        <div className="rule-switch" role="group" aria-label="Regla del descanso largo">{LONG_BREAK_RULES.map((rule) => <button key={rule.value} type="button" aria-pressed={settings.longBreakMode === rule.value} onClick={() => setSetting('longBreakMode', rule.value)}>{rule.label}</button>)}</div>
        {settings.longBreakMode === 'cumulative'
          ? <DurationField label="Umbral acumulado (min)" value={settings.longBreakThreshold} min={30} max={240} onCommit={(v) => setSetting('longBreakThreshold', v)} />
          : <DurationField label="Bloques hasta descanso largo" value={settings.interval} min={1} max={10} onCommit={(v) => setSetting('interval', v)} />}
        <p className="rule-preview">{longBreakRuleSummary(settings)}</p>
      </div>
      <ToggleRow label="Iniciar descansos automáticamente" detail="Al terminar un bloque de foco." value={settings.autoBreaks} onChange={(v) => setSetting('autoBreaks', v)} />
      <ToggleRow label="Iniciar foco automáticamente" detail="Al terminar un descanso." value={settings.autoFocus} onChange={(v) => setSetting('autoFocus', v)} />
    </section>
    <section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Target size={17} /></span><div><h3>Meta diaria</h3><p>Un recordatorio amable de tu intención.</p></div></div><div className="setting-control"><label htmlFor="goal">Meta</label><div className="goal-input"><input id="goal" type="number" min="1" max="600" value={settings.dailyGoal} onChange={(e) => setSetting('dailyGoal', Math.max(1, Number(e.target.value) || 1))} /><EditorialSelect label="Tipo de meta" value={settings.goalType} options={[{ value: 'blocks', label: 'bloques' }, { value: 'minutes', label: 'minutos' }]} onChange={(value) => setSetting('goalType', value as 'blocks' | 'minutes')} compact /></div></div><ToggleRow label="Ocultar segundos en foco" detail="Solo minutos, para un ritmo visual más sereno." value={settings.hideSeconds} onChange={(v) => setSetting('hideSeconds', v)} /></section>
    <section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Sparkles size={17} /></span><div><h3>Recuerdo activo</h3><p>Una pausa breve para fijar lo aprendido.</p></div></div><ToggleRow label="Cierre de recuerdo al terminar foco" detail="Puedes omitirlo en cualquier momento." value={settings.activeRecall} onChange={(v) => setSetting('activeRecall', v)} /><ToggleRow label="Sugerencias de descanso" detail="Ideas sencillas para despejarte entre bloques." value={settings.breakHints} onChange={(v) => setSetting('breakHints', v)} /><ToggleRow label="Posponer recuerdo al salir de Zen" detail="El cierre aparece al volver del modo concentración." value={settings.zenRecall} onChange={(v) => setSetting('zenRecall', v)} /></section>
    <section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Sun size={17} /></span><div><h3>Apariencia</h3><p>Un espacio cómodo a cualquier hora.</p></div></div><div className="theme-options">{(['dark', 'light', 'system'] as const).map((theme) => <button key={theme} type="button" className={settings.theme === theme ? 'selected' : ''} onClick={() => setSetting('theme', theme)}>{theme === 'dark' ? <Moon size={16} /> : theme === 'light' ? <Sun size={16} /> : <Activity size={16} />}{theme === 'dark' ? 'Oscuro' : theme === 'light' ? 'Claro' : 'Sistema'}</button>)}</div></section>
    <section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Volume2 size={17} /></span><div><h3>Sonidos</h3><p>Señales cortas solo en los cambios de fase y al completar tareas.</p></div></div>
      <ToggleRow label="Transiciones de fase" detail="Inicio de foco, descansos y vuelta al estudio." value={settings.soundTransitions} onChange={(v) => setSetting('soundTransitions', v)} />
      <ToggleRow label="Aviso 1 min antes del final" detail="Un pulso suave antes de cerrar el bloque." value={settings.soundPreAlert} onChange={(v) => setSetting('soundPreAlert', v)} />
      <ToggleRow label="Confirmación al completar tareas" detail="Un toque sutil al marcar una tarea." value={settings.soundTaskDone} onChange={(v) => setSetting('soundTaskDone', v)} />
      <div className="rule-block"><span className="rule-label">Firma sonora</span><EditorialSelect label="Firma sonora" value={settings.soundProfile} options={SOUND_PROFILES} onChange={(value) => setSetting('soundProfile', value as SoundProfile)} /></div>
      <div className="sound-volume"><label htmlFor="sound-volume">Volumen <span>{Math.round(settings.soundVolume * 100)} %</span></label><input id="sound-volume" type="range" min={0} max={100} step={5} value={Math.round(settings.soundVolume * 100)} onChange={(e) => setSetting('soundVolume', Number(e.target.value) / 100)} /></div>
      <div className="sound-preview-grid" role="group" aria-label="Probar sonidos">{SOUND_PREVIEWS.map((preview) => <button key={preview.cue} type="button" onClick={() => void playCue(preview.cue, settings.soundProfile, settings.soundVolume)}>{preview.label}</button>)}</div>
    </section>
    <section className="settings-group"><div className="settings-group-title"><span className="settings-icon"><Activity size={17} /></span><div><h3>Este dispositivo</h3><p>Tus datos permanecen en el navegador.</p></div></div><div className="data-actions"><button type="button" className="button-outline" onClick={exportData}><Download size={15} /> Exportar JSON</button><label className="button-outline file-label">Importar JSON<input type="file" accept="application/json,.json" onChange={(e) => importData(e.target.files?.[0])} /></label></div><p className="data-caption">La importación valida el archivo completo antes de reemplazar tus datos.</p><button type="button" className="reset-data" onClick={() => { if (window.confirm('¿Reiniciar todos los datos de estudio de este dispositivo? Esta acción no se puede deshacer.')) { localStorage.removeItem(KEY); window.location.reload() } }}><Trash2 size={14} /> Reiniciar todos los datos</button></section>
  </div><aside className="settings-aside"><div className="aside-note"><span className="aside-mark"><Leaf size={17} /></span><h3>Menos presión.<br />Más curiosidad.</h3><p>Las pausas y los pequeños intentos de recordar ayudan a que lo aprendido permanezca. Ajusta o desactiva cualquier parte de este flujo.</p><span className="aside-rule" /><span className="eyebrow">HECHO PARA APRENDER A TU RITMO</span></div><div className="support-status"><span><i /> Notificaciones</span><small>Se solicitan desde el navegador cuando estén disponibles.</small><span><i /> Pantalla activa</span><small>Wake Lock depende del navegador y el contexto.</small></div></aside></div></section>
}

function DurationField({ label, value, min, max, onCommit }: { label: string; value: number; min: number; max: number; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const commit = () => {
    if (draft !== null) onCommit(clamp(Math.round(Number(draft)) || min, min, max))
    setDraft(null)
  }
  return <label className="duration-field">{label}<input type="number" inputMode="numeric" min={min} max={max} value={draft ?? value} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} /></label>
}
