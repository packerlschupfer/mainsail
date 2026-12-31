import { beforeEach, describe, expect, it, vi } from 'vitest'
import Vue from 'vue'
import Vuex, { Store } from 'vuex'
import { actions } from '@/store/server/actions'
import { mutations } from '@/store/server/mutations'
import { isKlippyStatsBreak, KlippyStatsPoint } from '@/store/server/klippyStats'

vi.mock('@/plugins/i18n', () => ({ default: { t: (key: string) => key } }))
vi.mock('@/plugins/router', () => ({ default: {} }))

Vue.use(Vuex)

// fork: guards the wiring of klippyStats.ts into the server store. An upstream refactoring of the proc_stats
// actions drops klippy_stats without any conflict or error: the chart is seeded once and then freezes.
const sample = (time: number) => ({ time, cpu_usage: 5, memory: 113712, mem_units: 'kB' })
let klippyStats: unknown

function createStore(): Store<unknown> {
    return new Vuex.Store({
        modules: {
            server: {
                namespaced: true,
                state: () => ({ klippy_stats_history: [], throttled_state: { bits: 0, flags: [] } }),
                actions,
                mutations,
            } as never,
        },
    })
}
const history = (store: Store<unknown>) =>
    (store.state as { server: { klippy_stats_history: KlippyStatsPoint[] } }).server.klippy_stats_history

describe('klippy stats in the server store', () => {
    beforeEach(() => {
        klippyStats = [sample(100), sample(101)]
        Vue.$socket = {
            request: vi.fn(async () => ({
                klippy_stats: klippyStats,
                moonraker_stats: [],
                throttled_state: null,
                cpu_temp: 40,
                network: {},
                system_cpu_usage: {},
                system_uptime: 1,
            })),
        } as never
    })

    it('seeds the history on init', async () => {
        const store = createStore()
        await store.dispatch('server/initProcStats')
        expect(history(store).map((p) => p.time)).toEqual([100, 101])
    })

    it('appends live samples and turns a null tick into one gap', async () => {
        const store = createStore()
        await store.dispatch('server/initProcStats')
        await store.dispatch('server/notifyProcStatUpdate', { klippy_stats: sample(102) })
        await store.dispatch('server/notifyProcStatUpdate', { klippy_stats: null })
        await store.dispatch('server/notifyProcStatUpdate', { klippy_stats: null })
        await store.dispatch('server/notifyProcStatUpdate', { klippy_stats: sample(110) })
        expect(history(store).map((p) => (isKlippyStatsBreak(p) ? 'gap' : p.time))).toEqual([100, 101, 102, 'gap', 110])
    })

    it('ignores a Moonraker without klippy_stats', async () => {
        klippyStats = undefined
        const store = createStore()
        await store.dispatch('server/initProcStats')
        await store.dispatch('server/notifyProcStatUpdate', { cpu_temp: 41 })
        expect(history(store)).toEqual([])
    })
})
