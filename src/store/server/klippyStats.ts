// klippy process CPU/RSS history from Moonraker's `klippy_stats` (machine.proc_stats GET + notify_proc_stat_update).
//
// A klippy outage MUST render as a gap, never as 0 (0 would read as "idle"), and the two sources signal it differently:
//  - GET history never contains nulls: Moonraker appends nothing while klippy is down, so an outage is only visible as
//    a jump in `time` between consecutive samples (normally ~1 s apart).
//  - the notification sends `klippy_stats: null` on any tick without a sample (disconnected, PID unknown, and the
//    first tick after a reconnect, because a fresh process has no CPU baseline yet).
// Both are normalised into an explicit break point (cpu & memory null) that the chart draws as a gap.

export const KLIPPY_STATS_GAP_SECONDS = 2.5
export const KLIPPY_STATS_MAX_POINTS = 900 // ~15 min at 1 Hz

export interface KlippyStatsRaw {
    time: number
    cpu_usage: number | null
    memory: number | null
    mem_units: string | null
}

export interface KlippyStatsPoint {
    time: number // moonraker host epoch, seconds
    cpu: number | null // % of one core
    memory: number | null // VmRSS, kB
}

export const isKlippyStatsBreak = (p: KlippyStatsPoint) => p.cpu === null && p.memory === null

function breakAfter(last: KlippyStatsPoint): KlippyStatsPoint {
    // place the break just after the last real sample; it carries no value, it only splits the line
    return Object.freeze({ time: last.time + 0.001, cpu: null, memory: null })
}

function trim(history: KlippyStatsPoint[]): KlippyStatsPoint[] {
    return history.length > KLIPPY_STATS_MAX_POINTS ? history.slice(-KLIPPY_STATS_MAX_POINTS) : history
}

export function appendKlippyStat(
    history: KlippyStatsPoint[] = [],
    raw: KlippyStatsRaw | null | undefined
): KlippyStatsPoint[] {
    const last = history.length ? history[history.length - 1] : null

    if (raw === null || raw === undefined || typeof raw.time !== 'number') {
        if (!last || isKlippyStatsBreak(last)) return history
        return trim([...history, breakAfter(last)])
    }

    if (last && raw.time <= last.time) return history // duplicate / overlap with an already-seen sample

    const point: KlippyStatsPoint = Object.freeze({
        time: raw.time,
        cpu: typeof raw.cpu_usage === 'number' ? raw.cpu_usage : null,
        // memory can be null on its own (VmRSS unreadable) -> gap in the memory line only
        memory: typeof raw.memory === 'number' ? raw.memory : null,
    })

    const next = [...history]
    if (last && !isKlippyStatsBreak(last) && raw.time - last.time > KLIPPY_STATS_GAP_SECONDS) {
        next.push(breakAfter(last))
    }
    next.push(point)

    return trim(next)
}

// Seed from the GET array, then keep any live points that arrived before the GET answered.
// Runs inside server/init, where a throw aborts the whole app start, so it must tolerate missing input.
export function seedKlippyStats(
    current: KlippyStatsPoint[] | null | undefined,
    raws: KlippyStatsRaw[] | null | undefined
): KlippyStatsPoint[] {
    let history: KlippyStatsPoint[] = []
    for (const raw of raws ?? []) history = appendKlippyStat(history, raw)
    for (const p of current ?? []) {
        if (isKlippyStatsBreak(p)) history = appendKlippyStat(history, null)
        else history = appendKlippyStat(history, { time: p.time, cpu_usage: p.cpu, memory: p.memory, mem_units: 'kB' })
    }
    return history
}
