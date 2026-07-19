<template>
  <div
    :class="[
      'relative bg-white rounded-lg shadow-lg flex flex-col items-center justify-center cursor-pointer transition-all duration-200 select-none',
      sizeClass,
      colorClass,
      { 
        'ring-2 ring-gold -translate-y-3': selected,
        'opacity-50 cursor-not-allowed': disabled,
        'hover:shadow-xl hover:-translate-y-1': !disabled && !selected
      }
    ]"
    @click="!disabled && $emit('click')"
  >
    <!-- 左上角点数和花色 -->
    <div :class="props.compact ? 'top-0.5 left-0.5' : 'top-1 left-1'">
      <span :class="props.compact ? 'text-[8px]' : 'text-sm'">{{ displayRank }}</span>
      <span :class="props.compact ? 'text-[8px]' : 'text-xs'">{{ card.symbol }}</span>
    </div>

    <!-- 中央大花色 -->
    <div :class="props.compact ? 'text-xl' : 'text-3xl'">
      {{ card.symbol }}
    </div>

    <!-- 右下角点数和花色（旋转） -->
    <div :class="[props.compact ? 'bottom-0.5 right-0.5' : 'bottom-1 right-1', 'rotate-180']">
      <span :class="props.compact ? 'text-[8px]' : 'text-sm'">{{ displayRank }}</span>
      <span :class="props.compact ? 'text-[8px]' : 'text-xs'">{{ card.symbol }}</span>
    </div>

    <!-- 特殊牌标识 -->
    <div
      v-if="card.type !== 'normal'"
      :class="[
        props.compact ? 'w-4 h-4 text-[8px]' : 'w-6 h-6 text-[10px]',
        'absolute -top-1 -right-1 rounded-full flex items-center justify-center font-bold text-white',
        specialBadgeClass
      ]"
    >
      {{ specialBadgeText }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

interface Card {
  suit: string
  rank: string
  symbol: string
  key: string
  name: string
  baseScore: number
  type: string
  color: string
}

const props = defineProps<{
  card: Card
  selected?: boolean
  disabled?: boolean
  small?: boolean
  compact?: boolean
}>()

defineEmits<{
  click: []
}>()

const sizeClass = computed(() => {
  if (props.small) return 'w-12 h-18 text-xs'
  if (props.compact) return 'w-11 h-16 text-[10px]'
  return 'w-16 h-24'
})

const colorClass = computed(() => {
  return props.card.color === 'red' ? 'text-red-600' : 'text-gray-900'
})

const displayRank = computed(() => {
  const rank = props.card.rank
  // 将10显示为10，其他保持原样
  return rank
})

const specialBadgeClass = computed(() => {
  switch (props.card.type) {
    case 'pig':
      return 'bg-black'
    case 'sheep':
      return 'bg-yellow-500'
    case 'transformer':
      return 'bg-purple-500'
    default:
      return 'bg-red-500'
  }
})

const specialBadgeText = computed(() => {
  switch (props.card.type) {
    case 'pig':
      return '猪'
    case 'sheep':
      return '羊'
    case 'transformer':
      return '变'
    default:
      return ''
  }
})
</script>
