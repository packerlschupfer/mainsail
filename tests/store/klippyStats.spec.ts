import { describe, expect, it } from 'vitest'
import { appendKlippyStat, isKlippyStatsBreak, seedKlippyStats, KlippyStatsRaw } from '@/store/server/klippyStats'

const s = (time: number, cpu = 5, memory: number | null = 113712): KlippyStatsRaw => ({
    time,
    cpu_usage: cpu,
    memory,
    mem_units: memory === null ? null : 'kB',
})

describe('klippy stats history', () => {
    it('GET seed: contiguous ~1s samples have no gap', () => {
        const h = seedKlippyStats([], [s(100), s(101), s(102.1)])
        expect(h.some(isKlippyStatsBreak)).toBe(false)
        expect(h).toHaveLength(3)
    })

    it('GET seed: an outage (time jump > 2.5s) becomes a break, never a 0', () => {
        const h = seedKlippyStats([], [s(100), s(101), s(130), s(131)])
        expect(h.map((p) => (isKlippyStatsBreak(p) ? 'gap' : p.time))).toEqual([100, 101, 'gap', 130, 131])
        expect(h.some((p) => p.cpu === 0 || p.memory === 0)).toBe(false)
    })

    it('notification null inserts exactly one break, repeated nulls do not stack', () => {
        let h = seedKlippyStats([], [s(100)])
        h = appendKlippyStat(h, null)
        h = appendKlippyStat(h, null)
        h = appendKlippyStat(h, null)
        expect(h.filter(isKlippyStatsBreak)).toHaveLength(1)
        // reconnect sample far later: already broken, no second break
        h = appendKlippyStat(h, s(140))
        expect(h.filter(isKlippyStatsBreak)).toHaveLength(1)
        expect(h[h.length - 1].time).toBe(140)
    })

    it('null before any data is a no-op', () => {
        expect(appendKlippyStat([], null)).toEqual([])
    })

    it('memory null alone keeps cpu, gaps only memory', () => {
        const h = appendKlippyStat([], s(100, 7, null))
        expect(h[0]).toEqual({ time: 100, cpu: 7, memory: null })
        expect(isKlippyStatsBreak(h[0])).toBe(false)
    })

    it('duplicates/overlap are skipped and live points survive a late seed', () => {
        let live = appendKlippyStat([], s(105))
        live = appendKlippyStat(live, s(105))
        expect(live).toHaveLength(1)
        const h = seedKlippyStats(live, [s(103), s(104), s(105)])
        expect(h.map((p) => p.time)).toEqual([103, 104, 105])
    })

    it('tolerates a missing history (a throw here would abort the app init)', () => {
        expect(seedKlippyStats(undefined, undefined)).toEqual([])
        expect(seedKlippyStats(undefined, [s(100)])).toHaveLength(1)
    })

    it('caps history length', () => {
        let h = seedKlippyStats([], [])
        for (let i = 0; i < 1000; i++) h = appendKlippyStat(h, s(i))
        expect(h).toHaveLength(900)
        expect(h[h.length - 1].time).toBe(999)
    })
})
