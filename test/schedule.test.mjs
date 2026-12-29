import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

const source = await readFile(new URL('../client.js', import.meta.url), 'utf8')
let plugin

const ReactStub = {
  createElement() { return null },
  useCallback() {},
  useEffect() {},
  useId() {},
  useLayoutEffect() {},
  useRef() {},
  useState() {},
}

vm.runInNewContext(source, {
  window: {
    __ModuleLoader__: {
      load(definition) {
        plugin = definition.factory((id) => {
          if (id === 'react') return ReactStub
          throw new Error(`unexpected client dependency: ${id}`)
        })
      },
    },
  },
  Date,
  Intl,
  Math,
  Object,
  Array,
  Number,
  String,
  Boolean,
  Set,
  Map,
  Error,
  TypeError,
  setTimeout,
  clearTimeout,
}, { filename: 'client.js' })

const api = plugin.__test
const localDate = (year, month, day, hours, minutes, seconds = 0) => (
  new Date(year, month, day, hours, minutes, seconds, 0)
)

test('weekday windows are peak and weekends are cheap', () => {
  // 2026-01-05 is Monday; 2026-01-03 and 2026-01-04 are Saturday and Sunday.
  assert.equal(api.getStatus(localDate(2026, 0, 5, 3, 59)), 'cheap')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 4, 0)), 'peak')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 6, 59)), 'peak')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 7, 0)), 'cheap')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 8, 59)), 'cheap')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 9, 0)), 'peak')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 12, 59)), 'peak')
  assert.equal(api.getStatus(localDate(2026, 0, 5, 13, 0)), 'cheap')
  for (const hour of [0, 4, 6, 9, 12, 23]) {
    assert.equal(api.getStatus(localDate(2026, 0, 3, hour, 30)), 'cheap')
    assert.equal(api.getStatus(localDate(2026, 0, 4, hour, 30)), 'cheap')
  }
})

test('next transition points at the end of the current window', () => {
  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 3, 30)).at.getTime(), localDate(2026, 0, 5, 4, 0).getTime())
  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 3, 30)).status, 'peak')

  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 5, 0)).at.getTime(), localDate(2026, 0, 5, 7, 0).getTime())
  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 5, 0)).status, 'cheap')

  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 7, 30)).at.getTime(), localDate(2026, 0, 5, 9, 0).getTime())
  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 7, 30)).status, 'peak')

  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 12, 59)).at.getTime(), localDate(2026, 0, 5, 13, 0).getTime())
  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 12, 59)).status, 'cheap')

  // Exactly on a boundary the new window is already active and the next boundary is its end.
  assert.equal(api.getStatus(localDate(2026, 0, 5, 4, 0)), 'peak')
  assert.equal(api.getNextTransition(localDate(2026, 0, 5, 4, 0)).at.getTime(), localDate(2026, 0, 5, 7, 0).getTime())
})

test('Friday evening, weekends and late Sunday wait for Monday 04:00', () => {
  // 2026-01-02 is Friday, 2026-01-05 is Monday.
  const friday = localDate(2026, 0, 2, 13, 0)
  const next = api.getNextTransition(friday)
  assert.equal(next.at.getTime(), localDate(2026, 0, 5, 4, 0).getTime())
  assert.equal(next.status, 'peak')
  assert.equal(next.at.getTime() - friday.getTime(), 63 * 60 * 60 * 1000)

  const saturday = api.getNextTransition(localDate(2026, 0, 3, 12, 0))
  assert.equal(saturday.at.getTime(), localDate(2026, 0, 5, 4, 0).getTime())
  assert.equal(saturday.status, 'peak')

  const sunday = api.getNextTransition(localDate(2026, 0, 4, 23, 59))
  assert.equal(sunday.at.getTime(), localDate(2026, 0, 5, 4, 0).getTime())
  assert.equal(sunday.at.getTime() - localDate(2026, 0, 4, 23, 59).getTime(), 4 * 60 * 60 * 1000 + 60 * 1000)
})

test('official Chinese holiday ranges for 2026 and 2027 are loaded', () => {
  assert.equal(api.CHINA_HOLIDAY_RANGES.length, 14)
  assert.equal(api.CHINA_HOLIDAYS.size, 62)
  assert.equal(api.CHINA_HOLIDAY_BOUNDARIES.length, 28)
})

test('Chinese public holidays are cheap all day in Beijing time', () => {
  // Beijing midnight (UTC+8) is 16:00 UTC on the previous calendar day.
  assert.equal(api.isChinaHoliday(new Date('2026-12-31T15:59:59Z')), false)
  assert.equal(api.isChinaHoliday(new Date('2026-12-31T16:00:00Z')), true)
  assert.equal(api.isChinaHoliday(new Date('2027-01-03T15:59:59Z')), true)
  assert.equal(api.isChinaHoliday(new Date('2027-01-03T16:00:00Z')), false)

  // 2027 Spring Festival is Feb 5-13. Feb 10 is a Wednesday inside the holiday.
  // This local morning falls inside the normal 04:00-07:00 peak window.
  assert.equal(api.getStatus(localDate(2027, 1, 10, 5, 0)), 'cheap')
  // The same Wednesday one week later is a normal peak morning.
  assert.equal(api.getStatus(localDate(2027, 1, 17, 5, 0)), 'peak')
})

test('countdown skips peak windows suppressed by a Chinese holiday', () => {
  const holidayMidday = localDate(2027, 1, 10, 12, 0)
  const state = api.getTariffState(holidayMidday)
  assert.equal(state.status, 'cheap')
  assert.equal(state.nextStatus, 'peak')
  assert.ok(state.nextChange instanceof Date)
  // The holiday ends at 2027-02-13 24:00 Beijing time.
  assert.ok(state.nextChange.getTime() > Date.parse('2027-02-13T16:00:00Z'))
})

test('every boundary across a sample week alternates the tariff', () => {
  const start = localDate(2026, 0, 5, 0, 0)
  for (let step = 0; step < 7 * 24 * 4; step += 1) {
    const now = new Date(start.getTime() + step * 15 * 60 * 1000)
    const state = api.getTariffState(now)
    assert.notEqual(state.nextStatus, state.status)
    assert.ok(state.nextChange instanceof Date)
    assert.ok(state.nextChange.getTime() > now.getTime())
  }
})

test('the strip keeps hours and minutes while the card countdown keeps seconds', () => {
  const duration = api.splitDuration(4 * 60 * 60 * 1000 + 8 * 60 * 1000 + 32 * 1000)
  assert.deepEqual({ ...duration }, { hours: 4, minutes: 8, seconds: 32 })
  assert.equal(api.formatClock(duration), '04:08')
  assert.equal(api.formatClock(api.splitDuration(63 * 60 * 60 * 1000)), '63:00')
  assert.equal(api.formatClock(api.splitDuration(999)), '00:00')
  assert.equal(api.fill(api.DICTIONARIES.ru['duration.hms'], { hours: 4, minutes: '08', seconds: '32' }), '4 ч 08 мин 32 с')
  assert.equal(api.fill(api.DICTIONARIES.en['duration.hms'], { hours: 4, minutes: '08', seconds: '32' }), '4 h 08 min 32 s')
})

test('offset labels and local time formatting', () => {
  assert.equal(api.formatOffsetMinutes(180), 'UTC+03:00')
  assert.equal(api.formatOffsetMinutes(-300), 'UTC-05:00')
  assert.equal(api.formatOffsetMinutes(330), 'UTC+05:30')
  assert.equal(api.formatOffsetMinutes(0), 'UTC+00:00')
  assert.equal(api.formatTime(localDate(2026, 0, 5, 4, 5)), '04:05')
  assert.equal(api.formatOffset(new Date()), api.formatOffsetMinutes(-new Date().getTimezoneOffset()))
  assert.equal(typeof api.detectTimeZone(), 'string')
})

test('user-facing multipliers match the requested tariff', () => {
  assert.equal(api.RATES.cheap, 1)
  assert.equal(api.RATES.peak, 2)
  assert.equal(api.DICTIONARIES.ru['strip.cheap'], 'Дёшево ×1')
  assert.equal(api.DICTIONARIES.ru['strip.peak'], 'Дорого ×2')
  assert.equal(api.DICTIONARIES.ru['strip.untilPeak'], 'до ×2')
  assert.equal(api.DICTIONARIES.ru['strip.untilCheap'], 'до ×1')
})

test('balance combines normal and bonus wallets per currency', () => {
  const ready = {
    status: 'ready',
    value: [
      { currency: 'USD', balance: '0.00' },
      { currency: 'CNY', balance: '2.50' },
    ],
    bonusWallets: [
      { currency: 'CNY', balance: '12.57' },
      { currency: 'USD', balance: '0.00' },
    ],
  }
  assert.equal(api.formatBalanceValue(ready), '$0.00 + ¥15.07')
  assert.equal(api.formatBalanceValue({
    status: 'ready',
    value: [],
    bonusWallets: [{ currency: 'USD', balance: '1.239' }],
  }), '$1.23')
  assert.equal(api.formatBalanceValue({
    status: 'ready',
    value: [{ currency: 'CNY', balance: '0.004' }],
    bonusWallets: [],
  }), '<¥0.01')
  assert.equal(api.formatBalanceValue(null), '—')
  assert.equal(api.formatBalanceValue({ status: 'failed' }), '—')
})

test('Russian and English dictionaries cover the same keys and placeholders', () => {
  const ru = api.DICTIONARIES.ru
  const en = api.DICTIONARIES.en
  assert.deepEqual(Object.keys(ru).sort(), Object.keys(en).sort())
  const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
  for (const key of Object.keys(ru)) {
    assert.deepEqual(placeholders(ru[key]), placeholders(en[key]), `placeholders differ for ${key}`)
  }
})
