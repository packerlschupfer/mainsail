<template>
    <panel
        v-if="showPanel"
        :title="$t('Machine.SystemPanel.SystemLoad')"
        :icon="mdiMemory"
        card-class="machine-systemload-panel"
        :collapsible="true">
        <template #buttons>
            <v-btn text tile class="d-none d-md-flex" @click="dialogDevices = true">
                <v-icon small class="mr-1">{{ mdiUsb }}</v-icon>
                {{ $t('Editor.DeviceDialog') }}
            </v-btn>
        </template>
        <v-card-text class="px-0 py-2">
            <div v-for="(mcu, index) of mcus" :key="mcu.name">
                <v-divider v-if="index" class="my-2" />
                <system-panel-mcu :mcu="mcu" />
            </div>
            <div v-if="hasSystemInfo">
                <v-divider v-if="mcus.length" class="my-2" />
                <system-panel-host />
            </div>
            <div v-if="hasKlippyStats">
                <v-divider v-if="mcus.length || hasSystemInfo" class="my-2" />
                <system-panel-klippy />
            </div>
        </v-card-text>
        <devices-dialog v-model="dialogDevices" />
    </panel>
</template>

<script lang="ts">
import { Component, Mixins } from 'vue-property-decorator'
import BaseMixin from '../../mixins/base'
import Panel from '@/components/ui/Panel.vue'
import { caseInsensitiveSort } from '@/plugins/helpers'
import { mdiCloseThick, mdiMemory, mdiUsb } from '@mdi/js'
import SystemPanelHost from '@/components/panels/Machine/SystemPanelHost.vue'
import SystemPanelMcu from '@/components/panels/Machine/SystemPanelMcu.vue'
import SystemPanelKlippy from '@/components/panels/Machine/SystemPanelKlippy.vue'
@Component({
    components: { SystemPanelMcu, SystemPanelHost, SystemPanelKlippy, Panel },
})
export default class SystemPanel extends Mixins(BaseMixin) {
    mdiCloseThick = mdiCloseThick
    mdiMemory = mdiMemory
    mdiUsb = mdiUsb

    dialogDevices = false

    get mcus() {
        if (!this.klipperReadyForGui) return []

        const mcus = this.$store.getters['printer/mcus'] ?? []

        return caseInsensitiveSort(mcus, 'name')
    }

    get hasSystemInfo(): boolean {
        return (this.$store.state.server?.system_info ?? null) !== null
    }

    // fork: only Moonraker builds that report klippy_stats ever fill this
    get hasKlippyStats() {
        return (this.$store.state.server.klippy_stats_history ?? []).length > 0
    }

    get showPanel() {
        return this.mcus.length > 0 || this.hasSystemInfo || this.hasKlippyStats
    }
}
</script>

<style scoped>
.cursor--pointer {
    cursor: pointer;
}
</style>
