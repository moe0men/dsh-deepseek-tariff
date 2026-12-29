/**
 * Sidebar-foot tariff indicator. Shows the current DeepSeek traffic multiplier
 * and opens a compact local-time schedule card. All times come from the
 * computer's clock; no network request or credentials are used.
 */
window.__ModuleLoader__.load({
  id: 'dsh-deepseek-tariff',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } = React

    const NS = 'deepseekTariff'
    const VERSION = '0.1.0'
    const RATES = Object.freeze({ cheap: 1, peak: 2 })
    const MINUTES = Object.freeze({
      firstPeakStart: 4 * 60,
      firstPeakEnd: 7 * 60,
      secondPeakStart: 9 * 60,
      secondPeakEnd: 13 * 60,
    })
    const SCHEDULE = Object.freeze({
      1: Object.freeze([[MINUTES.firstPeakStart, MINUTES.firstPeakEnd], [MINUTES.secondPeakStart, MINUTES.secondPeakEnd]]),
      2: Object.freeze([[MINUTES.firstPeakStart, MINUTES.firstPeakEnd], [MINUTES.secondPeakStart, MINUTES.secondPeakEnd]]),
      3: Object.freeze([[MINUTES.firstPeakStart, MINUTES.firstPeakEnd], [MINUTES.secondPeakStart, MINUTES.secondPeakEnd]]),
      4: Object.freeze([[MINUTES.firstPeakStart, MINUTES.firstPeakEnd], [MINUTES.secondPeakStart, MINUTES.secondPeakEnd]]),
      5: Object.freeze([[MINUTES.firstPeakStart, MINUTES.firstPeakEnd], [MINUTES.secondPeakStart, MINUTES.secondPeakEnd]]),
    })

    const DICTIONARIES = {
      ru: {
        'strip.cheap': 'Дёшево ×1',
        'strip.peak': 'Дорого ×2',
        'status.current': 'Сейчас',
        'until.peak': 'До дорогого времени',
        'until.cheap': 'До дешёвого времени',
        'next.peak': '{day}, {time} — дорого ×2',
        'next.cheap': '{day}, {time} — дёшево ×1',
        'duration.hms': '{hours} ч {minutes} мин {seconds} с',
        'weekday.0': 'Вс',
        'weekday.1': 'Пн',
        'weekday.2': 'Вт',
        'weekday.3': 'Ср',
        'weekday.4': 'Чт',
        'weekday.5': 'Пт',
        'weekday.6': 'Сб',
        'strip.untilPeak': 'до ×2',
        'strip.untilCheap': 'до ×1',
        'panel.title': 'Тариф DeepSeek',
        'panel.localTime': 'Местное время',
        'schedule.title': 'Расписание',
        'schedule.local': 'местное время',
        'schedule.weekdays': 'Пн–Пт',
        'schedule.weekdays.periods': '04:00–07:00 · 09:00–13:00',
        'schedule.weekend': 'Сб–Вс',
        'schedule.weekend.periods': 'весь день',
        'schedule.peak': 'дорого ×2',
        'schedule.cheap': 'дёшево ×1',
        'schedule.weekdaysOutside': 'В будни вне этих окон — дёшево ×1.',
        'timezone.title': 'Часовой пояс',
        'timezone.auto': 'Определяется автоматически по системным часам компьютера.',
        'note.multiplier': 'Множитель к базовому тарифу, а не итоговая стоимость.',
        close: 'Закрыть',
        'button.ariaCheap': 'Тариф DeepSeek: сейчас дёшево ×1. До дорогого времени {duration}. Нажмите, чтобы открыть расписание.',
        'button.ariaPeak': 'Тариф DeepSeek: сейчас дорого ×2. До дешёвого времени {duration}. Нажмите, чтобы открыть расписание.',
      },
      en: {
        'strip.cheap': 'Off-peak ×1',
        'strip.peak': 'Peak ×2',
        'status.current': 'Now',
        'until.peak': 'Until peak time',
        'until.cheap': 'Until off-peak time',
        'next.peak': '{day}, {time} — peak ×2',
        'next.cheap': '{day}, {time} — off-peak ×1',
        'duration.hms': '{hours} h {minutes} min {seconds} s',
        'weekday.0': 'Sun',
        'weekday.1': 'Mon',
        'weekday.2': 'Tue',
        'weekday.3': 'Wed',
        'weekday.4': 'Thu',
        'weekday.5': 'Fri',
        'weekday.6': 'Sat',
        'strip.untilPeak': 'to ×2',
        'strip.untilCheap': 'to ×1',
        'panel.title': 'DeepSeek tariff',
        'panel.localTime': 'Local time',
        'schedule.title': 'Schedule',
        'schedule.local': 'local time',
        'schedule.weekdays': 'Mon–Fri',
        'schedule.weekdays.periods': '04:00–07:00 · 09:00–13:00',
        'schedule.weekend': 'Sat–Sun',
        'schedule.weekend.periods': 'all day',
        'schedule.peak': 'peak ×2',
        'schedule.cheap': 'off-peak ×1',
        'schedule.weekdaysOutside': 'Weekdays outside these windows are off-peak ×1.',
        'timezone.title': 'Time zone',
        'timezone.auto': 'Detected automatically from the computer’s system clock.',
        'note.multiplier': 'A multiplier of the base rate, not a final price.',
        close: 'Close',
        'button.ariaCheap': 'DeepSeek tariff: off-peak ×1 now. Until peak time: {duration}. Press to open the schedule.',
        'button.ariaPeak': 'DeepSeek tariff: peak ×2 now. Until off-peak time: {duration}. Press to open the schedule.',
      },
    }

    const pad2 = value => String(value).padStart(2, '0')

    /** Tariff for one local wall-clock instant. */
    function getStatus(date) {
      const day = date.getDay()
      const windows = SCHEDULE[day]
      if (windows === undefined) return 'cheap'
      const minute = date.getHours() * 60 + date.getMinutes()
      return windows.some(([start, end]) => minute >= start && minute < end) ? 'peak' : 'cheap'
    }

    function localBoundary(day, minute) {
      return new Date(
        day.getFullYear(), day.getMonth(), day.getDate(),
        Math.floor(minute / 60), minute % 60, 0, 0,
      )
    }

    /** The first schedule boundary strictly after the given local instant. */
    function getNextTransition(now) {
      for (let offset = 0; offset <= 8; offset += 1) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
        const windows = SCHEDULE[day.getDay()]
        if (windows === undefined) continue
        for (const [start, end] of windows) {
          const startAt = localBoundary(day, start)
          if (startAt.getTime() > now.getTime()) return { at: startAt, status: 'peak' }
          const endAt = localBoundary(day, end)
          if (endAt.getTime() > now.getTime()) return { at: endAt, status: 'cheap' }
        }
      }
      return null
    }

    function getTariffState(now) {
      const next = getNextTransition(now)
      return {
        status: getStatus(now),
        nextChange: next === null ? null : next.at,
        nextStatus: next === null ? null : next.status,
      }
    }

    function splitDuration(milliseconds) {
      const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000))
      return {
        hours: Math.floor(totalSeconds / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60,
      }
    }

    function formatClock(duration) {
      return `${pad2(duration.hours)}:${pad2(duration.minutes)}:${pad2(duration.seconds)}`
    }

    function formatTime(date) {
      return `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
    }

    /** Format an east-positive UTC offset in minutes, for example 180 -> UTC+03:00. */
    function formatOffsetMinutes(offsetMinutes) {
      const sign = offsetMinutes < 0 ? '-' : '+'
      const absolute = Math.abs(offsetMinutes)
      return `UTC${sign}${pad2(Math.floor(absolute / 60))}:${pad2(absolute % 60)}`
    }

    function formatOffset(date) {
      return formatOffsetMinutes(-date.getTimezoneOffset())
    }

    function detectTimeZone() {
      try {
        const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
        return typeof zone === 'string' ? zone : ''
      } catch {
        return ''
      }
    }

    function fill(text, values) {
      return text.replace(/\{(\w+)\}/g, (match, key) => (
        Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
      ))
    }

    function useNow() {
      const [now, setNow] = useState(() => new Date())
      useEffect(() => {
        let timer
        let stopped = false
        const schedule = () => {
          const delay = Math.max(20, 1000 - (Date.now() % 1000) + 10)
          timer = setTimeout(() => {
            if (stopped) return
            setNow(new Date())
            schedule()
          }, delay)
        }
        schedule()
        return () => {
          stopped = true
          clearTimeout(timer)
        }
      }, [])
      return now
    }

    function CloseIcon() {
      return h('svg', {
        width: 12, height: 12, viewBox: '0 0 12 12', fill: 'none', 'aria-hidden': true,
      },
      h('path', {
        d: 'M2.5 2.5l7 7M9.5 2.5l-7 7',
        stroke: 'currentColor', strokeWidth: 1.4, strokeLinecap: 'round',
      }))
    }

    function ChevronIcon({ open }) {
      return h('svg', {
        width: 10, height: 10, viewBox: '0 0 10 10', fill: 'none', 'aria-hidden': true,
      },
      h('path', {
        d: open ? 'M2.2 6.2L5 3.4l2.8 2.8' : 'M2.2 3.8L5 6.6l2.8-2.8',
        stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
      }))
    }

    function Dot({ kind }) {
      return h('span', { className: `tariff-dot tariff-dot--${kind}`, 'aria-hidden': true })
    }

    const STYLE = `
.dsh-tariff-root {
  --tariff-cheap: var(--dsw-alias-state-success-primary);
  --tariff-peak: var(--dsw-alias-state-error-primary);
  --tariff-color: var(--tariff-cheap);
  position: relative;
  flex: 1 1 auto;
  min-width: 0;
  font-family: inherit;
}
.dsh-tariff-root.is-peak { --tariff-color: var(--tariff-peak); }
.tariff-button {
  appearance: none;
  display: flex;
  align-items: center;
  gap: 7px;
  box-sizing: border-box;
  width: 100%;
  height: 30px;
  margin: 0 0 6px;
  padding: 0 9px;
  border: 1px solid color-mix(in srgb, var(--tariff-color) 24%, var(--dsw-alias-border-l1));
  border-radius: 9px;
  background: color-mix(in srgb, var(--tariff-color) 8%, var(--dsw-alias-bg-layer-1));
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  line-height: 1;
  text-align: left;
  cursor: pointer;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.tariff-button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.tariff-dot {
  flex: none;
  width: 7px;
  height: 7px;
  border-radius: 50%;
}
.tariff-dot--cheap { background: var(--tariff-cheap); }
.tariff-dot--peak { background: var(--tariff-peak); }
.tariff-label {
  min-width: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tariff-countdown {
  flex: none;
  margin-left: auto;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.02em;
  white-space: nowrap;
}
.tariff-countdown-target { font-weight: 400; }
.tariff-chevron {
  flex: none;
  display: inline-flex;
  color: var(--dsw-alias-label-secondary);
}
.tariff-rail-value { display: none; }
.dsh-tariff-root.is-rail { flex: none; }
.is-rail .tariff-button {
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  width: 36px;
  height: 36px;
  margin: 0;
  padding: 0;
  border-radius: 12px;
}
.is-rail .tariff-dot { width: 5px; height: 5px; }
.is-rail .tariff-label,
.is-rail .tariff-countdown,
.is-rail .tariff-chevron { display: none; }
.is-rail .tariff-rail-value {
  display: block;
  color: var(--dsw-alias-label-primary);
  font-size: 10px;
  font-weight: 600;
  line-height: 1;
}
.tariff-panel {
  position: fixed;
  z-index: 1000;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  overflow-y: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 16px;
  background: var(--dsw-alias-bg-layer-2);
  --dsw-elevation-stroke-color: var(--dsw-alias-border-l2);
  box-shadow: var(--dsw-elevation-panel);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 13px;
  line-height: 1.45;
  outline: none;
}
.tariff-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex: none;
}
.tariff-panel-title {
  min-width: 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 20px;
}
.tariff-panel-version {
  margin-left: 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}
.tariff-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
.tariff-close:hover { background: color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.tariff-close:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: -2px;
}
.tariff-current {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  flex: none;
}
.tariff-eyebrow {
  margin-bottom: 2px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-state {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--dsw-alias-label-primary);
  font-size: 19px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.01em;
  white-space: nowrap;
}
.tariff-state .tariff-dot { width: 8px; height: 8px; }
.tariff-clock { flex: none; text-align: right; }
.tariff-clock-time {
  font-size: 13px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tariff-clock-zone {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tariff-divider {
  flex: none;
  height: 1px;
  margin: 0;
  border: 0;
  background: var(--dsw-alias-border-l1);
}
.tariff-countdown-block { flex: none; }
.tariff-until {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-until::before {
  content: '';
  display: inline-block;
  width: 5px;
  height: 5px;
  margin-right: 6px;
  border-radius: 50%;
  background: var(--tariff-next-color, var(--tariff-color));
  vertical-align: middle;
}
.tariff-countdown-block.next-peak { --tariff-next-color: var(--tariff-peak); }
.tariff-countdown-block.next-cheap { --tariff-next-color: var(--tariff-cheap); }
.tariff-timer {
  margin-top: 2px;
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tariff-next {
  margin-top: 1px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-schedule {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: none;
}
.tariff-section-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 1px;
}
.tariff-section-title {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  line-height: 16px;
  text-transform: uppercase;
}
.tariff-section-meta {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}
.tariff-row {
  display: flex;
  flex-direction: column;
  gap: 1px;
}
.tariff-row-main {
  display: flex;
  align-items: center;
  gap: 8px;
}
.tariff-row-label {
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
}
.tariff-row-rate {
  margin-left: auto;
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
  white-space: nowrap;
}
.tariff-row-sub,
.tariff-schedule-note {
  padding-left: 15px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-row-sub { font-variant-numeric: tabular-nums; }
.tariff-meta {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: none;
}
.tariff-meta-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-meta-value {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
  overflow-wrap: anywhere;
}
.tariff-meta-note,
.tariff-footnote {
  color: var(--dsw-alias-label-secondary);
  font-size: 10.5px;
  line-height: 15px;
}
.tariff-footnote { flex: none; }
@media (hover: hover) {
  .tariff-button:hover {
    border-color: color-mix(in srgb, var(--tariff-color) 42%, var(--dsw-alias-border-l1));
    background: color-mix(in srgb, var(--tariff-color) 13%, var(--dsw-alias-bg-layer-1));
  }
}
@media (prefers-reduced-motion: reduce) {
  .tariff-button { transition: none; }
}
`

    function TariffIndicator({ wide = true, t, useDocumentViewport }) {
      const now = useNow()
      const state = getTariffState(now)
      const isPeak = state.status === 'peak'
      const nextIsPeak = state.nextStatus === 'peak'
      const duration = splitDuration(state.nextChange === null ? 0 : state.nextChange.getTime() - now.getTime())
      const durationText = t('duration.hms', {
        hours: duration.hours,
        minutes: pad2(duration.minutes),
        seconds: pad2(duration.seconds),
      })
      const clockText = formatClock(duration)
      const offsetText = formatOffset(now)
      const zone = detectTimeZone()
      const timezoneText = zone === '' ? offsetText : `${offsetText} · ${zone}`
      const nextTime = state.nextChange === null ? '' : formatTime(state.nextChange)
      const nextDay = state.nextChange === null ? '' : t(`weekday.${state.nextChange.getDay()}`)
      const label = t(isPeak ? 'strip.peak' : 'strip.cheap')
      const ariaLabel = t(isPeak ? 'button.ariaPeak' : 'button.ariaCheap', { duration: durationText })

      const [open, setOpen] = useState(false)
      const [anchor, setAnchor] = useState(null)
      const rootRef = useRef(null)
      const triggerRef = useRef(null)
      const closeRef = useRef(null)
      const panelId = useId()
      const viewport = useDocumentViewport()

      const closePanel = useCallback(() => {
        setOpen(false)
        setTimeout(() => { triggerRef.current?.focus() }, 0)
      }, [])

      useLayoutEffect(() => {
        if (!open || viewport.width <= 0 || viewport.height <= 0) return undefined
        const update = () => {
          const rect = rootRef.current?.getBoundingClientRect()
          if (rect === undefined || rect.width === 0 || rect.height === 0) return
          const margin = 8
          const gap = 8
          const width = Math.min(320, viewport.width - margin * 2)
          let left = Math.max(margin, Math.min(rect.left, viewport.width - width - margin))
          const spaceAbove = rect.top - gap - margin
          const spaceBelow = viewport.height - rect.bottom - gap - margin
          if (spaceAbove >= 280 || spaceAbove >= spaceBelow) {
            setAnchor({
              left,
              bottom: Math.max(margin, viewport.height - rect.top + gap),
              width,
              maxHeight: Math.max(100, spaceAbove),
            })
          } else {
            setAnchor({
              left,
              top: Math.max(margin, rect.bottom + gap),
              width,
              maxHeight: Math.max(100, spaceBelow),
            })
          }
        }
        update()
        window.addEventListener('resize', update)
        return () => { window.removeEventListener('resize', update) }
      }, [open, viewport])

      useEffect(() => {
        if (!open) return undefined
        const timer = setTimeout(() => { closeRef.current?.focus() }, 0)
        return () => { clearTimeout(timer) }
      }, [open])

      useEffect(() => {
        if (!wide) setOpen(false)
      }, [wide])

      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const root = rootRef.current
          const target = event.target
          if (root !== null && target !== null && typeof target === 'object' && target instanceof Node && root.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key !== 'Escape') return
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          triggerRef.current?.focus()
        }
        document.addEventListener('pointerdown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('pointerdown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown, true)
        }
      }, [open])

      const pendingStatus = nextIsPeak ? 'peak' : 'cheap'
      const panel = open && anchor !== null
        ? h('section', {
          className: 'tariff-panel',
          id: panelId,
          role: 'dialog',
          'aria-modal': 'false',
          'aria-label': t('panel.title'),
          style: anchor,
        },
        h('div', { className: 'tariff-panel-head' },
          h('div', { className: 'tariff-panel-title' },
            t('panel.title'),
            h('span', { className: 'tariff-panel-version' }, `v${VERSION}`),
          ),
          h('button', {
            ref: closeRef,
            type: 'button',
            className: 'tariff-close',
            'aria-label': t('close'),
            onClick: closePanel,
          }, h(CloseIcon)),
        ),
        h('div', { className: 'tariff-current' },
          h('div', null,
            h('div', { className: 'tariff-eyebrow' }, t('status.current')),
            h('div', { className: 'tariff-state' },
              h(Dot, { kind: state.status }),
              h('span', null, label),
            ),
          ),
          h('div', { className: 'tariff-clock', 'aria-label': t('panel.localTime') },
            h('div', { className: 'tariff-clock-time' }, `${pad2(now.getHours())}:${pad2(now.getMinutes())}:${pad2(now.getSeconds())}`),
            h('div', { className: 'tariff-clock-zone' }, offsetText),
          ),
        ),
        h('hr', { className: 'tariff-divider' }),
        h('div', { className: `tariff-countdown-block next-${pendingStatus}` },
          h('div', { className: 'tariff-until' }, t(nextIsPeak ? 'until.peak' : 'until.cheap')),
          h('div', { className: 'tariff-timer', role: 'timer' }, durationText),
          h('div', { className: 'tariff-next' }, t(nextIsPeak ? 'next.peak' : 'next.cheap', { day: nextDay, time: nextTime })),
        ),
        h('hr', { className: 'tariff-divider' }),
        h('div', { className: 'tariff-schedule' },
          h('div', { className: 'tariff-section-head' },
            h('span', { className: 'tariff-section-title' }, t('schedule.title')),
            h('span', { className: 'tariff-section-meta' }, t('schedule.local')),
          ),
          h('div', { className: 'tariff-row' },
            h('div', { className: 'tariff-row-main' },
              h(Dot, { kind: 'peak' }),
              h('span', { className: 'tariff-row-label' }, t('schedule.weekdays')),
              h('span', { className: 'tariff-row-rate' }, t('schedule.peak')),
            ),
            h('div', { className: 'tariff-row-sub' }, t('schedule.weekdays.periods')),
          ),
          h('div', { className: 'tariff-row' },
            h('div', { className: 'tariff-row-main' },
              h(Dot, { kind: 'cheap' }),
              h('span', { className: 'tariff-row-label' }, t('schedule.weekend')),
              h('span', { className: 'tariff-row-rate' }, t('schedule.cheap')),
            ),
            h('div', { className: 'tariff-row-sub' }, t('schedule.weekend.periods')),
          ),
          h('div', { className: 'tariff-schedule-note' }, t('schedule.weekdaysOutside')),
        ),
        h('div', { className: 'tariff-meta' },
          h('div', { className: 'tariff-meta-row' },
            h('span', null, t('timezone.title')),
            h('span', { className: 'tariff-meta-value' }, timezoneText),
          ),
          h('div', { className: 'tariff-meta-note' }, t('timezone.auto')),
        ),
        h('div', { className: 'tariff-footnote' }, t('note.multiplier')),
      )
        : null

      return h('div', {
        ref: rootRef,
        className: `dsh-tariff-root is-${state.status}${wide ? '' : ' is-rail'}`,
      },
      h('style', null, STYLE),
      panel,
      h('button', {
        ref: triggerRef,
        type: 'button',
        className: 'tariff-button',
        'aria-label': ariaLabel,
        'aria-haspopup': 'dialog',
        'aria-expanded': open,
        'aria-controls': open ? panelId : undefined,
        onClick: () => { setOpen(value => !value) },
      },
      h(Dot, { kind: state.status }),
      h('span', { className: 'tariff-label' }, label),
      h('span', { className: 'tariff-rail-value', 'aria-hidden': true }, `×${RATES[state.status]}`),
      h('span', { className: 'tariff-countdown', 'aria-hidden': true },
        h('span', { className: 'tariff-countdown-target' }, t(nextIsPeak ? 'strip.untilPeak' : 'strip.untilCheap')),
        ' ',
        clockText,
      ),
      h('span', { className: 'tariff-chevron' }, h(ChevronIcon, { open })),
      ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      __test: {
        VERSION,
        RATES,
        SCHEDULE,
        DICTIONARIES,
        getStatus,
        getNextTransition,
        getTariffState,
        splitDuration,
        formatClock,
        formatTime,
        formatOffsetMinutes,
        formatOffset,
        detectTimeZone,
        fill,
      },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'deepseek-tariff: dictionaries')
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'deepseek-tariff',
          order: 20,
          locale: NS,
        }, TariffIndicator))
      },
    }
  },
})
