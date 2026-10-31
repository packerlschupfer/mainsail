<template>
    <div>
        <v-row class="py-0 pr-4">
            <v-col class="pl-6">
                <strong>Klippy</strong>
                <small class="ml-2">({{ $t('Machine.SystemPanel.KlippyProcess') }})</small>
                <br />
                <div class="text-body-2">
                    <template v-if="current">
                        <span class="text-no-wrap">
                            {{ $t('Machine.SystemPanel.Values.KlippyCpu', { cpu: cpuFormat }) }},
                        </span>
                        <span class="text-no-wrap">
                            {{ $t('Machine.SystemPanel.Values.KlippyRss', { memory: memoryFormat }) }}
                        </span>
                    </template>
                    <span v-else class="text--disabled">{{ $t('Machine.SystemPanel.KlippyNoSample') }}</span>
                </div>
                <e-chart
                    :option="chartOptions"
                    :init-options="{ renderer: 'svg' }"
                    :autoresize="true"
                    style="height: 140px; width: 100%"
                    class="mt-1" />
            </v-col>
        </v-row>
    </div>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '@/components/mixins/base'
import ThemeMixin from '@/components/mixins/theme'
import type { ECBasicOption } from 'echarts/types/dist/shared.d'
import { isKlippyStatsBreak, KlippyStatsPoint } from '@/store/server/klippyStats'

// Klippy process CPU / RSS over the last ~15 min. Outages are explicit break points in the store and are drawn as
// gaps (connectNulls: false) — never as 0, which would misreport a klippy restart as an idle period.
@Component
export default class SystemPanelKlippy extends Mixins(BaseMixin, ThemeMixin) {
    get history(): KlippyStatsPoint[] {
        return this.$store.state.server.klippy_stats_history ?? []
    }

    get current(): KlippyStatsPoint | null {
        const last = this.history.length ? this.history[this.history.length - 1] : null
        return last && !isKlippyStatsBreak(last) ? last : null
    }

    get cpuFormat(): string {
        return this.current?.cpu === null || this.current?.cpu === undefined ? '--' : `${this.current.cpu.toFixed(1)}%`
    }

    get memoryFormat(): string {
        const kb = this.current?.memory
        return kb === null || kb === undefined ? '--' : `${(kb / 1024).toFixed(1)} MB`
    }

    // '-' is echarts' "no value" -> the line breaks there
    get cpuData() {
        return this.history.map((p) => [p.time * 1000, p.cpu ?? '-'])
    }

    get memoryData() {
        return this.history.map((p) => [p.time * 1000, p.memory === null ? '-' : Math.round(p.memory / 102.4) / 10])
    }

    get chartOptions(): ECBasicOption {
        const axisCommon = {
            type: 'value',
            min: 0,
            nameGap: 5,
            nameTextStyle: { color: this.fgColorMid },
            axisLabel: { color: this.fgColorMid, margin: 4 },
            axisLine: { show: true, lineStyle: { color: this.fgColorLow } },
        }

        return {
            animation: false,
            grid: { top: 22, right: 38, bottom: 22, left: 42 },
            tooltip: {
                animation: false,
                trigger: 'axis',
                confine: true,
                backgroundColor: this.bgColor(1),
                borderWidth: 0,
                textStyle: { color: this.fgColorHi },
                valueFormatter: (v: unknown) => (typeof v === 'number' ? v.toFixed(1) : '--'),
            },
            xAxis: {
                type: 'time',
                splitNumber: 4,
                // labels are HH:MM, so sub-minute ticks would print the same label twice
                minInterval: 60 * 1000,
                splitLine: { show: true, lineStyle: { color: this.fgColorFaint } },
                axisLabel: {
                    color: this.fgColorLow,
                    formatter: (value: number) =>
                        new Date(value).toLocaleTimeString(this.browserLocale, { hour: '2-digit', minute: '2-digit' }),
                },
            },
            yAxis: [
                {
                    ...axisCommon,
                    name: 'RSS [MB]',
                    nameTextStyle: { color: this.fgColorMid, align: 'left' },
                    // tight range around the data (10 MB steps) so a leak / restart step is visible,
                    // instead of echarts' auto range that flattened the line (40-180 MB for ~111 MB)
                    min: (value: { min: number }) => Math.max(0, Math.floor((value.min - 2) / 10) * 10),
                    max: (value: { max: number }) => Math.ceil((value.max + 2) / 10) * 10,
                    minInterval: 1,
                    splitNumber: 3,
                    splitLine: { lineStyle: { color: this.fgColorFaint } },
                },
                {
                    ...axisCommon,
                    name: 'CPU [%]',
                    nameTextStyle: { color: this.fgColorMid, align: 'right' },
                    max: (value: { max: number }) => Math.max(10, Math.ceil(value.max / 10) * 10),
                    splitLine: { show: false },
                },
            ],
            series: [
                {
                    name: 'RSS [MB]',
                    type: 'line',
                    yAxisIndex: 0,
                    showSymbol: false,
                    connectNulls: false,
                    lineStyle: { width: 1.5 },
                    color: '#2196f3',
                    data: this.memoryData,
                },
                {
                    name: 'CPU [%]',
                    type: 'line',
                    yAxisIndex: 1,
                    showSymbol: false,
                    connectNulls: false,
                    lineStyle: { width: 1 },
                    color: '#ff9800',
                    data: this.cpuData,
                },
            ],
        }
    }
}
</script>
