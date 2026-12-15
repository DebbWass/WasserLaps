import { useTranslation } from 'react-i18next'
import { distanceIn } from '../decoder/metrics'
import { usePrefs } from '../prefs/PrefsContext'
import { shortId } from './stats'

/**
 * Numbers, distances and dates as the screens show them, in the chosen language and units
 * (REQ-010, REQ-011). Dates stay the watch's own local time: the saved start has no zone,
 * so it is read as local time and never shifted.
 */
export function useFormat() {
  const { t, i18n } = useTranslation()
  const { prefs, watchNames } = usePrefs()
  const units = prefs.units
  const locale = i18n.language === 'he' ? 'he-IL' : 'en-GB'
  const num = (v: number, digits = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(v)
  const unit = t(`units.${units}`)

  return {
    units,
    num,
    /** "1,240 m" in the chosen units. */
    distance: (metres: number, digits = 0) => `${num(distanceIn(metres, units), digits)} ${unit}`,
    unit,
    per100: t(`units.per100${units}`),
    weekday: (start: string) => new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(new Date(start)),
    date: (start: string) => new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'numeric', year: 'numeric' }).format(new Date(start)),
    time: (start: string) => new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(start)),
    /** A pool length: "20 m", "25 yd", "33.3 m". */
    pool: (metres: number) => {
      const v = distanceIn(metres, units)
      return `${num(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1)} ${unit}`
    },
    /** "9.2019" or "09/2019" from "2019-09". */
    monthShort: (key: string) => new Intl.DateTimeFormat(locale, { month: 'numeric', year: 'numeric' }).format(new Date(`${key}-01T12:00:00`)),
    /** A weight in its unit: "90 kg", "165 lb", "74.8 kg". */
    weight: (value: number, unit: 'kg' | 'lb') => t(`weightUnit.${unit}`, { value: num(value, Number.isInteger(value) ? 0 : 1) }),
    /** The name the owner gave a watch, or its short id. */
    watch: (deviceId: string) => watchNames[deviceId] || t('settings.watchUnnamed', { id: shortId(deviceId) }),
    /** "September 2019" from "2019-09". */
    month: (key: string) => new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(new Date(`${key}-01T12:00:00`)),
  }
}
