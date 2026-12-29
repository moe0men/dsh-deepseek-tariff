/**
 * Sidebar-foot tariff indicator. Shows the current DeepSeek traffic multiplier
 * and opens a compact local-time schedule card with the account balance.
 * Schedule data is local; balance is read only through DSH's sanitized account
 * Remote while the card is open, and this plugin stores no credentials.
 */
window.__ModuleLoader__.load({
  id: 'dsh-deepseek-tariff',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } = React

    const NS = 'deepseekTariff'
    const VERSION = '0.8.0'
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
    const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000
    const DAY_MS = 24 * 60 * 60 * 1000
    const TRANSITION_HORIZON_DAYS = 21
    // Official State Council holiday periods, stored as Beijing calendar ranges.
    const CHINA_HOLIDAY_RANGES = Object.freeze([
      Object.freeze(['2026-01-01', '2026-01-03']),
      Object.freeze(['2026-02-15', '2026-02-23']),
      Object.freeze(['2026-04-04', '2026-04-06']),
      Object.freeze(['2026-05-01', '2026-05-05']),
      Object.freeze(['2026-06-19', '2026-06-21']),
      Object.freeze(['2026-09-25', '2026-09-27']),
      Object.freeze(['2026-10-01', '2026-10-07']),
      Object.freeze(['2027-01-01', '2027-01-03']),
      Object.freeze(['2027-02-05', '2027-02-13']),
      Object.freeze(['2027-04-03', '2027-04-05']),
      Object.freeze(['2027-05-01', '2027-05-05']),
      Object.freeze(['2027-06-09', '2027-06-09']),
      Object.freeze(['2027-09-15', '2027-09-15']),
      Object.freeze(['2027-10-01', '2027-10-07']),
    ])

    function utcDateFromKey(key) {
      const [year, month, day] = key.split('-').map(Number)
      return Date.UTC(year, month - 1, day)
    }

    const CHINA_HOLIDAYS = new Set()
    const chinaHolidayBoundaries = new Set()
    for (const [startKey, endKey] of CHINA_HOLIDAY_RANGES) {
      const start = utcDateFromKey(startKey)
      const end = utcDateFromKey(endKey)
      for (let day = start; day <= end; day += DAY_MS) {
        CHINA_HOLIDAYS.add(new Date(day).toISOString().slice(0, 10))
      }
      chinaHolidayBoundaries.add(start - BEIJING_OFFSET_MS)
      chinaHolidayBoundaries.add(end + DAY_MS - BEIJING_OFFSET_MS)
    }
    const CHINA_HOLIDAY_BOUNDARIES = Object.freeze([...chinaHolidayBoundaries].sort((a, b) => a - b))

    const DICTIONARIES = {
      ru: {
        'strip.cheap': 'Дёшево ×1',
        'strip.peak': 'Дорого ×2',
        'until.peak': 'До дорогого времени',
        'until.cheap': 'До дешёвого времени',
        'duration.hms': '{hours} ч {minutes} мин {seconds} с',
        'strip.untilPeak': 'до ×2',
        'strip.untilCheap': 'до ×1',
        'panel.title': 'Тариф DeepSeek',
        'schedule.title': 'Расписание',
        'schedule.weekdays': 'Пн - Пт',
        'schedule.weekdays.periods': '04:00 - 07:00 · 09:00 - 13:00',
        'schedule.weekend': 'Сб - Вс',
        'schedule.weekend.periods': 'весь день',
        'schedule.peak': 'дорого ×2',
        'schedule.cheap': 'дёшево ×1',
        'balance.title': 'Баланс',
        close: 'Закрыть',
        'button.ariaCheap': 'Тариф DeepSeek: сейчас дёшево ×1. До дорогого времени {duration}. Нажмите, чтобы открыть расписание.',
        'button.ariaPeak': 'Тариф DeepSeek: сейчас дорого ×2. До дешёвого времени {duration}. Нажмите, чтобы открыть расписание.',
      },
      en: {
        'strip.cheap': 'Off-peak ×1',
        'strip.peak': 'Peak ×2',
        'until.peak': 'Until peak time',
        'until.cheap': 'Until off-peak time',
        'duration.hms': '{hours} h {minutes} min {seconds} s',
        'strip.untilPeak': 'to ×2',
        'strip.untilCheap': 'to ×1',
        'panel.title': 'DeepSeek tariff',
        'schedule.title': 'Schedule',
        'schedule.weekdays': 'Mon - Fri',
        'schedule.weekdays.periods': '04:00 - 07:00 · 09:00 - 13:00',
        'schedule.weekend': 'Sat - Sun',
        'schedule.weekend.periods': 'all day',
        'schedule.peak': 'peak ×2',
        'schedule.cheap': 'off-peak ×1',
        'balance.title': 'Balance',
        close: 'Close',
        'button.ariaCheap': 'DeepSeek tariff: off-peak ×1 now. Until peak time: {duration}. Press to open the schedule.',
        'button.ariaPeak': 'DeepSeek tariff: peak ×2 now. Until off-peak time: {duration}. Press to open the schedule.',
      },
    }

    const pad2 = value => String(value).padStart(2, '0')

    function chinaDateKey(date) {
      return new Date(date.getTime() + BEIJING_OFFSET_MS).toISOString().slice(0, 10)
    }

    function isChinaHoliday(date) {
      return CHINA_HOLIDAYS.has(chinaDateKey(date))
    }

    /** Tariff for one local wall-clock instant. */
    function getStatus(date) {
      if (isChinaHoliday(date)) return 'cheap'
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

    /** The first instant after now where the effective tariff actually changes. */
    function getNextTransition(now) {
      const nowTime = now.getTime()
      const horizon = nowTime + TRANSITION_HORIZON_DAYS * DAY_MS
      const candidates = []
      for (let offset = 0; offset <= TRANSITION_HORIZON_DAYS; offset += 1) {
        const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
        const windows = SCHEDULE[day.getDay()]
        if (windows === undefined) continue
        for (const [start, end] of windows) {
          candidates.push(localBoundary(day, start), localBoundary(day, end))
        }
      }
      for (const boundary of CHINA_HOLIDAY_BOUNDARIES) {
        if (boundary > nowTime && boundary < horizon) candidates.push(new Date(boundary))
      }
      candidates.sort((a, b) => a - b)
      for (const at of candidates) {
        if (at.getTime() <= nowTime) continue
        const before = getStatus(new Date(at.getTime() - 1))
        const after = getStatus(at)
        if (before !== after) return { at, status: after }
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

    /** Short countdown for the sidebar strip: hours and minutes only. */
    function formatClock(duration) {
      return `${pad2(duration.hours)}:${pad2(duration.minutes)}`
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

    const CURRENCY_SYMBOLS = Object.freeze({ USD: '$', CNY: '¥' })
    const CURRENCY_ORDER = Object.freeze(['USD', 'CNY'])

    function formatMoney(amount, symbol) {
      if (!Number.isFinite(amount)) return null
      if (amount === 0) return `${symbol}0.00`
      if (amount < 0) {
        const absolute = Math.abs(amount)
        return `-${symbol}${absolute < 0.01 ? '0.01' : absolute.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
      }
      if (amount < 0.01) return `<${symbol}0.01`
      const truncated = Math.floor(amount * 100 + 1e-9) / 100
      return `${symbol}${truncated.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    }

    /** Sum normal and bonus wallets per currency for the balance row. */
    function formatBalanceValue(balance) {
      if (balance === null || balance === undefined || balance.status !== 'ready') return '—'
      const totals = new Map()
      const add = (wallet) => {
        if (wallet === null || typeof wallet !== 'object') return
        if (wallet.currency !== 'USD' && wallet.currency !== 'CNY') return
        const amount = Number(wallet.balance)
        if (!Number.isFinite(amount)) return
        totals.set(wallet.currency, (totals.get(wallet.currency) ?? 0) + amount)
      }
      for (const wallet of Array.isArray(balance.value) ? balance.value : []) add(wallet)
      for (const wallet of Array.isArray(balance.bonusWallets) ? balance.bonusWallets : []) {
        if (Number(wallet?.balance) === 0) continue
        add(wallet)
      }
      const parts = CURRENCY_ORDER
        .filter(currency => totals.has(currency))
        .map(currency => formatMoney(totals.get(currency), CURRENCY_SYMBOLS[currency]))
        .filter(part => part !== null)
      return parts.length > 0 ? parts.join(' + ') : '—'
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
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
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
  display: inline-flex;
  align-items: baseline;
  gap: 4px;
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.tariff-countdown-target {
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
.tariff-countdown-time {
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 500;
  line-height: 1;
  letter-spacing: 0.02em;
}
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
.tariff-divider {
  flex: none;
  height: 1px;
  margin: 0;
  border: 0;
  background: var(--dsw-alias-border-l1);
}
.tariff-countdown-block { flex: none; }
.tariff-countdown-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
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
.tariff-schedule {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: none;
}
.tariff-section-head {
  display: flex;
  align-items: baseline;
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
.tariff-row-sub {
  padding-left: 15px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-row-sub { font-variant-numeric: tabular-nums; }
.tariff-balance {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  flex: none;
}
.tariff-balance-label {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  line-height: 16px;
}
.tariff-balance-value {
  min-width: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
  overflow-wrap: anywhere;
}
@media (hover: hover) {
  .tariff-button:hover {
    border-color: var(--dsw-alias-border-l2);
    background: color-mix(in srgb, var(--dsw-alias-label-primary) 5%, var(--dsw-alias-bg-layer-1));
  }
}
@media (prefers-reduced-motion: reduce) {
  .tariff-button { transition: none; }
}
`

    function TariffIndicator({ wide = true, t, useDocumentViewport, loadBalance }) {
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
      const label = t(isPeak ? 'strip.peak' : 'strip.cheap')
      const ariaLabel = t(isPeak ? 'button.ariaPeak' : 'button.ariaCheap', { duration: durationText })

      const [open, setOpen] = useState(false)
      const [anchor, setAnchor] = useState(null)
      const [balanceText, setBalanceText] = useState('…')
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
        if (typeof loadBalance !== 'function') {
          setBalanceText('—')
          return undefined
        }
        let cancelled = false
        const refresh = async () => {
          try {
            const value = await loadBalance()
            if (!cancelled) setBalanceText(formatBalanceValue(value))
          } catch {
            if (!cancelled) setBalanceText(current => (current === '…' ? '—' : current))
          }
        }
        void refresh()
        const timer = setInterval(() => { void refresh() }, 60_000)
        return () => {
          cancelled = true
          clearInterval(timer)
        }
      }, [open, loadBalance])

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
        h('div', { className: `tariff-countdown-block next-${pendingStatus}` },
          h('div', { className: 'tariff-countdown-head' },
            h('div', { className: 'tariff-until' }, t(nextIsPeak ? 'until.peak' : 'until.cheap')),
            h('button', {
              ref: closeRef,
              type: 'button',
              className: 'tariff-close',
              'aria-label': t('close'),
              onClick: closePanel,
            }, h(CloseIcon)),
          ),
          h('div', { className: 'tariff-timer', role: 'timer' }, durationText),
        ),
        h('hr', { className: 'tariff-divider' }),
        h('div', { className: 'tariff-schedule' },
          h('div', { className: 'tariff-section-head' },
            h('span', { className: 'tariff-section-title' }, t('schedule.title')),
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
        ),
        h('hr', { className: 'tariff-divider' }),
        h('div', { className: 'tariff-balance' },
          h('span', { className: 'tariff-balance-label' }, t('balance.title')),
          h('span', { className: 'tariff-balance-value', 'aria-live': 'polite' }, balanceText),
        ),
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
        h('span', { className: 'tariff-countdown-time' }, clockText),
      ),
      h('span', { className: 'tariff-chevron' }, h(ChevronIcon, { open })),
      ),
      )
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote:account', 'accountUi'],
      __test: {
        VERSION,
        RATES,
        SCHEDULE,
        CHINA_HOLIDAY_RANGES,
        CHINA_HOLIDAYS,
        CHINA_HOLIDAY_BOUNDARIES,
        DICTIONARIES,
        chinaDateKey,
        isChinaHoliday,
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
        formatBalanceValue,
      },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTIONARIES), 'deepseek-tariff: dictionaries')
        const loadBalance = async () => {
          const client = ctx.accountUi.clientMetadata(ctx.locale.getSnapshot().active)
          const result = await ctx.remote.account.getBalance(client)
          if (!result.ok) throw new Error('DeepSeek account balance request failed')
          return result.value
        }
        ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
          name: 'sidebar.footer.action',
          id: 'deepseek-tariff',
          order: 20,
          locale: NS,
          inject: () => ({ loadBalance }),
        }, TariffIndicator))
      },
    }
  },
})
